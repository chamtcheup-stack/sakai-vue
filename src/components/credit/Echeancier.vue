<script setup>
import Statut from '@/components/Statut.vue';
import { date, dateHeure, montant } from '@/service/format';
import { statutEcheance } from '@/service/libelles';
import { etatEcheance } from '@/service/recouvrement';
import { computed, nextTick, ref } from 'vue';

/**
 * L'échéancier d'un prêt, imprimable : chaque échéance avec sa date, son montant dû, ce qui a été payé et quand, et son
 * état (une échéance non payée dont la date est passée est en retard, même avant le marquage de la nuit). Le bouton
 * « Encaisser » n'apparaît que sur l'échéance « encaissable » (la plus ancienne non payée, pour qui encaisse).
 * « imprimable » : faux quand un reçu est à l'écran, pour qu'une seule zone s'imprime.
 */
const props = defineProps({
    pret: { type: Object, required: true },
    echeances: { type: Array, required: true },
    imprimable: { type: Boolean, default: true },
    encaissable: { type: Number, default: null }
});
const emit = defineEmits(['encaisser']);

const imprimeLe = ref('');
const lignes = computed(() => [...props.echeances].sort((a, b) => (a.numeroEcheance ?? 0) - (b.numeroEcheance ?? 0)));

// La date d'impression s'écrit dans la page avant que le navigateur ne la fige pour l'imprimer
async function imprimer() {
    imprimeLe.value = dateHeure(new Date());
    await nextTick();
    window.print();
}
</script>

<template>
    <section id="echeancier" class="card flex flex-col gap-4" :class="{ 'zone-impression': imprimable }" aria-labelledby="titre-echeancier">
        <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
                <p class="seulement-impression font-semibold">SCE · échéancier imprimé le {{ imprimeLe }}</p>
                <h3 id="titre-echeancier" class="titre-section">Échéancier du prêt {{ pret.numeroPret }}</h3>
                <p class="text-muted-color">{{ [pret.nomClient, `${montant(pret.montantAccorde)} sur ${pret.dureeMois} mois`].filter(Boolean).join(' · ') }}</p>
            </div>
            <Button v-if="imprimable" label="Imprimer l’échéancier" icon="pi pi-print" outlined class="pas-a-imprimer" :disabled="lignes.length === 0" @click="imprimer" />
        </div>

        <p v-if="lignes.length === 0" class="text-muted-color">Aucune échéance enregistrée pour ce prêt.</p>
        <div v-else class="tableau-defilant">
            <table class="table-echeancier">
                <thead>
                    <tr>
                        <th scope="col">N°</th>
                        <th scope="col">Date</th>
                        <th scope="col" class="nombre">Montant dû</th>
                        <th scope="col" class="nombre">Payé</th>
                        <th scope="col">Payée le</th>
                        <th scope="col">État</th>
                        <th v-if="encaissable" scope="col" class="pas-a-imprimer"><span class="sr-only">Action</span></th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="echeance in lignes" :key="echeance.idEcheance">
                        <td>{{ echeance.numeroEcheance }}</td>
                        <td class="whitespace-nowrap">{{ date(echeance.dateEcheance) }}</td>
                        <td class="nombre">{{ montant(echeance.montantDu) }}</td>
                        <td class="nombre">{{ echeance.montantPaye ? montant(echeance.montantPaye) : '' }}</td>
                        <td class="whitespace-nowrap">{{ echeance.datePaiement ? date(echeance.datePaiement) : '' }}</td>
                        <td><Statut v-bind="statutEcheance(etatEcheance(echeance))" /></td>
                        <td v-if="encaissable" class="pas-a-imprimer">
                            <Button v-if="echeance.idEcheance === encaissable" label="Encaisser" icon="pi pi-wallet" size="small" @click="emit('encaisser', echeance)" />
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</template>

<style scoped>
.table-echeancier {
    width: 100%;
    min-width: 40rem;
    border-collapse: collapse;
}

.table-echeancier th,
.table-echeancier td {
    padding: 0.6rem 0.75rem;
    border-bottom: 1px solid var(--surface-border);
    text-align: left;
    vertical-align: middle;
}

.table-echeancier th {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--sce-encre-secondaire);
}

.table-echeancier .nombre {
    text-align: right;
    white-space: nowrap;
}
</style>
