<script setup>
import FicheCompte from '@/components/comptes/FicheCompte.vue';
import OuvertureCompte from '@/components/comptes/OuvertureCompte.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant, nombre } from '@/service/format';
import { http } from '@/service/http';
import { statutCompte, STATUTS_COMPTE_PROPOSES, TYPES_COMPTE } from '@/service/libelles';
import { useListeServeur } from '@/service/listes';
import { peut } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les comptes de la banque : recherche par numéro ou titulaire, statut et type, liste paginée par le serveur. La fiche
 * d'un compte et son relevé s'ouvrent par l'adresse (/comptes?compte=12) ; /comptes?client=5 montre les comptes d'un
 * client. Les Finances ouvrent les comptes. La liste reste en place derrière une fiche : le retour la retrouve.
 */
const route = useRoute();
const router = useRouter();
const toast = useToast();

const entierPositif = (valeur) => {
    const n = Number(valeur);
    return Number.isInteger(n) && n > 0 ? n : null;
};
const idCompte = computed(() => entierPositif(route.query.compte));
const idClient = computed(() => entierPositif(route.query.client));

const filtres = reactive({ recherche: '', statut: null, typeCompte: null });
const liste = useListeServeur('/comptes', { tri: 'idCompte,desc', filtres: () => ({ ...filtres, idClient: idClient.value }) });
const ouverture = ref(false);

// Le titulaire de /comptes?client= : son nom, lu sur sa fiche (« client n° 5 » si elle ne se lit pas)
const titulaire = ref(null);
let numeroTitulaire = 0;

async function chargerTitulaire() {
    const demande = ++numeroTitulaire;
    const id = idClient.value;
    titulaire.value = id ? { idClient: id, nomComplet: `client n° ${id}` } : null;
    if (!id || !peut('CONSULTER_CLIENTS')) {
        return;
    }
    try {
        const { data } = await http.get(`/clients/${id}`);
        if (demande === numeroTitulaire) {
            titulaire.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
    }
}

const lienFiche = (compte) => ({ query: { ...route.query, compte: compte.idCompte } });

function sansParametre(nom) {
    const reste = { ...route.query };
    delete reste[nom];
    router.push({ query: reste });
}

async function apresOuverture(compte) {
    toast.add({ severity: 'success', summary: 'Compte ouvert', detail: compte?.numeroCompte, life: 4000 });
    await liste.charger();
    if (compte?.idCompte) {
        router.push(lienFiche(compte));
    }
}

// Un statut ou un type choisi relance la recherche ; le texte attend « Chercher »
watch(
    () => [filtres.statut, filtres.typeCompte],
    () => liste.recommencer()
);
watch(idClient, () => {
    chargerTitulaire();
    liste.recommencer();
});

onMounted(() => {
    liste.charger();
    chargerTitulaire();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Comptes et relevés</h1>
                <p>Recherche des comptes, leur relevé et leur gestion.</p>
            </div>
            <Button v-if="peut('GERER_COMPTES')" label="Ouvrir un compte" icon="pi pi-plus" @click="ouverture = true" />
        </div>

        <FicheCompte v-if="idCompte" :id-compte="idCompte" @fermer="sansParametre('compte')" @modifie="liste.charger()" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve avec sa page et sa recherche -->
        <div v-show="!idCompte" id="liste-comptes" class="card flex flex-col gap-4">
            <form role="search" aria-label="Chercher un compte" class="grid grid-cols-1 md:grid-cols-[1fr_12rem_12rem_auto] gap-3 items-end" @submit.prevent="liste.recommencer()">
                <div class="flex flex-col gap-2">
                    <label for="recherche-comptes" class="font-medium">Numéro de compte ou titulaire</label>
                    <InputText id="recherche-comptes" v-model="filtres.recherche" type="search" autocomplete="off" fluid />
                </div>
                <div class="flex flex-col gap-2">
                    <label id="statut-comptes-libelle" for="statut-comptes" class="font-medium">Statut</label>
                    <Select v-model="filtres.statut" label-id="statut-comptes" aria-labelledby="statut-comptes-libelle" :options="STATUTS_COMPTE_PROPOSES" option-label="libelle" option-value="valeur" placeholder="Tous" show-clear fluid />
                </div>
                <div class="flex flex-col gap-2">
                    <label id="type-comptes-libelle" for="type-comptes" class="font-medium">Type</label>
                    <Select v-model="filtres.typeCompte" label-id="type-comptes" aria-labelledby="type-comptes-libelle" :options="TYPES_COMPTE" placeholder="Tous" show-clear fluid />
                </div>
                <Button type="submit" label="Chercher" icon="pi pi-search" :loading="liste.chargement" />
            </form>

            <div v-if="titulaire" class="flex flex-wrap items-center gap-2">
                <span
                    >Titulaire : <router-link v-if="peut('CONSULTER_CLIENTS')" :to="{ path: '/clients', query: { client: titulaire.idClient } }" class="font-medium">{{ titulaire.nomComplet }}</router-link
                    ><strong v-else>{{ titulaire.nomComplet }}</strong></span
                >
                <Button label="Tous les titulaires" icon="pi pi-times" text size="small" @click="sansParametre('client')" />
            </div>

            <p class="text-muted-color" aria-live="polite">{{ nombre(liste.total) }} {{ liste.total > 1 ? 'comptes' : 'compte' }}</p>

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
                        data-key="idCompte"
                        sort-field="idCompte"
                        :sort-order="-1"
                        striped-rows
                        @page="liste.surPage"
                        @sort="liste.surTri"
                    >
                        <template #empty>Aucun compte ne correspond à cette recherche.</template>
                        <Column field="numeroCompte" header="Numéro" sortable>
                            <template #body="{ data }">
                                <router-link :to="lienFiche(data)" class="font-medium">{{ data.numeroCompte || '—' }}</router-link>
                            </template>
                        </Column>
                        <Column header="Titulaire">
                            <template #body="{ data }">{{ data.nomClient || '—' }}</template>
                        </Column>
                        <Column field="typeCompte" header="Type" sortable>
                            <template #body="{ data }">{{ data.typeCompte || '—' }}</template>
                        </Column>
                        <Column field="solde" header="Solde" sortable>
                            <template #body="{ data }">
                                <span class="whitespace-nowrap">{{ montant(data.solde, data.devise) }}</span>
                            </template>
                        </Column>
                        <Column field="statut" header="Statut" sortable>
                            <template #body="{ data }"><Statut v-bind="statutCompte(data.statut)" /></template>
                        </Column>
                        <Column field="dateOuverture" header="Ouvert le" sortable>
                            <template #body="{ data }">{{ date(data.dateOuverture) }}</template>
                        </Column>
                    </DataTable>
                </div>

                <!-- Téléphone : une carte par compte -->
                <div class="md:hidden flex flex-col gap-3">
                    <p v-if="liste.chargement && liste.lignes.length === 0" class="text-muted-color">Chargement…</p>
                    <p v-else-if="liste.lignes.length === 0" class="text-muted-color">Aucun compte ne correspond à cette recherche.</p>
                    <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                        <li v-for="compte in liste.lignes" :key="compte.idCompte">
                            <router-link :to="lienFiche(compte)" class="carte-lien">
                                <span class="flex flex-wrap items-center justify-between gap-2">
                                    <span class="font-semibold">{{ compte.numeroCompte || '—' }}</span>
                                    <Statut v-bind="statutCompte(compte.statut)" />
                                </span>
                                <span class="text-sm text-muted-color">{{ [compte.nomClient, compte.typeCompte].filter(Boolean).join(' · ') }}</span>
                                <span class="font-medium">{{ montant(compte.solde, compte.devise) }}</span>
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

        <OuvertureCompte v-if="peut('GERER_COMPTES')" v-model:visible="ouverture" :client="titulaire" @enregistre="apresOuverture" />
    </div>
</template>
