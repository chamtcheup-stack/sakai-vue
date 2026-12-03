<script setup>
import FicheClient from '@/components/clients/FicheClient.vue';
import FormulaireClient from '@/components/clients/FormulaireClient.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, nombre } from '@/service/format';
import { http } from '@/service/http';
import { useListeServeur } from '@/service/listes';
import { peut } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les clients de la banque : recherche (nom, prénom, e-mail, téléphone) et ville, liste paginée par le serveur, fiche
 * ouverte par l'adresse (/clients?client=5), inscription par le Secrétariat. La liste reste en place derrière une fiche :
 * le retour la retrouve telle qu'elle était.
 */
const route = useRoute();
const router = useRouter();
const toast = useToast();

const filtres = reactive({ recherche: '', ville: '' });
const liste = useListeServeur('/clients', { tri: 'nom,asc', filtres: () => ({ ...filtres }) });
const villes = ref([]);
const inscription = ref(false);

const idClient = computed(() => {
    const n = Number(route.query.client);
    return Number.isInteger(n) && n > 0 ? n : null;
});

const lienFiche = (client) => ({ query: { ...route.query, client: client.idClient } });

function fermerFiche() {
    // eslint-disable-next-line no-unused-vars
    const { client, ...reste } = route.query;
    router.push({ query: reste });
}

async function apresInscription(client) {
    toast.add({ severity: 'success', summary: 'Client inscrit', detail: client?.nomComplet, life: 4000 });
    await liste.charger();
    if (client?.idClient) {
        router.push(lienFiche(client));
    }
}

// Les villes des agences, proposées pendant la saisie ; toute autre ville reste possible
async function chargerVilles() {
    try {
        const { data } = await http.get('/sce/presentation');
        villes.value = [...new Set((data.agences ?? []).map((a) => a.ville).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
    }
}

onMounted(() => {
    liste.charger();
    chargerVilles();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Clients</h1>
                <p>Recherche des clients de la banque, leur fiche et leurs comptes.</p>
            </div>
            <Button v-if="peut('GERER_CLIENTS')" label="Inscrire un client" icon="pi pi-user-plus" @click="inscription = true" />
        </div>

        <FicheClient v-if="idClient" :id-client="idClient" @fermer="fermerFiche" @modifie="liste.charger()" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve avec sa page et sa recherche -->
        <div v-show="!idClient" id="liste-clients" class="card flex flex-col gap-4">
            <form role="search" aria-label="Chercher un client" class="grid grid-cols-1 md:grid-cols-[1fr_14rem_auto] gap-3 items-end" @submit.prevent="liste.recommencer()">
                <div class="flex flex-col gap-2">
                    <label for="recherche-clients" class="font-medium">Nom, prénom, e-mail ou téléphone</label>
                    <InputText id="recherche-clients" v-model="filtres.recherche" type="search" autocomplete="off" fluid />
                </div>
                <div class="flex flex-col gap-2">
                    <label for="ville-clients" class="font-medium">Ville</label>
                    <InputText id="ville-clients" v-model="filtres.ville" list="villes-clients" autocomplete="off" fluid />
                    <datalist id="villes-clients">
                        <option v-for="ville in villes" :key="ville" :value="ville" />
                    </datalist>
                </div>
                <Button type="submit" label="Chercher" icon="pi pi-search" :loading="liste.chargement" />
            </form>

            <p class="text-muted-color" aria-live="polite">{{ nombre(liste.total) }} {{ liste.total > 1 ? 'clients' : 'client' }}</p>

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
                        data-key="idClient"
                        sort-field="nom"
                        :sort-order="1"
                        striped-rows
                        @page="liste.surPage"
                        @sort="liste.surTri"
                    >
                        <template #empty>Aucun client ne correspond à cette recherche.</template>
                        <Column field="nom" header="Client" sortable>
                            <template #body="{ data }">
                                <router-link :to="lienFiche(data)" class="font-medium">{{ data.nomComplet || '—' }}</router-link>
                            </template>
                        </Column>
                        <Column header="Type">
                            <template #body="{ data }">{{ data.typeClient || '—' }}</template>
                        </Column>
                        <Column field="email" header="Contact" sortable>
                            <template #body="{ data }">
                                <div class="flex flex-col">
                                    <span class="break-all">{{ data.email || '—' }}</span>
                                    <small v-if="data.telephone" class="text-muted-color">{{ data.telephone }}</small>
                                </div>
                            </template>
                        </Column>
                        <Column field="ville" header="Ville" sortable>
                            <template #body="{ data }">{{ data.ville || '—' }}</template>
                        </Column>
                        <Column header="Agence">
                            <template #body="{ data }">{{ data.nomAgence || '—' }}</template>
                        </Column>
                        <Column field="dateInscription" header="Inscrit le" sortable>
                            <template #body="{ data }">{{ date(data.dateInscription) }}</template>
                        </Column>
                    </DataTable>
                </div>

                <!-- Téléphone : une carte par client -->
                <div class="md:hidden flex flex-col gap-3">
                    <p v-if="liste.chargement && liste.lignes.length === 0" class="text-muted-color">Chargement…</p>
                    <p v-else-if="liste.lignes.length === 0" class="text-muted-color">Aucun client ne correspond à cette recherche.</p>
                    <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                        <li v-for="client in liste.lignes" :key="client.idClient">
                            <router-link :to="lienFiche(client)" class="carte-lien">
                                <span class="font-semibold">{{ client.nomComplet || '—' }}</span>
                                <span class="text-sm text-muted-color">{{ [client.typeClient, client.ville, client.nomAgence].filter(Boolean).join(' · ') }}</span>
                                <span v-if="client.email || client.telephone" class="text-sm break-all">{{ client.email || client.telephone }}</span>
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

        <FormulaireClient v-model:visible="inscription" @enregistre="apresInscription" />
    </div>
</template>
