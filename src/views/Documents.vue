<script setup>
import ChoixClient from '@/components/ChoixClient.vue';
import DepotDocuments from '@/components/documents/DepotDocuments.vue';
import EssaiLecture from '@/components/documents/EssaiLecture.vue';
import FicheDocument from '@/components/documents/FicheDocument.vue';
import SignalementPeuFiables from '@/components/documents/SignalementPeuFiables.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { chiffresDocuments, confiance, enLecture, expiree, filtrerDocuments, peuFiable } from '@/service/documents';
import { ErreurApi } from '@/service/erreurs';
import { date, nombre } from '@/service/format';
import { http } from '@/service/http';
import { statutDocument, STATUTS_DOCUMENT_PROPOSES } from '@/service/libelles';
import { peut } from '@/service/session';
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les pièces des clients : chiffres par statut, liste filtrée (« à vérifier » par défaut, le plus ancien d'abord, comme
 * une file), fiche d'un document par l'adresse (/documents?document=42) ; /documents?client=5 montre les documents d'un
 * client. Le serveur rend toute la liste en une fois (GET /api/documents n'est pas paginé) : le statut et « peu fiables »
 * se filtrent ici, et la même liste donne les chiffres. Le Secrétariat dépose, essaie une lecture, valide ou rejette ;
 * les Engagements et l'administrateur lisent ; qui a DETECTER_ANOMALIES signale les documents peu fiables.
 */
const route = useRoute();
const router = useRouter();

const entierPositif = (valeur) => {
    const n = Number(valeur);
    return Number.isInteger(n) && n > 0 ? n : null;
};
const idDocument = computed(() => entierPositif(route.query.document));
const idClient = computed(() => entierPositif(route.query.client));

// ----- La liste, lue en une fois ; une réponse en retard ne remplace jamais une plus récente -----
const documents = ref([]);
const chargement = ref(false);
const erreur = ref(null);
let numeroListe = 0;

async function recharger() {
    const lecture = ++numeroListe;
    chargement.value = true;
    try {
        const { data } = await http.get('/documents', { params: idClient.value ? { idClient: idClient.value } : {} });
        if (lecture === numeroListe) {
            documents.value = data ?? [];
            erreur.value = null;
            suivreLectures();
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numeroListe) {
            documents.value = [];
            erreur.value = e;
        }
    } finally {
        if (lecture === numeroListe) {
            chargement.value = false;
        }
    }
}

// Tant qu'un document est « Lecture en cours » (lecture en arrière-plan, 2026-12-18), la liste se relit toutes les 5 s
const enLectureNombre = computed(() => documents.value.filter(enLecture).length);
let minuteurLectures = null;
function suivreLectures() {
    clearTimeout(minuteurLectures);
    minuteurLectures = enLectureNombre.value ? setTimeout(recharger, 5000) : null;
}
onBeforeUnmount(() => clearTimeout(minuteurLectures));

const filtres = reactive({ statut: 'A_VERIFIER', peuFiables: false });
const affiches = computed(() => filtrerDocuments(documents.value, filtres));

const tuiles = computed(() => {
    const c = chiffresDocuments(documents.value);
    return [
        { libelle: 'En attente', valeur: nombre(c.EN_ATTENTE) },
        { libelle: 'Incomplets', valeur: nombre(c.INCOMPLET) },
        { libelle: 'Illisibles', valeur: nombre(c.ECHEC_LECTURE) },
        { libelle: 'Peu fiables à vérifier', valeur: nombre(c.PEU_FIABLES) },
        { libelle: 'Validés', valeur: nombre(c.VALIDE) },
        { libelle: 'Rejetés', valeur: nombre(c.REJETE) }
    ];
});

// ----- Le client de /documents?client= : son nom, lu sur sa fiche (« client n° 5 » si elle ne se lit pas) -----
const client = ref(null);
const clientChoisi = ref(null);
let numeroClient = 0;

async function chargerClient() {
    const lecture = ++numeroClient;
    const id = idClient.value;
    client.value = id ? { idClient: id, nomComplet: `client n° ${id}` } : null;
    if (!id || !peut('CONSULTER_CLIENTS')) {
        return;
    }
    try {
        const { data } = await http.get(`/clients/${id}`);
        if (lecture === numeroClient) {
            client.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
    }
}

// Un client choisi dans la recherche devient le filtre de l'adresse
watch(clientChoisi, (choisi) => {
    if (choisi?.idClient) {
        const reste = { ...route.query, client: choisi.idClient };
        delete reste.document;
        router.push({ query: reste });
        clientChoisi.value = null;
    }
});

const lienFiche = (document) => ({ query: { ...route.query, document: document.idDocument } });

function sansParametre(nom) {
    const reste = { ...route.query };
    delete reste[nom];
    router.push({ query: reste });
}

// Fenêtres du dépôt et de l'essai de lecture ; le dépôt suggère les types déjà présents dans la liste
const depot = ref(false);
const essai = ref(false);
const types = computed(() => [...new Set(documents.value.map((d) => d.typeDocument?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')));

watch(idClient, () => {
    chargerClient();
    recharger();
});

onMounted(() => {
    recharger();
    chargerClient();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Documents</h1>
                <p>{{ peut('VERIFIER_DOCUMENTS') ? 'Les pièces des clients : dépôt, lecture automatique, validation ou rejet.' : 'Les pièces des clients et leur vérification, en lecture.' }}</p>
            </div>
            <div v-if="peut('VERIFIER_DOCUMENTS')" class="flex flex-wrap gap-2">
                <Button label="Déposer des documents" icon="pi pi-upload" @click="depot = true" />
                <Button label="Essayer une lecture" icon="pi pi-eye" outlined @click="essai = true" />
            </div>
        </div>

        <FicheDocument v-if="idDocument" :id-document="idDocument" @fermer="sansParametre('document')" @modifie="recharger" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve avec ses filtres -->
        <div v-show="!idDocument" class="flex flex-col gap-6">
            <div class="tuiles">
                <Tuile v-for="t in tuiles" :key="t.libelle" v-bind="t" />
            </div>

            <div id="liste-documents" class="card flex flex-col gap-4">
                <form role="search" aria-label="Filtrer les documents" class="grid grid-cols-1 md:grid-cols-[14rem_auto_1fr] gap-3 items-end" @submit.prevent>
                    <div class="flex flex-col gap-2">
                        <label id="statut-documents-libelle" for="statut-documents" class="font-medium">Statut</label>
                        <Select v-model="filtres.statut" label-id="statut-documents" aria-labelledby="statut-documents-libelle" :options="STATUTS_DOCUMENT_PROPOSES" option-label="libelle" option-value="valeur" fluid />
                    </div>
                    <div class="flex items-center gap-2 md:pb-2">
                        <Checkbox v-model="filtres.peuFiables" input-id="peu-fiables" binary />
                        <label for="peu-fiables">Seulement les peu fiables</label>
                    </div>
                    <div v-if="peut('CONSULTER_CLIENTS')" class="flex flex-col gap-2">
                        <label for="client-documents" class="font-medium">Client</label>
                        <ChoixClient v-model="clientChoisi" input-id="client-documents" />
                    </div>
                </form>

                <p v-if="enLectureNombre" class="m-0 text-muted-color">
                    <i class="pi pi-spin pi-spinner mr-1" aria-hidden="true" />{{ nombre(enLectureNombre) }} document{{ enLectureNombre > 1 ? 's' : '' }} en cours de lecture : la liste se met à jour toute seule.
                </p>

                <div v-if="client" class="flex flex-wrap items-center gap-2">
                    <span
                        >Client : <router-link v-if="peut('CONSULTER_CLIENTS')" :to="{ path: '/clients', query: { client: client.idClient } }" class="font-medium">{{ client.nomComplet }}</router-link
                        ><strong v-else>{{ client.nomComplet }}</strong></span
                    >
                    <Button label="Tous les clients" icon="pi pi-times" text size="small" @click="sansParametre('client')" />
                </div>

                <p class="text-muted-color" aria-live="polite">{{ nombre(affiches.length) }} {{ affiches.length > 1 ? 'documents' : 'document' }}</p>

                <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
                    {{ erreur.message }}
                    <Button label="Réessayer" link class="ml-2 p-0" @click="recharger()" />
                </Message>

                <template v-else>
                    <!-- Grand écran : tableau. « hidden » est sur un cadre : le style de DataTable l'emporterait sur elle -->
                    <div class="hidden md:block">
                        <DataTable :value="affiches" :loading="chargement" data-key="idDocument" paginator :rows="20" :always-show-paginator="false" striped-rows>
                            <template #empty>Aucun document ne correspond à ces filtres.</template>
                            <Column header="N°">
                                <template #body="{ data }">
                                    <router-link :to="lienFiche(data)" class="font-medium">{{ data.idDocument }}</router-link>
                                </template>
                            </Column>
                            <Column header="Déposé le">
                                <template #body="{ data }">{{ date(data.dateUpload) }}</template>
                            </Column>
                            <Column header="Client">
                                <template #body="{ data }">{{ data.nomClient || '—' }}</template>
                            </Column>
                            <Column header="Type">
                                <template #body="{ data }">
                                    <span class="flex flex-wrap items-center gap-2">
                                        {{ data.typeDocument || '—' }}
                                        <Statut v-if="expiree(data)" niveau="critique" libelle="Expirée" />
                                    </span>
                                </template>
                            </Column>
                            <Column header="Fichier">
                                <template #body="{ data }"
                                    ><span class="break-all">{{ data.nomFichier || '—' }}</span></template
                                >
                            </Column>
                            <Column header="Confiance">
                                <template #body="{ data }">
                                    <span class="flex flex-wrap items-center gap-2">
                                        <span class="whitespace-nowrap">{{ confiance(data.scoreConfiance) }}</span>
                                        <Statut v-if="peuFiable(data)" niveau="attention" libelle="Peu fiable" />
                                    </span>
                                </template>
                            </Column>
                            <Column header="Statut">
                                <template #body="{ data }"><Statut v-bind="statutDocument(data.statutVerification)" /></template>
                            </Column>
                        </DataTable>
                    </div>

                    <!-- Téléphone : une carte par document -->
                    <div class="md:hidden flex flex-col gap-3">
                        <p v-if="chargement && documents.length === 0" class="text-muted-color">Chargement…</p>
                        <p v-else-if="affiches.length === 0" class="text-muted-color">Aucun document ne correspond à ces filtres.</p>
                        <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                            <li v-for="doc in affiches" :key="doc.idDocument">
                                <router-link :to="lienFiche(doc)" class="carte-lien">
                                    <span class="flex flex-wrap items-center justify-between gap-2">
                                        <span class="font-semibold">Document n° {{ doc.idDocument }}</span>
                                        <Statut v-bind="statutDocument(doc.statutVerification)" />
                                    </span>
                                    <span class="text-sm text-muted-color">{{ [doc.nomClient, doc.typeDocument].filter(Boolean).join(' · ') }}</span>
                                    <Statut v-if="expiree(doc)" niveau="critique" libelle="Expirée" />
                                    <span class="flex flex-wrap items-center gap-2">
                                        <span>Confiance : {{ confiance(doc.scoreConfiance) }}</span>
                                        <Statut v-if="peuFiable(doc)" niveau="attention" libelle="Peu fiable" />
                                    </span>
                                    <span class="text-sm text-muted-color"
                                        >Déposé le {{ date(doc.dateUpload) }} · <span class="break-all">{{ doc.nomFichier }}</span></span
                                    >
                                </router-link>
                            </li>
                        </ul>
                    </div>
                </template>
            </div>

            <div v-if="peut('DETECTER_ANOMALIES')" class="card">
                <SignalementPeuFiables aide="Le serveur regarde tous les documents, décidés compris. Les alertes créées se lisent dans la Supervision." />
            </div>
        </div>

        <template v-if="peut('VERIFIER_DOCUMENTS')">
            <DepotDocuments v-model:visible="depot" :client="client" :types="types" @depose="recharger" />
            <EssaiLecture v-model:visible="essai" />
        </template>
    </div>
</template>
