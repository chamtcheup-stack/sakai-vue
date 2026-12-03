<script setup>
import ChoixClient from '@/components/ChoixClient.vue';
import FichePret from '@/components/credit/FichePret.vue';
import PretSansDemande from '@/components/credit/PretSansDemande.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant, nombre } from '@/service/format';
import { http } from '@/service/http';
import { statutPret, STATUTS_PRET_PROPOSES } from '@/service/libelles';
import { useListeServeur } from '@/service/listes';
import { peut } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les prêts accordés : filtrés par statut et par client, le plus récent d'abord. La fiche d'un prêt s'ouvre par
 * l'adresse (/prets?pret=9) ; /prets?client=5 montre les prêts d'un client. Les Finances encaissent les échéances ;
 * les Engagements accordent un prêt sans demande ; l'administrateur lit.
 */
const route = useRoute();
const router = useRouter();
const toast = useToast();

const entierPositif = (valeur) => {
    const n = Number(valeur);
    return Number.isInteger(n) && n > 0 ? n : null;
};
const idPret = computed(() => entierPositif(route.query.pret));
const idClient = computed(() => entierPositif(route.query.client));

const filtres = reactive({ statut: null });
const liste = useListeServeur('/prets', { tri: 'dateOctroi,desc', filtres: () => ({ statut: filtres.statut, idClient: idClient.value }) });
const champTri = computed(() => liste.tri?.split(',')[0] ?? null);
const ordreTri = computed(() => (liste.tri?.endsWith(',asc') ? 1 : -1));
const sansDemande = ref(false);

// Le client de /prets?client= : son nom, lu sur sa fiche (« client n° 5 » si elle ne se lit pas)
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
        delete reste.pret;
        router.push({ query: reste });
        clientChoisi.value = null;
    }
});

const lienFiche = (pret) => ({ query: { ...route.query, pret: pret.idPret } });

function sansParametre(nom) {
    const reste = { ...route.query };
    delete reste[nom];
    router.push({ query: reste });
}

async function apresAccord(pret) {
    toast.add({ severity: 'success', summary: 'Prêt accordé', detail: `${pret.numeroPret} : ${montant(pret.montantAccorde)} versés sur le compte ${pret.numeroCompteDeblocage}.`, life: 6000 });
    await liste.charger();
    router.push({ query: { ...route.query, pret: pret.idPret } });
}

watch(
    () => filtres.statut,
    () => liste.recommencer()
);
watch(idClient, () => {
    chargerClient();
    liste.recommencer();
});

onMounted(() => {
    liste.charger();
    chargerClient();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete pas-a-imprimer">
            <div class="flex flex-col gap-1">
                <h1>Prêts et échéances</h1>
                <p>{{ peut('ENCAISSER_ECHEANCES') ? 'Les prêts accordés, leur échéancier et l’encaissement des échéances.' : 'Les prêts accordés, leur échéancier et leurs garanties.' }}</p>
            </div>
            <Button v-if="peut('GERER_PRETS')" label="Accorder un prêt sans demande" icon="pi pi-plus" @click="sansDemande = true" />
        </div>

        <FichePret v-if="idPret" :id-pret="idPret" @fermer="sansParametre('pret')" @modifie="liste.charger()" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve avec sa page et ses filtres -->
        <div v-show="!idPret" id="liste-prets" class="card flex flex-col gap-4 pas-a-imprimer">
            <form role="search" aria-label="Filtrer les prêts" class="grid grid-cols-1 md:grid-cols-[14rem_1fr] gap-3 items-end" @submit.prevent>
                <div class="flex flex-col gap-2">
                    <label id="statut-prets-libelle" for="statut-prets" class="font-medium">Statut</label>
                    <Select v-model="filtres.statut" label-id="statut-prets" aria-labelledby="statut-prets-libelle" :options="STATUTS_PRET_PROPOSES" option-label="libelle" option-value="valeur" placeholder="Tous" show-clear fluid />
                </div>
                <div v-if="peut('CONSULTER_CLIENTS')" class="flex flex-col gap-2">
                    <label for="client-prets" class="font-medium">Client</label>
                    <ChoixClient v-model="clientChoisi" input-id="client-prets" />
                </div>
            </form>

            <div v-if="client" class="flex flex-wrap items-center gap-2">
                <span
                    >Client : <router-link v-if="peut('CONSULTER_CLIENTS')" :to="{ path: '/clients', query: { client: client.idClient } }" class="font-medium">{{ client.nomComplet }}</router-link
                    ><strong v-else>{{ client.nomComplet }}</strong></span
                >
                <Button label="Tous les clients" icon="pi pi-times" text size="small" @click="sansParametre('client')" />
            </div>

            <p class="text-muted-color" aria-live="polite">{{ nombre(liste.total) }} {{ liste.total > 1 ? 'prêts' : 'prêt' }}</p>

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
                        data-key="idPret"
                        :sort-field="champTri"
                        :sort-order="ordreTri"
                        striped-rows
                        @page="liste.surPage"
                        @sort="liste.surTri"
                    >
                        <template #empty>Aucun prêt ne correspond à ces filtres.</template>
                        <Column field="idPret" header="Numéro" sortable>
                            <template #body="{ data }">
                                <router-link :to="lienFiche(data)" class="font-medium whitespace-nowrap">{{ data.numeroPret || `n° ${data.idPret}` }}</router-link>
                            </template>
                        </Column>
                        <Column header="Client">
                            <template #body="{ data }">{{ data.nomClient || '—' }}</template>
                        </Column>
                        <Column header="Produit">
                            <template #body="{ data }">{{ data.nomProduit || '—' }}</template>
                        </Column>
                        <Column field="montantAccorde" header="Montant" sortable>
                            <template #body="{ data }">
                                <span class="whitespace-nowrap">{{ montant(data.montantAccorde) }}</span>
                            </template>
                        </Column>
                        <Column field="dureeMois" header="Durée" sortable>
                            <template #body="{ data }">
                                <span class="whitespace-nowrap">{{ data.dureeMois ? `${data.dureeMois} mois` : '—' }}</span>
                            </template>
                        </Column>
                        <Column field="dateOctroi" header="Accordé le" sortable>
                            <template #body="{ data }">{{ date(data.dateOctroi) }}</template>
                        </Column>
                        <Column field="statut" header="Statut" sortable>
                            <template #body="{ data }"><Statut v-bind="statutPret(data.statut)" /></template>
                        </Column>
                    </DataTable>
                </div>

                <!-- Téléphone : une carte par prêt -->
                <div class="md:hidden flex flex-col gap-3">
                    <p v-if="liste.chargement && liste.lignes.length === 0" class="text-muted-color">Chargement…</p>
                    <p v-else-if="liste.lignes.length === 0" class="text-muted-color">Aucun prêt ne correspond à ces filtres.</p>
                    <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                        <li v-for="pret in liste.lignes" :key="pret.idPret">
                            <router-link :to="lienFiche(pret)" class="carte-lien">
                                <span class="flex flex-wrap items-center justify-between gap-2">
                                    <span class="font-semibold">{{ pret.numeroPret || `Prêt n° ${pret.idPret}` }}</span>
                                    <Statut v-bind="statutPret(pret.statut)" />
                                </span>
                                <span class="text-sm text-muted-color">{{ [pret.nomClient, pret.nomProduit].filter(Boolean).join(' · ') }}</span>
                                <span class="font-medium">{{ montant(pret.montantAccorde) }} · {{ pret.dureeMois }} mois</span>
                                <span class="text-sm text-muted-color">Accordé le {{ date(pret.dateOctroi) }}</span>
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

        <PretSansDemande v-if="peut('GERER_PRETS')" v-model:visible="sansDemande" @accorde="apresAccord" />
    </div>
</template>
