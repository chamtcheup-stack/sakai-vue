<script setup>
import Champ from '@/components/Champ.vue';
import ApercuFichier from '@/components/documents/ApercuFichier.vue';
import ChampsLus from '@/components/documents/ChampsLus.vue';
import Statut from '@/components/Statut.vue';
import { aVerifier, controleClient } from '@/service/documents';
import { ErreurApi } from '@/service/erreurs';
import { date, dateHeure } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { etatControle, statutDocument } from '@/service/libelles';
import { peut } from '@/service/session';
import { computed, reactive, ref, watch } from 'vue';

/**
 * La fiche d'un document : le fichier d'origine à côté de ce que la lecture automatique en a tiré, le nom, le prénom et
 * la date de naissance lus comparés à la fiche du client, puis la décision. Le Secrétariat (VERIFIER_DOCUMENTS) valide,
 * après confirmation, ou rejette avec un motif ; la décision est définitive (règle du serveur). Les autres lisent.
 */
const props = defineProps({ idDocument: { type: Number, required: true } });
const emit = defineEmits(['fermer', 'modifie']);

const document = ref(null);
const client = ref(null);
const chargement = ref(true);
const erreur = ref('');
const reussite = ref('');
const alerte = ref('');
let numero = 0;

const decideur = computed(() => !!document.value && peut('VERIFIER_DOCUMENTS') && aVerifier(document.value));
const controle = computed(() => (client.value ? controleClient(document.value?.champsConnus, client.value) : []));
const decision = computed(() => {
    const d = document.value;
    if (!d || aVerifier(d)) {
        return '';
    }
    // « Rejeté le 04/12/2026 10:20, par le compte n° 3 : Pièce expirée » : le motif, texte libre, vient en dernier
    const quand = d.dateVerification ? ` le ${dateHeure(d.dateVerification)}` : '';
    const qui = d.idUtilisateurVerificateur ? `, par le compte n° ${d.idUtilisateurVerificateur}` : '';
    const motif = d.statutVerification === 'REJETE' && d.motifRejet ? ` : ${d.motifRejet}` : '';
    return `${statutDocument(d.statutVerification).libelle}${quand}${qui}${motif}`;
});

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    erreur.value = '';
    try {
        const { data } = await http.get(`/documents/${props.idDocument}`);
        if (lecture === numero) {
            document.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            document.value = null;
            erreur.value = e.statut === 404 ? 'Ce document n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
    if (lecture === numero && document.value) {
        await chargerClient(lecture);
    }
}

// La fiche du client, pour le contrôle ; sans elle (droit absent, refus), le reste de la fiche s'affiche
async function chargerClient(lecture) {
    const id = document.value.idClient;
    if (!id || !peut('CONSULTER_CLIENTS') || client.value?.idClient === id) {
        return;
    }
    try {
        const { data } = await http.get(`/clients/${id}`);
        if (lecture === numero) {
            client.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
    }
}

watch(
    () => props.idDocument,
    () => {
        reussite.value = '';
        alerte.value = '';
        client.value = null;
        charger();
    },
    { immediate: true }
);

// Un refus du serveur : le document a peut-être été décidé ailleurs entre-temps, la fiche et la liste se relisent
async function apresRefus(fenetre, message) {
    const texte = message.value || 'Ce document a changé entre-temps.';
    await charger();
    emit('modifie');
    if (document.value && !aVerifier(document.value)) {
        fenetre.visible = false;
        alerte.value = texte;
    }
}

// ----- Valider, après confirmation -----
const validation = reactive({ visible: false });
const { occupe: occupeValidation, message: refusValidation, statut: statutValidation, envoyer: envoyerValidation, vider: viderValidation } = useFormulaire();

function ouvrirValidation() {
    viderValidation();
    reussite.value = '';
    alerte.value = '';
    validation.visible = true;
}

async function valider() {
    let valide = null;
    const ok = await envoyerValidation(async () => {
        valide = (await http.post(`/documents/${props.idDocument}/valider`)).data;
    });
    if (ok) {
        validation.visible = false;
        document.value = valide;
        reussite.value = 'Document validé.';
        emit('modifie');
    } else if (statutValidation.value === 400 || statutValidation.value === 404) {
        await apresRefus(validation, refusValidation);
    }
}

// ----- Rejeter : le motif est obligatoire -----
const rejet = reactive({ visible: false, motif: '' });
const { occupe: occupeRejet, erreurs: erreursRejet, message: refusRejet, statut: statutRejet, envoyer: envoyerRejet, vider: viderRejet, suivre: suivreRejet } = useFormulaire();
suivreRejet(rejet, { motif: 'motif' });

function ouvrirRejet() {
    viderRejet();
    reussite.value = '';
    alerte.value = '';
    Object.assign(rejet, { visible: true, motif: '' });
}

async function rejeter() {
    const motif = rejet.motif.trim();
    if (!motif) {
        viderRejet();
        erreursRejet.motif = 'Indiquez le motif du rejet.';
        return;
    }
    let rejete = null;
    const ok = await envoyerRejet(async () => {
        rejete = (await http.post(`/documents/${props.idDocument}/rejeter`, { motif })).data;
    });
    if (ok) {
        rejet.visible = false;
        document.value = rejete;
        reussite.value = 'Document rejeté.';
        emit('modifie');
    } else if (statutRejet.value === 400 || statutRejet.value === 404) {
        await apresRefus(rejet, refusRejet);
    }
}
</script>

<template>
    <section id="fiche-document" class="flex flex-col gap-6" aria-labelledby="titre-fiche-document">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
                <Button label="Retour à la liste" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
                <h2 id="titre-fiche-document">Document n° {{ idDocument }}</h2>
                <p v-if="document" class="flex flex-wrap items-center gap-2 text-muted-color">
                    <span>{{ document.typeDocument || 'Type non indiqué' }}</span>
                    <Statut v-bind="statutDocument(document.statutVerification)" />
                </p>
            </div>
            <div v-if="decideur" class="flex flex-wrap gap-2">
                <Button label="Valider" icon="pi pi-check" @click="ouvrirValidation" />
                <Button label="Rejeter" icon="pi pi-times" outlined severity="danger" @click="ouvrirRejet" />
            </div>
        </div>

        <Message v-if="reussite" severity="success" icon="pi pi-check-circle">{{ reussite }}</Message>
        <Message v-if="alerte" severity="error" icon="pi pi-exclamation-circle">{{ alerte }}</Message>
        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !document" height="12rem" />
        <div v-else-if="document" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="card flex flex-col gap-4 min-w-0">
                <h3 class="titre-section">Le fichier</h3>
                <ApercuFichier :id-document="document.idDocument" :nom-fichier="document.nomFichier" />
            </div>

            <div class="flex flex-col gap-6 min-w-0">
                <div class="card flex flex-col gap-4">
                    <h3 class="titre-section">Le document</h3>
                    <dl class="fiche">
                        <div>
                            <dt>Client</dt>
                            <dd>
                                <router-link v-if="peut('CONSULTER_CLIENTS') && document.idClient" :to="{ path: '/clients', query: { client: document.idClient } }">{{ document.nomClient || 'Fiche du client' }}</router-link>
                                <template v-else>{{ document.nomClient || '—' }}</template>
                            </dd>
                        </div>
                        <div v-if="document.idPret">
                            <dt>Prêt</dt>
                            <dd>
                                <router-link v-if="peut('CONSULTER_PRETS')" :to="{ path: '/prets', query: { pret: document.idPret } }">prêt n° {{ document.idPret }}</router-link>
                                <template v-else>prêt n° {{ document.idPret }}</template>
                            </dd>
                        </div>
                        <div>
                            <dt>Déposé le</dt>
                            <dd>{{ date(document.dateUpload) }}</dd>
                        </div>
                        <div>
                            <dt>Fichier</dt>
                            <dd class="break-all">{{ document.nomFichier || '—' }}</dd>
                        </div>
                        <div v-if="decision" class="pleine-largeur">
                            <dt>Décision</dt>
                            <dd class="break-words">{{ decision }}</dd>
                        </div>
                    </dl>
                </div>

                <div v-if="client" id="controle-client" class="card flex flex-col gap-4">
                    <h3 class="titre-section">Contrôle avec la fiche du client</h3>
                    <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                        <li v-for="ligne in controle" :key="ligne.champ" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                            <span class="flex flex-col min-w-0">
                                <span class="controle-libelle font-medium">{{ ligne.libelle }}</span>
                                <span class="text-sm text-muted-color break-words">Lu : {{ ligne.lu ?? '—' }} · Fiche : {{ ligne.fiche ?? '—' }}</span>
                            </span>
                            <Statut v-bind="etatControle(ligne.etat)" />
                        </li>
                    </ul>
                </div>

                <div id="champs-lus" class="card flex flex-col gap-4">
                    <h3 class="titre-section">La lecture automatique</h3>
                    <ChampsLus
                        :score-confiance="document.scoreConfiance"
                        :statut="document.statutVerification"
                        :champs-connus="document.champsConnus"
                        :champs-inconnus="document.champsInconnus"
                        :texte="document.texte"
                        :sans-champs="client ? ['nom', 'prenom', 'date_naissance'] : []"
                    />
                </div>
            </div>
        </div>

        <Dialog v-if="decideur || validation.visible" v-model:visible="validation.visible" modal header="Valider le document" class="w-full max-w-lg mx-4" :closable="!occupeValidation" :close-on-escape="!occupeValidation">
            <div class="flex flex-col gap-4 pt-1">
                <p>Vous avez vérifié la pièce et vous l’acceptez. La décision est définitive : elle ne pourra plus changer.</p>
                <Message v-if="refusValidation" severity="error" icon="pi pi-exclamation-circle">{{ refusValidation }}</Message>
            </div>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupeValidation" @click="validation.visible = false" />
                <Button label="Confirmer la validation" icon="pi pi-check" :loading="occupeValidation" @click="valider" />
            </template>
        </Dialog>

        <Dialog v-if="decideur || rejet.visible" v-model:visible="rejet.visible" modal header="Rejeter le document" class="w-full max-w-lg mx-4" :closable="!occupeRejet" :close-on-escape="!occupeRejet">
            <form id="formulaire-rejet" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="rejeter">
                <p>La décision est définitive : elle ne pourra plus changer.</p>
                <Message v-if="refusRejet" severity="error" icon="pi pi-exclamation-circle">{{ refusRejet }}</Message>
                <Champ id="motif-rejet" libelle="Motif du rejet" :erreur="erreursRejet.motif" aide="Par exemple : pièce illisible, document expiré, nom différent." obligatoire>
                    <Textarea id="motif-rejet" v-model="rejet.motif" rows="3" maxlength="255" auto-resize :invalid="!!erreursRejet.motif" fluid />
                </Champ>
            </form>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupeRejet" @click="rejet.visible = false" />
                <Button type="submit" form="formulaire-rejet" label="Confirmer le rejet" icon="pi pi-times" severity="danger" :loading="occupeRejet" />
            </template>
        </Dialog>
    </section>
</template>

<style scoped>
.fiche {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.9rem 1.5rem;
    margin: 0;
}

.fiche dt {
    font-size: 0.875rem;
    color: var(--sce-encre-secondaire);
}

.fiche dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
}

.fiche .pleine-largeur {
    grid-column: 1 / -1;
}
</style>
