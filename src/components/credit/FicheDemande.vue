<script setup>
import Champ from '@/components/Champ.vue';
import AnnulationDemande from '@/components/credit/AnnulationDemande.vue';
import ComptesDuClient from '@/components/credit/ComptesDuClient.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, duree, fourchette, montant, pourcentage, taux } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { etatPiece, statutDemande } from '@/service/libelles';
import { peut } from '@/service/session';
import { computed, reactive, ref, watch } from 'vue';

/**
 * La fiche d'une demande de prêt : le client, le produit et ses bornes, le montant, la durée et le motif du client ;
 * l'éligibilité chiffrée par le serveur tant que la demande est en attente ; la décision ensuite (et, accordée, son
 * prêt). Les Engagements accordent le prêt (fonds versés sur un compte actif du client) ou refusent la demande avec un
 * motif que le client lira. Le Secrétariat lit l'éligibilité et annule une demande en attente, avec un motif, quand le
 * client la retire. Les Finances et l'administrateur lisent seulement.
 */
const props = defineProps({ idDemande: { type: Number, required: true } });
const emit = defineEmits(['fermer', 'modifie']);

const demande = ref(null);
const produit = ref(null);
const eligibilite = ref(null);
const chargement = ref(true);
const erreur = ref('');
const erreurEligibilite = ref('');
const reussite = ref('');
const alerte = ref('');
const pretAccorde = ref(null);
let numero = 0;

// Une ancienne demande sans statut enregistré est en attente (règle du serveur)
const enAttente = computed(() => !!demande.value && (!demande.value.statut || demande.value.statut === 'EN_ATTENTE'));
const decideur = computed(() => peut('DECIDER_DEMANDES') && enAttente.value);
const annulable = computed(() => peut('SAISIR_DEMANDES') && enAttente.value);
const raisonSansAccord = computed(() => {
    if (erreurEligibilite.value) {
        return 'Vous ne pourrez accorder ce prêt qu’une fois son éligibilité lue.';
    }
    return eligibilite.value && !eligibilite.value.eligible ? 'Vous ne pouvez pas accorder ce prêt : la demande n’est pas éligible.' : '';
});

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    erreur.value = '';
    try {
        const { data } = await http.get(`/demandes-pret/${props.idDemande}`);
        if (lecture !== numero) {
            return;
        }
        demande.value = data;
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            demande.value = null;
            erreur.value = e.statut === 404 ? 'Cette demande n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
    if (lecture === numero && demande.value) {
        await Promise.all([chargerProduit(lecture), chargerEligibilite(lecture)]);
    }
}

// Les bornes du produit ; sans elles, la fiche reste lisible
async function chargerProduit(lecture) {
    const id = demande.value.idProduit;
    if (!id || produit.value?.idProduit === id || !peut('CONSULTER_PRODUITS')) {
        return;
    }
    try {
        const { data } = await http.get(`/produits-pret/${id}`);
        if (lecture === numero) {
            produit.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
    }
}

// L'éligibilité n'a de sens que pour une demande en attente
async function chargerEligibilite(lecture = numero) {
    eligibilite.value = null;
    erreurEligibilite.value = '';
    if (!enAttente.value) {
        return;
    }
    try {
        const { data } = await http.get(`/demandes-pret/${props.idDemande}/eligibilite`);
        if (lecture === numero) {
            eligibilite.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            erreurEligibilite.value = e.message;
        }
    }
}

watch(
    () => props.idDemande,
    () => {
        reussite.value = '';
        alerte.value = '';
        pretAccorde.value = null;
        charger();
    },
    { immediate: true }
);

// Un refus métier du serveur : la demande a peut-être été décidée ailleurs entre-temps, la fiche se relit
async function apresRefus(fenetre, message) {
    const texte = message.value || 'Cette demande a changé entre-temps.';
    await charger();
    if (demande.value && !enAttente.value) {
        fenetre.visible = false;
        alerte.value = texte;
    }
}

// ----- Accorder : le compte qui reçoit les fonds, le récapitulatif, la confirmation -----
const octroi = reactive({ visible: false, idCompte: null });
const { occupe: occupeOctroi, erreurs: erreursOctroi, message: refusOctroi, statut: statutOctroi, envoyer: envoyerOctroi, vider: viderOctroi } = useFormulaire();

function ouvrirOctroi() {
    viderOctroi();
    alerte.value = '';
    Object.assign(octroi, { visible: true, idCompte: null });
}

async function accorder() {
    if (!octroi.idCompte) {
        return;
    }
    let pret = null;
    const reussi = await envoyerOctroi(async () => {
        pret = (await http.post(`/demandes-pret/${props.idDemande}/octroyer`, { idCompteDeblocage: octroi.idCompte })).data;
    });
    if (reussi) {
        octroi.visible = false;
        pretAccorde.value = pret;
        reussite.value = `Prêt ${pret.numeroPret} accordé : ${montant(pret.montantAccorde)} versés sur le compte ${pret.numeroCompteDeblocage}.`;
        emit('modifie');
        await charger();
    } else if ([400, 409].includes(statutOctroi.value)) {
        await apresRefus(octroi, refusOctroi);
    }
}

// ----- Refuser : le motif est obligatoire, le client le lit -----
const refus = reactive({ visible: false, motif: '' });
const { occupe: occupeRefus, erreurs: erreursRefus, message: refusRefus, statut: statutRefus, envoyer: envoyerRefus, vider: viderRefus, suivre: suivreRefus } = useFormulaire();
suivreRefus(refus, { motif: 'motif' });

function ouvrirRefus() {
    viderRefus();
    alerte.value = '';
    Object.assign(refus, { visible: true, motif: '' });
}

async function refuser() {
    const motif = refus.motif.trim();
    if (!motif) {
        viderRefus();
        erreursRefus.motif = 'Indiquez le motif du refus : le client le lira.';
        return;
    }
    let refusee = null;
    const reussi = await envoyerRefus(async () => {
        refusee = (await http.post(`/demandes-pret/${props.idDemande}/refuser`, { motif })).data;
    });
    if (reussi) {
        refus.visible = false;
        demande.value = refusee;
        eligibilite.value = null;
        reussite.value = 'Demande refusée. Le client lira votre motif.';
        emit('modifie');
    } else if ([400, 409].includes(statutRefus.value)) {
        await apresRefus(refus, refusRefus);
    }
}

// ----- Annuler (Secrétariat) : la fiche se relit, la liste aussi -----
const annulation = ref(false);

function ouvrirAnnulation() {
    alerte.value = '';
    reussite.value = '';
    annulation.value = true;
}

async function apresAnnulation() {
    pretAccorde.value = null;
    reussite.value = 'Demande annulée.';
    emit('modifie');
    await charger();
}
</script>

<template>
    <section id="fiche-demande" class="flex flex-col gap-6" aria-labelledby="titre-fiche-demande">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
                <Button label="Retour à la liste" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
                <h2 id="titre-fiche-demande">Demande n° {{ idDemande }}</h2>
                <p v-if="demande" class="flex flex-wrap items-center gap-2 text-muted-color">
                    <span>Déposée le {{ date(demande.dateDemande) }}</span>
                    <Statut v-bind="statutDemande(demande.statut)" />
                </p>
            </div>
            <div v-if="decideur" class="flex flex-col gap-1 items-start md:items-end">
                <div class="flex flex-wrap gap-2">
                    <Button label="Accorder le prêt" icon="pi pi-check" :disabled="!eligibilite?.eligible" :aria-describedby="raisonSansAccord ? 'raison-sans-accord' : undefined" @click="ouvrirOctroi" />
                    <Button label="Refuser la demande" icon="pi pi-times" outlined severity="danger" @click="ouvrirRefus" />
                </div>
                <small v-if="raisonSansAccord" id="raison-sans-accord" class="text-muted-color">{{ raisonSansAccord }}</small>
            </div>
            <Button v-if="annulable" label="Annuler la demande" icon="pi pi-ban" outlined severity="danger" @click="ouvrirAnnulation" />
        </div>

        <Message v-if="reussite" severity="success" icon="pi pi-check-circle">
            {{ reussite }}
            <span v-if="pretAccorde" class="inline-flex flex-wrap gap-x-4 ml-1">
                <router-link v-if="peut('CONSULTER_PRETS')" :to="{ path: '/prets', query: { pret: pretAccorde.idPret } }">Voir le prêt</router-link>
                <router-link v-if="peut('CONSULTER_COMPTES') && pretAccorde.idCompteDeblocage" :to="{ path: '/comptes', query: { compte: pretAccorde.idCompteDeblocage } }">Voir le relevé du compte</router-link>
            </span>
        </Message>
        <Message v-if="alerte" severity="error" icon="pi pi-exclamation-circle">{{ alerte }}</Message>
        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !demande" height="12rem" />
        <div v-else-if="demande" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="card flex flex-col gap-4">
                <h3 class="titre-section">La demande</h3>
                <dl class="fiche">
                    <div>
                        <dt>Client</dt>
                        <dd>
                            <router-link v-if="peut('CONSULTER_CLIENTS') && demande.idClient" :to="{ path: '/clients', query: { client: demande.idClient } }">{{ demande.nomClient || 'Fiche du client' }}</router-link>
                            <template v-else>{{ demande.nomClient || '—' }}</template>
                        </dd>
                    </div>
                    <div>
                        <dt>Montant demandé</dt>
                        <dd class="whitespace-nowrap">{{ montant(demande.montantSouhaite) }}</dd>
                    </div>
                    <div>
                        <dt>Durée</dt>
                        <dd>{{ demande.dureeSouhaiteeMois ? `${demande.dureeSouhaiteeMois} mois` : '—' }}</dd>
                    </div>
                    <div>
                        <dt>Produit</dt>
                        <dd>{{ demande.nomProduit || '—' }}</dd>
                    </div>
                    <template v-if="produit">
                        <div>
                            <dt>Taux du produit</dt>
                            <dd>{{ taux(produit.tauxInteret) }}</dd>
                        </div>
                        <div>
                            <dt>Durées du produit</dt>
                            <dd>{{ duree(produit.dureeMinMois, produit.dureeMaxMois) }}</dd>
                        </div>
                        <div class="pleine-largeur">
                            <dt>Montants du produit</dt>
                            <dd>{{ fourchette(produit.montantMin, produit.montantMax) }}</dd>
                        </div>
                    </template>
                    <div class="pleine-largeur">
                        <dt>Motif du client</dt>
                        <dd class="break-words">{{ demande.motif || '—' }}</dd>
                    </div>
                </dl>
            </div>

            <div v-if="enAttente" class="card flex flex-col gap-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="titre-section">Éligibilité</h3>
                    <Statut v-if="eligibilite" v-bind="eligibilite.eligible ? { niveau: 'bon', libelle: 'Éligible' } : { niveau: 'critique', libelle: 'Non éligible' }" />
                </div>
                <Message v-if="erreurEligibilite" severity="error" icon="pi pi-exclamation-circle">
                    {{ erreurEligibilite }}
                    <Button label="Réessayer" link class="ml-2 p-0" @click="chargerEligibilite()" />
                </Message>
                <Skeleton v-else-if="!eligibilite" height="6rem" />
                <template v-else>
                    <dl class="fiche">
                        <div>
                            <dt>Mensualité estimée</dt>
                            <dd class="whitespace-nowrap">{{ montant(eligibilite.mensualite) }}</dd>
                        </div>
                        <div>
                            <dt>Taux d’endettement</dt>
                            <dd class="whitespace-nowrap">{{ pourcentage(eligibilite.tauxEndettement) }}</dd>
                        </div>
                        <div>
                            <dt>Limite</dt>
                            <dd class="whitespace-nowrap">{{ pourcentage(eligibilite.limiteEndettement, 0) }}</dd>
                        </div>
                        <div>
                            <dt>Mensualités des prêts en cours</dt>
                            <dd class="whitespace-nowrap">{{ montant(eligibilite.mensualitesEnCours) }}</dd>
                        </div>
                    </dl>
                    <p class="text-sm text-muted-color m-0">Calcul du serveur : charges du client, mensualités de ses prêts en cours et mensualité estimée, divisées par son revenu.</p>
                    <div v-if="eligibilite.pieces?.length" id="pieces-exigees" class="flex flex-col gap-2">
                        <h4 class="titre-pieces">Pièces exigées</h4>
                        <ul class="flex flex-col gap-2 m-0 p-0 list-none">
                            <li v-for="piece in eligibilite.pieces" :key="piece.typePiece" class="flex flex-wrap items-center justify-between gap-2">
                                <span class="break-words">{{ piece.typePiece }}</span>
                                <Statut v-bind="etatPiece(piece.etat)" />
                            </li>
                        </ul>
                    </div>
                    <Message v-if="!eligibilite.eligible" severity="warn" icon="pi pi-exclamation-triangle">{{ eligibilite.motif }}</Message>
                </template>
            </div>

            <div v-else class="card flex flex-col gap-4">
                <h3 class="titre-section">Décision</h3>
                <dl class="fiche">
                    <div>
                        <dt>Décision</dt>
                        <dd><Statut v-bind="statutDemande(demande.statut)" /></dd>
                    </div>
                    <div>
                        <dt>Le</dt>
                        <dd>{{ date(demande.dateDecision) }}</dd>
                    </div>
                    <div v-if="demande.motifDecision" class="pleine-largeur">
                        <dt>Motif</dt>
                        <dd class="break-words">{{ demande.motifDecision }}</dd>
                    </div>
                </dl>
                <router-link v-if="demande.idPret && peut('CONSULTER_PRETS')" :to="{ path: '/prets', query: { pret: demande.idPret } }" class="self-start font-medium"> <i class="pi pi-briefcase" aria-hidden="true" /> Voir le prêt </router-link>
            </div>
        </div>

        <Dialog v-if="decideur || octroi.visible" v-model:visible="octroi.visible" modal header="Accorder le prêt" class="w-full max-w-lg mx-4" :closable="!occupeOctroi" :close-on-escape="!occupeOctroi">
            <form v-if="demande" id="formulaire-octroi" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="accorder">
                <dl class="fiche recapitulatif">
                    <div>
                        <dt>Client</dt>
                        <dd>{{ demande.nomClient || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Produit</dt>
                        <dd>
                            {{ demande.nomProduit || '—' }}<template v-if="produit"> · {{ taux(produit.tauxInteret) }}</template>
                        </dd>
                    </div>
                    <div>
                        <dt>Montant</dt>
                        <dd class="whitespace-nowrap">{{ montant(demande.montantSouhaite) }}</dd>
                    </div>
                    <div>
                        <dt>Durée</dt>
                        <dd>{{ demande.dureeSouhaiteeMois }} mois</dd>
                    </div>
                    <div>
                        <dt>Mensualité estimée</dt>
                        <dd class="whitespace-nowrap">{{ montant(eligibilite?.mensualite) }}</dd>
                    </div>
                </dl>
                <Message v-if="refusOctroi" severity="error" icon="pi pi-exclamation-circle">{{ refusOctroi }}</Message>
                <Champ id="compte-octroi" libelle="Compte qui recevra les fonds" :erreur="erreursOctroi.idCompteDeblocage" aide="Un compte actif du client : le montant du prêt y est versé dès l’accord." obligatoire>
                    <ComptesDuClient v-if="demande.idClient" v-model="octroi.idCompte" :id-client="demande.idClient" input-id="compte-octroi" :invalid="!!erreursOctroi.idCompteDeblocage" />
                </Champ>
                <p class="m-0">L’accord crée le prêt et son échéancier, et verse les fonds sur ce compte.</p>
            </form>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupeOctroi" @click="octroi.visible = false" />
                <Button type="submit" form="formulaire-octroi" label="Confirmer l’octroi" icon="pi pi-check" :loading="occupeOctroi" :disabled="!octroi.idCompte" />
            </template>
        </Dialog>

        <Dialog v-if="decideur || refus.visible" v-model:visible="refus.visible" modal header="Refuser la demande" class="w-full max-w-lg mx-4" :closable="!occupeRefus" :close-on-escape="!occupeRefus">
            <form v-if="demande" id="formulaire-refus" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="refuser">
                <p class="m-0">Demande n° {{ idDemande }} de {{ demande.nomClient || 'ce client' }} : {{ montant(demande.montantSouhaite) }} sur {{ demande.dureeSouhaiteeMois }} mois.</p>
                <Message v-if="refusRefus" severity="error" icon="pi pi-exclamation-circle">{{ refusRefus }}</Message>
                <Champ id="motif-refus" libelle="Motif du refus" :erreur="erreursRefus.motif" aide="Le client lira ce motif avec sa demande : écrivez-le pour lui." obligatoire>
                    <Textarea id="motif-refus" v-model="refus.motif" rows="4" maxlength="255" auto-resize :invalid="!!erreursRefus.motif" fluid />
                </Champ>
            </form>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupeRefus" @click="refus.visible = false" />
                <Button type="submit" form="formulaire-refus" label="Confirmer le refus" icon="pi pi-times" severity="danger" :loading="occupeRefus" />
            </template>
        </Dialog>

        <AnnulationDemande v-if="demande && peut('SAISIR_DEMANDES')" v-model:visible="annulation" :demande="demande" @annulee="apresAnnulation" @perimee="charger" />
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

.recapitulatif {
    padding: 1rem;
    border-radius: var(--content-border-radius);
    background: var(--surface-ground);
}

/* Intertitre de la carte, comme « Champs reconnus » (ChampsLus) : la règle h4 de Sakai l'emporte sur Tailwind */
.titre-pieces {
    font-size: 0.95rem;
    font-weight: 600;
    margin: 0;
}
</style>
