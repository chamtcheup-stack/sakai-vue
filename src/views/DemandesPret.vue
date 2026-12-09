<script setup>
import ChoixClient from '@/components/ChoixClient.vue';
import FicheDemande from '@/components/credit/FicheDemande.vue';
import NouvelleDemande from '@/components/credit/NouvelleDemande.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant, nombre } from '@/service/format';
import { http, total } from '@/service/http';
import { statutDemande, STATUTS_DEMANDE_PROPOSES } from '@/service/libelles';
import { useListeServeur } from '@/service/listes';
import { peut } from '@/service/session';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les demandes de prêt déposées par les clients : en attente par défaut (la plus ancienne d'abord, comme une file),
 * filtrées par statut et par client, avec le nombre de demandes en attente, accordées et refusées. La fiche d'une
 * demande s'ouvre par l'adresse (/demandes-pret?demande=12) ; /demandes-pret?client=5 montre les demandes d'un client.
 * Les Engagements accordent ou refusent ; le Secrétariat saisit une demande au nom d'un client (« Nouvelle demande »,
 * choix « A » du 2026-12-08) sans la décider ; les Finances et l'administrateur lisent.
 */
const route = useRoute();
const router = useRouter();

const entierPositif = (valeur) => {
    const n = Number(valeur);
    return Number.isInteger(n) && n > 0 ? n : null;
};
const idDemande = computed(() => entierPositif(route.query.demande));
const idClient = computed(() => entierPositif(route.query.client));

// En attente : la plus ancienne d'abord ; les autres statuts : la plus récente d'abord
const triPour = (statut) => (statut === 'EN_ATTENTE' ? 'dateDemande,asc' : 'dateDemande,desc');
const filtres = reactive({ statut: 'EN_ATTENTE' });
const liste = useListeServeur('/demandes-pret', { tri: triPour(filtres.statut), filtres: () => ({ statut: filtres.statut, idClient: idClient.value }) });
const champTri = computed(() => liste.tri?.split(',')[0] ?? null);
const ordreTri = computed(() => (liste.tri?.endsWith(',asc') ? 1 : -1));

// ----- Chiffres : le nombre de demandes de chaque statut (X-Total-Count d'une page d'une ligne) -----
const CHIFFRES = [
    { statut: 'EN_ATTENTE', libelle: 'En attente' },
    { statut: 'VALIDE', libelle: 'Accordées' },
    { statut: 'REFUSEE', libelle: 'Refusées' }
];
const chiffres = reactive({});
const erreurChiffres = ref('');
let numeroChiffres = 0;

async function chargerChiffres() {
    const lecture = ++numeroChiffres;
    const client = idClient.value ? { idClient: idClient.value } : {};
    try {
        const reponses = await Promise.all(CHIFFRES.map(({ statut }) => http.get('/demandes-pret', { params: { statut, taille: 1, ...client } })));
        if (lecture === numeroChiffres) {
            CHIFFRES.forEach(({ statut }, i) => (chiffres[statut] = total(reponses[i])));
            erreurChiffres.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numeroChiffres) {
            erreurChiffres.value = e.message;
        }
    }
}

const tuiles = computed(() => CHIFFRES.map(({ statut, libelle }) => ({ libelle, valeur: chiffres[statut] === undefined ? '—' : nombre(chiffres[statut]) })));

// ----- Le client de /demandes-pret?client= : son nom, lu sur sa fiche (« client n° 5 » si elle ne se lit pas) -----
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
        delete reste.demande;
        router.push({ query: reste });
        clientChoisi.value = null;
    }
});

const lienFiche = (demande) => ({ query: { ...route.query, demande: demande.idDemande } });

function sansParametre(nom) {
    const reste = { ...route.query };
    delete reste[nom];
    router.push({ query: reste });
}

function apresDecision() {
    liste.charger();
    chargerChiffres();
}

// ----- Nouvelle demande (Secrétariat) : la demande déposée s'ouvre, la liste et les chiffres se relisent -----
const saisie = ref(false);

function apresDepot(demande) {
    apresDecision();
    if (demande?.idDemande) {
        router.push({ query: { ...route.query, demande: demande.idDemande } });
    }
}

const introduction = computed(() => {
    if (peut('DECIDER_DEMANDES')) {
        return 'Les demandes des clients : éligibilité, octroi ou refus motivé.';
    }
    if (peut('SAISIR_DEMANDES')) {
        return 'Les demandes des clients : saisie et annulation. La décision revient aux Engagements.';
    }
    return 'Les demandes des clients et leur décision, en lecture.';
});

watch(
    () => filtres.statut,
    (statut) => {
        liste.tri = triPour(statut);
        liste.recommencer();
    }
);
watch(idClient, () => {
    chargerClient();
    chargerChiffres();
    liste.recommencer();
});

onMounted(() => {
    liste.charger();
    chargerChiffres();
    chargerClient();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Demandes de prêt</h1>
                <p>{{ introduction }}</p>
            </div>
            <Button v-if="peut('SAISIR_DEMANDES')" label="Nouvelle demande" icon="pi pi-plus" @click="saisie = true" />
        </div>

        <FicheDemande v-if="idDemande" :id-demande="idDemande" @fermer="sansParametre('demande')" @modifie="apresDecision" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve avec sa page et ses filtres -->
        <div v-show="!idDemande" class="flex flex-col gap-6">
            <div class="tuiles">
                <Tuile v-for="t in tuiles" :key="t.libelle" v-bind="t" />
            </div>
            <Message v-if="erreurChiffres" severity="warn" icon="pi pi-exclamation-triangle">Chiffres : {{ erreurChiffres }}</Message>

            <div id="liste-demandes" class="card flex flex-col gap-4">
                <form role="search" aria-label="Filtrer les demandes" class="grid grid-cols-1 md:grid-cols-[14rem_1fr] gap-3 items-end" @submit.prevent>
                    <div class="flex flex-col gap-2">
                        <label id="statut-demandes-libelle" for="statut-demandes" class="font-medium">Statut</label>
                        <Select v-model="filtres.statut" label-id="statut-demandes" aria-labelledby="statut-demandes-libelle" :options="STATUTS_DEMANDE_PROPOSES" option-label="libelle" option-value="valeur" placeholder="Tous" show-clear fluid />
                    </div>
                    <div v-if="peut('CONSULTER_CLIENTS')" class="flex flex-col gap-2">
                        <label for="client-demandes" class="font-medium">Client</label>
                        <ChoixClient v-model="clientChoisi" input-id="client-demandes" />
                    </div>
                </form>

                <div v-if="client" class="flex flex-wrap items-center gap-2">
                    <span
                        >Client : <router-link v-if="peut('CONSULTER_CLIENTS')" :to="{ path: '/clients', query: { client: client.idClient } }" class="font-medium">{{ client.nomComplet }}</router-link
                        ><strong v-else>{{ client.nomComplet }}</strong></span
                    >
                    <Button label="Tous les clients" icon="pi pi-times" text size="small" @click="sansParametre('client')" />
                </div>

                <p class="text-muted-color" aria-live="polite">{{ nombre(liste.total) }} {{ liste.total > 1 ? 'demandes' : 'demande' }}</p>

                <Message v-if="liste.erreur" severity="error" icon="pi pi-exclamation-circle">
                    {{ liste.erreur.message }}
                    <Button label="Réessayer" link class="ml-2 p-0" @click="liste.charger()" />
                </Message>

                <template v-else>
                    <!-- Grand écran : tableau. « hidden » est sur un cadre : le style de DataTable l'emporterait sur elle -->
                    <div class="hidden md:block">
                        <DataTable
                            :value="liste.lignes"
                            lazy
                            paginator
                            :rows="liste.taille"
                            :total-records="liste.total"
                            :first="liste.premiere"
                            :loading="liste.chargement"
                            data-key="idDemande"
                            :sort-field="champTri"
                            :sort-order="ordreTri"
                            striped-rows
                            @page="liste.surPage"
                            @sort="liste.surTri"
                        >
                            <template #empty>Aucune demande ne correspond à ces filtres.</template>
                            <Column field="idDemande" header="N°" sortable>
                                <template #body="{ data }">
                                    <router-link :to="lienFiche(data)" class="font-medium">{{ data.idDemande }}</router-link>
                                </template>
                            </Column>
                            <Column field="dateDemande" header="Déposée le" sortable>
                                <template #body="{ data }">{{ date(data.dateDemande) }}</template>
                            </Column>
                            <Column header="Client">
                                <template #body="{ data }">{{ data.nomClient || '—' }}</template>
                            </Column>
                            <Column header="Produit">
                                <template #body="{ data }">{{ data.nomProduit || '—' }}</template>
                            </Column>
                            <Column field="montantSouhaite" header="Montant" sortable>
                                <template #body="{ data }">
                                    <span class="whitespace-nowrap">{{ montant(data.montantSouhaite) }}</span>
                                </template>
                            </Column>
                            <Column field="dureeSouhaiteeMois" header="Durée" sortable>
                                <template #body="{ data }">
                                    <span class="whitespace-nowrap">{{ data.dureeSouhaiteeMois ? `${data.dureeSouhaiteeMois} mois` : '—' }}</span>
                                </template>
                            </Column>
                            <Column field="statut" header="Statut" sortable>
                                <template #body="{ data }"><Statut v-bind="statutDemande(data.statut)" /></template>
                            </Column>
                        </DataTable>
                    </div>

                    <!-- Téléphone : une carte par demande -->
                    <div class="md:hidden flex flex-col gap-3">
                        <p v-if="liste.chargement && liste.lignes.length === 0" class="text-muted-color">Chargement…</p>
                        <p v-else-if="liste.lignes.length === 0" class="text-muted-color">Aucune demande ne correspond à ces filtres.</p>
                        <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                            <li v-for="demande in liste.lignes" :key="demande.idDemande">
                                <router-link :to="lienFiche(demande)" class="carte-lien">
                                    <span class="flex flex-wrap items-center justify-between gap-2">
                                        <span class="font-semibold">Demande n° {{ demande.idDemande }}</span>
                                        <Statut v-bind="statutDemande(demande.statut)" />
                                    </span>
                                    <span class="text-sm text-muted-color">{{ [demande.nomClient, demande.nomProduit].filter(Boolean).join(' · ') }}</span>
                                    <span class="font-medium">{{ montant(demande.montantSouhaite) }} · {{ demande.dureeSouhaiteeMois }} mois</span>
                                    <span class="text-sm text-muted-color">Déposée le {{ date(demande.dateDemande) }}</span>
                                </router-link>
                            </li>
                        </ul>
                        <Paginator
                            v-if="liste.total > liste.taille"
                            :rows="liste.taille"
                            :total-records="liste.total"
                            :first="liste.premiere"
                            template="PrevPageLink CurrentPageReport NextPageLink"
                            current-page-report-template="Page {currentPage} sur {totalPages}"
                            @page="liste.surPage"
                        />
                    </div>
                </template>
            </div>
        </div>

        <NouvelleDemande v-if="peut('SAISIR_DEMANDES')" v-model:visible="saisie" :client="client" @deposee="apresDepot" />
    </div>
</template>
