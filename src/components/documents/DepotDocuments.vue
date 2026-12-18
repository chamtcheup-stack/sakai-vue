<script setup>
import Champ from '@/components/Champ.vue';
import ChoixClient from '@/components/ChoixClient.vue';
import ChampsLus from '@/components/documents/ChampsLus.vue';
import Statut from '@/components/Statut.vue';
import { attendreLectures, confiance, DELAI_LECTURE, enLecture, erreursDe, EXTENSIONS_ACCEPTEES, verifierFichiers } from '@/service/documents';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { CHAMPS_A_TROUVER, statutDocument } from '@/service/libelles';
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';

/**
 * Dépôt des pièces d'un client : un fichier (POST /api/documents/upload, champ « file ») ou un lot de 20 au plus
 * (POST /api/documents/lot, champ « fichiers »). Le prêt, le type et les champs à trouver ne partent que s'ils sont
 * remplis. Le serveur range chaque fichier puis le lit en arrière-plan (2026-12-18) : la réponse dit « Lecture en
 * cours », et la fenêtre relit ces documents jusqu'à leur résultat, qu'elle montre : le sort de chaque fichier, et pour
 * un fichier seul ce que la lecture en a tiré. Le délai de 5 minutes reste pour l'envoi d'un gros lot.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({
    client: { type: Object, default: null }, // le client de l'adresse, { idClient, nomComplet }, pour préremplir
    types: { type: Array, default: () => [] } // les types déjà présents dans la liste, en suggestion
});
const emit = defineEmits(['depose']);

const saisie = reactive({ client: null, idPret: null, typeDocument: '', requis: [], fichiers: [] });
const champFichiers = ref(null);
const document = ref(null); // résultat d'un fichier seul (DocumentEnregistre)
const lot = ref(null); // résultat d'un lot (ResultatLot)
let actif = true;
onBeforeUnmount(() => (actif = false));

const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { client: 'idClient', idPret: 'idPret', typeDocument: 'typeDocument', fichiers: 'fichiers' });

const accepte = EXTENSIONS_ACCEPTEES.map((e) => `.${e}`).join(',');
const erreurFichiers = computed(() => erreurs.fichiers || erreurs.file || '');

function oublierFichiers() {
    saisie.fichiers = [];
    if (champFichiers.value) {
        champFichiers.value.value = '';
    }
}

// Chaque ouverture repart d'un formulaire vide, avec le client de l'adresse
watch(visible, (ouverte) => {
    if (ouverte) {
        vider();
        Object.assign(saisie, { client: props.client?.idClient ? { ...props.client } : null, idPret: null, typeDocument: '', requis: [] });
        oublierFichiers();
        document.value = null;
        lot.value = null;
    }
});

function choisir(evenement) {
    saisie.fichiers = Array.from(evenement.target.files ?? []);
}

async function deposer() {
    const idClient = saisie.client?.idClient;
    const refusFichiers = verifierFichiers(saisie.fichiers);
    if (!idClient || refusFichiers) {
        vider();
        if (!idClient) {
            erreurs.idClient = 'Choisissez le client du document.';
        }
        if (refusFichiers) {
            erreurs.fichiers = refusFichiers;
        }
        return;
    }

    const seul = saisie.fichiers.length === 1;
    const corps = new FormData();
    if (seul) {
        corps.append('file', saisie.fichiers[0]);
    } else {
        saisie.fichiers.forEach((f) => corps.append('fichiers', f));
    }
    corps.append('idClient', String(idClient));
    if (saisie.idPret) {
        corps.append('idPret', String(saisie.idPret));
    }
    const type = saisie.typeDocument.trim();
    if (type) {
        corps.append('typeDocument', type);
    }
    if (saisie.requis.length) {
        corps.append('requis', saisie.requis.join(','));
    }

    let reponse = null;
    const ok = await envoyer(async () => {
        reponse = (await http.post(seul ? '/documents/upload' : '/documents/lot', corps, { timeout: DELAI_LECTURE })).data;
    });
    if (ok) {
        document.value = seul ? reponse : null;
        lot.value = seul ? null : reponse;
        oublierFichiers();
        emit('depose');
        await suivreLectures();
    }
}

// Les documents encore « Lecture en cours » sont relus jusqu'à leur résultat, puis la liste de la page se relit
async function suivreLectures() {
    const ids = document.value ? [document.value].filter(enLecture).map((d) => d.idDocument) : (lot.value?.resultats ?? []).filter((r) => r.idDocument && enLecture(r)).map((r) => r.idDocument);
    if (!ids.length) {
        return;
    }
    const lus = await attendreLectures(ids, async (id) => (await http.get(`/documents/${id}`)).data, { arreter: () => !actif });
    if (!actif || !lus.size) {
        return;
    }
    if (document.value && lus.has(document.value.idDocument)) {
        const lu = lus.get(document.value.idDocument);
        document.value = { ...document.value, ...lu, erreurs: erreursDe(lu) };
    }
    if (lot.value) {
        const resultats = lot.value.resultats.map((r) => (lus.has(r.idDocument) ? { ...r, statutVerification: lus.get(r.idDocument).statutVerification, scoreConfiance: lus.get(r.idDocument).scoreConfiance } : r));
        lot.value = { ...lot.value, resultats };
    }
    emit('depose');
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Déposer des documents" class="w-full max-w-2xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-depot" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="deposer">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>

            <Champ id="client-depot" libelle="Client" :erreur="erreurs.idClient" obligatoire>
                <ChoixClient v-model="saisie.client" input-id="client-depot" :invalid="!!erreurs.idClient" />
            </Champ>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Champ id="pret-depot" libelle="Numéro du prêt" :erreur="erreurs.idPret" aide="Facultatif : un prêt de ce client.">
                    <InputNumber v-model="saisie.idPret" input-id="pret-depot" :min="1" :use-grouping="false" :invalid="!!erreurs.idPret" fluid />
                </Champ>
                <Champ id="type-depot" libelle="Type de document" :erreur="erreurs.typeDocument" aide="Facultatif : à défaut, celui lu sur le document.">
                    <InputText id="type-depot" v-model="saisie.typeDocument" list="types-depot" maxlength="100" autocomplete="off" :invalid="!!erreurs.typeDocument" fluid />
                    <datalist id="types-depot">
                        <option v-for="t in types" :key="t" :value="t"></option>
                    </datalist>
                </Champ>
            </div>

            <fieldset class="flex flex-col gap-2 border-0 p-0 m-0">
                <legend class="font-medium mb-2">Champs à trouver</legend>
                <div class="flex flex-wrap gap-x-5 gap-y-2">
                    <div v-for="c in CHAMPS_A_TROUVER" :key="c.valeur" class="flex items-center gap-2">
                        <Checkbox v-model="saisie.requis" :input-id="`requis-depot-${c.valeur}`" :value="c.valeur" />
                        <label :for="`requis-depot-${c.valeur}`">{{ c.libelle }}</label>
                    </div>
                </div>
                <small class="champ-aide">Facultatif : un document où il en manque un sera marqué incomplet.</small>
            </fieldset>

            <Champ id="fichiers-depot" libelle="Fichiers" :erreur="erreurFichiers" aide="PNG, JPEG, TIFF ou PDF ; 20 fichiers et 10 Mo en tout, au plus." obligatoire>
                <input id="fichiers-depot" ref="champFichiers" type="file" multiple :accept="accepte" class="choix-fichiers" :aria-invalid="!!erreurFichiers" @change="choisir" />
            </Champ>

            <section v-if="document" id="resultat-depot" class="flex flex-col gap-4 border-t border-surface pt-4" aria-live="polite">
                <p class="flex flex-wrap items-center gap-2 font-medium">
                    <span
                        ><router-link :to="{ path: '/documents', query: { document: document.idDocument } }" @click="visible = false">Document n° {{ document.idDocument }}</router-link> enregistré</span
                    >
                    <Statut v-bind="statutDocument(document.statutVerification)" />
                </p>
                <ChampsLus :score-confiance="document.scoreConfiance" :statut="document.statutVerification" :champs-connus="document.champsConnus" :champs-inconnus="document.champsInconnus" :erreurs="document.erreurs ?? []" />
            </section>

            <section v-if="lot" id="resultat-lot" class="flex flex-col gap-3 border-t border-surface pt-4" aria-live="polite">
                <p class="font-medium">{{ lot.documentsEnregistres }} document(s) enregistré(s) sur {{ lot.fichiersRecus }} fichier(s).</p>
                <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                    <li v-for="(r, i) in lot.resultats" :key="`${i}-${r.nomFichier}`" class="flex flex-col gap-1">
                        <span class="break-all font-medium">{{ r.nomFichier }}</span>
                        <span v-if="r.idDocument" class="flex flex-wrap items-center gap-2">
                            <router-link :to="{ path: '/documents', query: { document: r.idDocument } }" @click="visible = false">Document n° {{ r.idDocument }}</router-link>
                            <Statut v-bind="statutDocument(r.statutVerification)" />
                            <span class="text-muted-color">Confiance : {{ confiance(r.scoreConfiance) }}</span>
                        </span>
                        <span v-else class="champ-erreur"><i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ r.erreur || 'Ce fichier n’a pas été enregistré.' }}</span>
                    </li>
                </ul>
            </section>
        </form>
        <template #footer>
            <Button label="Fermer" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-depot" :label="occupe ? 'Envoi en cours…' : 'Envoyer'" icon="pi pi-upload" :loading="occupe" />
        </template>
    </Dialog>
</template>

<style scoped>
.choix-fichiers {
    max-width: 100%;
}

/* Le bouton du choix de fichiers : le style de base de Tailwind l'efface, il reprend l'allure d'un bouton bordé */
.choix-fichiers::file-selector-button {
    margin-right: 0.75rem;
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--p-primary-color);
    border-radius: var(--p-content-border-radius);
    background: transparent;
    color: var(--p-primary-color);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
}

.choix-fichiers::file-selector-button:hover {
    background: var(--p-primary-50);
}
</style>
