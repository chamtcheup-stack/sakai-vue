<script setup>
import SignalementPeuFiables from '@/components/documents/SignalementPeuFiables.vue';
import { ErreurApi } from '@/service/erreurs';
import { dateHeure } from '@/service/format';
import { http } from '@/service/http';
import { typeAlerte } from '@/service/libelles';
import { peut } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, ref } from 'vue';

/**
 * Alertes techniques : la file d'attente, les notifications envoyées et les totaux par type. Les nouvelles alertes et les
 * notifications arrivent en direct (Supervision.vue) ; les boutons traitent la file et cherchent les documents peu fiables.
 */
const props = defineProps({
    donnees: { type: Object, default: null }, // GET /api/dashboard/alertes, tenu à jour par le direct
    chargement: { type: Boolean, default: false }
});
const emit = defineEmits(['actualiser']);

const toast = useToast();
const traitement = ref(false);

const enAttente = computed(() => props.donnees?.enAttente ?? []);
const envoyees = computed(() => props.donnees?.envoyees ?? []);
const parType = computed(() =>
    Object.entries(props.donnees?.parType ?? {})
        .map(([type, nombre]) => ({ type, nombre, attente: props.donnees?.parTypeEnAttente?.[type] ?? 0 }))
        .sort((a, b) => b.nombre - a.nombre)
);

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

const traiter = () =>
    lancer(
        traitement,
        () => http.post('/dashboard/alertes/traiter'),
        (reponse) => {
            toast.add({ severity: 'success', summary: 'File traitée', detail: `${reponse.nombre} alerte(s) notifiée(s).`, life: 5000 });
            emit('actualiser');
        }
    );
</script>

<template>
    <div class="flex flex-col gap-5">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex flex-col gap-1">
                <h2>Alertes techniques</h2>
                <p class="text-muted-color">Erreurs de migration, documents peu fiables et lectures échouées. Les nouvelles arrivent en direct.</p>
            </div>
            <Button v-if="peut('TRAITER_ALERTES')" :label="`Traiter la file (${enAttente.length})`" icon="pi pi-send" :loading="traitement" :disabled="enAttente.length === 0" @click="traiter" />
        </div>

        <div class="grid grid-cols-1 gap-5 xl:grid-cols-3">
            <section class="flex flex-col gap-3 xl:col-span-2">
                <h3>En attente</h3>
                <div class="tableau-defilant">
                    <DataTable :value="enAttente" data-key="idAlerte" :loading="chargement" size="small" striped-rows paginator :rows="10" :always-show-paginator="false">
                        <template #empty>Aucune alerte en attente.</template>
                        <Column header="Reçue le">
                            <template #body="{ data }">{{ dateHeure(data.dateCreation) }}</template>
                        </Column>
                        <Column header="Type">
                            <template #body="{ data }">{{ typeAlerte(data.type) }}</template>
                        </Column>
                        <Column field="message" header="Message" />
                        <Column field="reference" header="Référence" />
                    </DataTable>
                </div>
            </section>

            <section class="flex flex-col gap-3">
                <h3>Par type</h3>
                <p v-if="parType.length === 0" class="text-muted-color">Aucune alerte récente.</p>
                <table v-else class="par-type">
                    <thead>
                        <tr>
                            <th scope="col">Type</th>
                            <th scope="col">En attente</th>
                            <th scope="col">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="ligne in parType" :key="ligne.type">
                            <th scope="row">{{ typeAlerte(ligne.type) }}</th>
                            <td>{{ ligne.attente }}</td>
                            <td>{{ ligne.nombre }}</td>
                        </tr>
                    </tbody>
                </table>

                <SignalementPeuFiables v-if="peut('DETECTER_ANOMALIES')" class="border-t border-surface pt-4" @signale="emit('actualiser')" />
            </section>
        </div>

        <section class="flex flex-col gap-3">
            <h3>Notifiées récemment</h3>
            <div class="tableau-defilant">
                <DataTable :value="envoyees" data-key="idAlerte" :loading="chargement" size="small" striped-rows paginator :rows="10" :always-show-paginator="false">
                    <template #empty>Aucune notification envoyée.</template>
                    <Column header="Notifiée le">
                        <template #body="{ data }">{{ dateHeure(data.dateEnvoi) }}</template>
                    </Column>
                    <Column header="Type">
                        <template #body="{ data }">{{ typeAlerte(data.type) }}</template>
                    </Column>
                    <Column field="message" header="Message" />
                </DataTable>
            </div>
        </section>
    </div>
</template>

<style scoped>
.par-type {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
}

.par-type th,
.par-type td {
    padding: 0.4rem 0.5rem;
    border-bottom: 1px solid var(--sce-grille);
    text-align: left;
    font-weight: 400;
}

.par-type thead th {
    color: var(--sce-encre-secondaire);
    font-weight: 500;
}

.par-type td {
    text-align: right;
    font-variant-numeric: tabular-nums;
}
</style>
