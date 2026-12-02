<script setup>
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { dateHeure, nombre } from '@/service/format';
import { http } from '@/service/http';
import { statutMigration, typeOperation } from '@/service/libelles';
import { onMounted, reactive, ref } from 'vue';

/** Journal des opérations techniques (vérifications, connexions au cloud, détections, traitements), page par page. */
const TAILLE = 20;
const STATUTS = [
    { libelle: 'Tous les états', valeur: null },
    { libelle: 'Terminé', valeur: 'TERMINE' },
    { libelle: 'En cours', valeur: 'EN_COURS' },
    { libelle: 'Erreur', valeur: 'ERREUR' }
];

const filtres = reactive({ statut: null, plusRecents: true });
const lignes = ref([]);
const total = ref(0);
const premier = ref(0);
const chargement = ref(false);
const erreur = ref('');

async function charger(page = 1) {
    chargement.value = true;
    erreur.value = '';
    try {
        const params = { page, taille: TAILLE, ordre: filtres.plusRecents ? 'decroissant' : 'croissant', ...(filtres.statut ? { statut: filtres.statut } : {}) };
        const { data } = await http.get('/dashboard/journal', { params });
        lignes.value = data.elements;
        total.value = data.totalElements;
        premier.value = (data.numeroPage - 1) * data.taillePage;
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        erreur.value = e.message;
    } finally {
        chargement.value = false;
    }
}

const changerPage = (evenement) => charger(evenement.page + 1);

defineExpose({ recharger: () => charger(premier.value / TAILLE + 1) });
onMounted(() => charger());
</script>

<template>
    <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="flex flex-col gap-1">
                <h2>Journal des opérations</h2>
                <p class="text-muted-color">Chaque vérification, connexion au cloud, détection et traitement d’alertes.</p>
            </div>
            <div class="flex flex-wrap items-center gap-3">
                <Select v-model="filtres.statut" :options="STATUTS" option-label="libelle" option-value="valeur" aria-label="Filtrer par état" @change="charger()" />
                <ToggleButton v-model="filtres.plusRecents" on-label="Plus récentes d’abord" off-label="Plus anciennes d’abord" on-icon="pi pi-sort-amount-down" off-icon="pi pi-sort-amount-up-alt" @change="charger()" />
            </div>
        </div>

        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger()" />
        </Message>

        <div v-else class="tableau-defilant">
            <DataTable :value="lignes" lazy paginator :rows="TAILLE" :total-records="total" :first="premier" :loading="chargement" data-key="idOperation" size="small" striped-rows @page="changerPage">
                <template #empty>Aucune opération.</template>
                <Column header="Date">
                    <template #body="{ data }">{{ dateHeure(data.dateOperation) }}</template>
                </Column>
                <Column header="Opération">
                    <template #body="{ data }">{{ typeOperation(data.typeOperation) }}</template>
                </Column>
                <Column field="nomTable" header="Table" />
                <Column header="État">
                    <template #body="{ data }"><Statut v-bind="statutMigration(data.statut)" /></template>
                </Column>
                <Column header="Local / cloud" class="text-right whitespace-nowrap">
                    <template #body="{ data }">
                        <template v-if="data.nbLignesLocal !== null || data.nbLignesCloud !== null">{{ nombre(data.nbLignesLocal) }} / {{ nombre(data.nbLignesCloud) }}</template>
                    </template>
                </Column>
                <Column field="message" header="Détail" />
            </DataTable>
        </div>
    </div>
</template>
