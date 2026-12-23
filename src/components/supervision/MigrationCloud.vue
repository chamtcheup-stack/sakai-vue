<script setup>
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { dateHeure, nombre, nombreSigne } from '@/service/format';
import { http } from '@/service/http';
import { statutMigration } from '@/service/libelles';
import { peut } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, ref } from 'vue';

/** Migration de la base locale vers le cloud : dernière vérification, état de chaque table, comparaison à la demande. */
const props = defineProps({
    vue: { type: Object, default: null }, // GET /api/dashboard/migration
    chargement: { type: Boolean, default: false }
});
const emit = defineEmits(['actualisee']);

const toast = useToast();
const verification = ref(false);
const comparaison = ref(null);
const comparer = ref(false);

const cloud = computed(() => props.vue?.cloudConfigure === true);
// Après la bascule, l'application tourne sur la base cloud : la base locale, figée, se lit par sa propre connexion
const apresBascule = computed(() => props.vue?.apresBascule === true);
const sansSource = computed(() => apresBascule.value && props.vue?.sourceConfiguree !== true);
const stats = computed(() => props.vue?.statistiques ?? { total: 0, nbTermine: 0, nbErreur: 0, nbEnCours: 0 });
const tables = computed(() => props.vue?.tables ?? []);

async function lancer(enCours, appel, reussite) {
    enCours.value = true;
    try {
        reussite((await appel()).data);
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        toast.add({ severity: 'error', summary: 'Action impossible', detail: erreur.message, life: 8000 });
    } finally {
        enCours.value = false;
    }
}

const verifier = () =>
    lancer(
        verification,
        () => http.post('/dashboard/migration/verifier'),
        (vue) => {
            emit('actualisee', vue);
            toast.add({ severity: 'success', summary: 'Vérification terminée', detail: `${vue.statistiques.nbTermine} table(s) sur ${vue.statistiques.total} à jour.`, life: 5000 });
        }
    );

const lancerComparaison = () =>
    lancer(
        comparer,
        () => http.get('/dashboard/comparateur'),
        (resultat) => (comparaison.value = resultat)
    );

// Cloud moins local : « +2 » = deux lignes de plus dans le cloud (normal après la bascule) ; « — » si une base n'a pas de chiffre
const ecart = (table) => (Number.isFinite(table.nbLignesLocal) && Number.isFinite(table.nbLignesCloud) ? table.nbLignesCloud - table.nbLignesLocal : null);
</script>

<template>
    <div class="flex flex-col gap-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex flex-col gap-1">
                <h2>Migration vers le cloud</h2>
                <p class="text-muted-color">
                    <template v-if="vue?.derniereVerification">Dernière vérification le {{ dateHeure(vue.derniereVerification) }}.</template>
                    <template v-else>Aucune vérification pour l’instant.</template>
                </p>
            </div>
            <div class="flex flex-wrap gap-2">
                <Button v-if="peut('COMPARER_DONNEES')" label="Comparer les deux bases" icon="pi pi-arrow-right-arrow-left" severity="secondary" outlined :loading="comparer" :disabled="!cloud || sansSource" @click="lancerComparaison" />
                <Button v-if="peut('VERIFIER_MIGRATION')" label="Vérifier maintenant" icon="pi pi-refresh" :loading="verification" :disabled="!cloud || sansSource" @click="verifier" />
            </div>
        </div>

        <Message v-if="vue && !cloud" severity="info" icon="pi pi-info-circle">
            La base cloud n’est pas encore configurée : la vérification et la comparaison sont impossibles. Les réglages app.migration.cloud.* se renseignent dans secrets.properties, sur le serveur.
        </Message>
        <Message v-if="vue && sansSource" severity="info" icon="pi pi-info-circle">
            L’application tourne sur la base cloud, mais la base locale n’est pas renseignée : la vérification et la comparaison sont impossibles. Les réglages app.migration.source.* se renseignent dans secrets.properties, sur le serveur.
        </Message>
        <Message v-else-if="vue && cloud && apresBascule" severity="info" icon="pi pi-info-circle">
            L’application tourne sur la base cloud depuis la bascule. La base locale, figée, sert de référence : une table est à jour si le cloud a au moins toutes ses lignes.
        </Message>

        <div v-if="stats.total > 0" class="flex flex-col gap-2">
            <div class="flex flex-wrap justify-between gap-2 text-sm">
                <span>{{ stats.nbTermine }} table(s) sur {{ stats.total }} à jour</span>
                <span class="flex flex-wrap gap-4">
                    <Statut niveau="bon" :libelle="`${stats.nbTermine} terminée(s)`" />
                    <Statut niveau="attention" :libelle="`${stats.nbEnCours} en cours`" />
                    <Statut niveau="critique" :libelle="`${stats.nbErreur} en erreur`" />
                </span>
            </div>
            <ProgressBar :value="Math.round(vue.tauxAvancement)" :show-value="false" class="barre-avancement" aria-label="Avancement de la migration" />
        </div>

        <div class="tableau-defilant">
            <DataTable :value="tables" data-key="nomTable" :loading="chargement" sort-field="nomTable" :sort-order="1" size="small" striped-rows>
                <template #empty>Pas encore d’état des tables : lancez une vérification.</template>
                <Column field="nomTable" header="Table" sortable />
                <Column field="statut" header="État" sortable>
                    <template #body="{ data }"><Statut v-bind="statutMigration(data.statut)" /></template>
                </Column>
                <Column field="nbLignesLocal" header="Lignes en local" sortable class="text-right">
                    <template #body="{ data }">{{ nombre(data.nbLignesLocal) }}</template>
                </Column>
                <Column field="nbLignesCloud" header="Lignes dans le cloud" sortable class="text-right">
                    <template #body="{ data }">{{ nombre(data.nbLignesCloud) }}</template>
                </Column>
                <Column header="Écart" class="text-right">
                    <template #body="{ data }">{{ nombreSigne(ecart(data)) }}</template>
                </Column>
                <Column field="message" header="Détail" />
            </DataTable>
        </div>

        <section v-if="comparaison" class="flex flex-col gap-3 border-t border-surface pt-4" aria-live="polite">
            <h3>Comparaison du {{ dateHeure(comparaison.date) }}</h3>
            <p v-if="apresBascule" class="text-muted-color">Après la bascule, des lignes en plus dans le cloud sont normales : ce sont les opérations faites depuis.</p>
            <Message v-if="comparaison.erreur" severity="error" icon="pi pi-exclamation-circle">{{ comparaison.erreur }}</Message>
            <Statut v-else-if="comparaison.ecarts.length === 0" niveau="bon" libelle="Les deux bases ont le même nombre de lignes dans chaque table." />
            <div v-else class="tableau-defilant">
                <DataTable :value="comparaison.ecarts" data-key="nomTable" size="small">
                    <Column field="nomTable" header="Table avec un écart" />
                    <Column header="Local" class="text-right">
                        <template #body="{ data }">{{ nombre(data.valeurLocale) }}</template>
                    </Column>
                    <Column header="Cloud" class="text-right">
                        <template #body="{ data }">{{ nombre(data.valeurCloud) }}</template>
                    </Column>
                </DataTable>
            </div>
        </section>
    </div>
</template>

<style scoped>
.barre-avancement {
    height: 0.5rem;
}
</style>
