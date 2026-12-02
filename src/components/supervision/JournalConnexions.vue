<script setup>
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { dateHeure } from '@/service/format';
import { http } from '@/service/http';
import { espaceConnexion, resultatConnexion } from '@/service/libelles';
import { onMounted, reactive, ref } from 'vue';

/** Tentatives de connexion, réussies ou non, du personnel et des clients (GET /api/journal-connexions). */
const TAILLE = 25;
const RESULTATS = [
    { libelle: 'Tous les résultats', valeur: null },
    { libelle: 'Réussies', valeur: 'REUSSIE' },
    { libelle: 'Échecs', valeur: 'ECHEC' },
    { libelle: 'Bloquées', valeur: 'BLOQUEE' }
];
const ESPACES = [
    { libelle: 'Tous les espaces', valeur: null },
    { libelle: 'Personnel', valeur: 'DASHBOARD' },
    { libelle: 'Client', valeur: 'CLIENT' }
];

const filtres = reactive({ resultat: null, espace: null, identifiant: '' });
const lignes = ref([]);
const total = ref(0);
const premier = ref(0);
const chargement = ref(false);
const erreur = ref('');

async function charger(page = 0) {
    chargement.value = true;
    erreur.value = '';
    try {
        const params = { page, taille: TAILLE };
        for (const [nom, valeur] of Object.entries(filtres)) {
            if (valeur && String(valeur).trim()) {
                params[nom] = String(valeur).trim();
            }
        }
        const { data } = await http.get('/journal-connexions', { params });
        lignes.value = data.elements;
        total.value = data.totalElements;
        premier.value = data.numeroPage * data.taillePage;
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        erreur.value = e.message;
    } finally {
        chargement.value = false;
    }
}

onMounted(() => charger());
</script>

<template>
    <div class="flex flex-col gap-4">
        <div class="flex flex-col gap-1">
            <h2>Connexions</h2>
            <p class="text-muted-color">Qui s’est connecté, depuis quelle adresse, et les essais refusés. Jamais le mot de passe saisi.</p>
        </div>

        <form class="flex flex-wrap items-center gap-3" role="search" @submit.prevent="charger()">
            <Select v-model="filtres.resultat" :options="RESULTATS" option-label="libelle" option-value="valeur" aria-label="Filtrer par résultat" @change="charger()" />
            <Select v-model="filtres.espace" :options="ESPACES" option-label="libelle" option-value="valeur" aria-label="Filtrer par espace" @change="charger()" />
            <IconField>
                <InputIcon class="pi pi-search" />
                <InputText v-model="filtres.identifiant" placeholder="Adresse e-mail saisie" aria-label="Rechercher une adresse e-mail" />
            </IconField>
            <Button type="submit" label="Chercher" severity="secondary" outlined />
        </form>

        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger()" />
        </Message>

        <div v-else class="tableau-defilant">
            <DataTable :value="lignes" lazy paginator :rows="TAILLE" :total-records="total" :first="premier" :loading="chargement" data-key="idConnexion" size="small" striped-rows @page="(e) => charger(e.page)">
                <template #empty>Aucune tentative de connexion.</template>
                <Column header="Date">
                    <template #body="{ data }">{{ dateHeure(data.dateTentative) }}</template>
                </Column>
                <Column header="Espace">
                    <template #body="{ data }">{{ espaceConnexion(data.espace) }}</template>
                </Column>
                <Column field="identifiant" header="Adresse saisie" class="break-all" />
                <Column header="Résultat">
                    <template #body="{ data }"><Statut v-bind="resultatConnexion(data.resultat)" /></template>
                </Column>
                <Column header="Motif">
                    <template #body="{ data }">{{ data.motif || '—' }} <span v-if="data.verrouillage" class="text-muted-color"> · a bloqué le compte</span></template>
                </Column>
                <Column field="adresseIp" header="Adresse IP" />
            </DataTable>
        </div>
    </div>
</template>
