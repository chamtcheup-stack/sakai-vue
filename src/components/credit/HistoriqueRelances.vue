<script setup>
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, dateHeure, montant } from '@/service/format';
import { http } from '@/service/http';
import { canalRelance, etatPromesse, resultatRelance } from '@/service/libelles';
import { ref, watch } from 'vue';

/**
 * Les relances d'un prêt (GET /api/prets/{id}/relances), dans l'ordre du serveur : la plus récente d'abord. Pour chacune :
 * la date, le canal, le résultat, l'agent, l'échéance visée et, pour une promesse, le jour et le montant promis avec
 * l'état de la promesse calculé par le serveur (tenue, non tenue, à venir). Lecture seule : les relances se notent depuis
 * la page Recouvrement. « charger » relit la liste (après un encaissement, une promesse peut devenir tenue).
 */
const props = defineProps({ idPret: { type: Number, required: true } });

const relances = ref([]);
const chargement = ref(true);
const erreur = ref('');
let numero = 0;

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    try {
        const { data } = await http.get(`/prets/${props.idPret}/relances`);
        if (lecture === numero) {
            relances.value = data ?? [];
            erreur.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            erreur.value = e.message;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
}

watch(
    () => props.idPret,
    () => {
        relances.value = [];
        charger();
    },
    { immediate: true }
);

defineExpose({ charger });
</script>

<template>
    <section id="historique-relances" class="card flex flex-col gap-4 pas-a-imprimer" aria-labelledby="titre-historique-relances">
        <h3 id="titre-historique-relances" class="titre-section">Relances</h3>
        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>
        <Skeleton v-else-if="chargement && relances.length === 0" height="4rem" />
        <p v-else-if="relances.length === 0" class="text-muted-color m-0">Aucune relance pour ce prêt.</p>
        <ol v-else class="flex flex-col m-0 p-0 list-none">
            <li v-for="r in relances" :key="r.idRelance" class="ligne-relance">
                <span class="flex flex-wrap items-center justify-between gap-2">
                    <span class="font-medium">{{ dateHeure(r.dateRelance) }} · {{ canalRelance(r.canal) }}</span>
                    <Statut v-if="r.etatPromesse" v-bind="etatPromesse(r.etatPromesse)" />
                </span>
                <span>
                    {{ resultatRelance(r.resultat) }}<template v-if="r.montantPromis != null"> de {{ montant(r.montantPromis) }}</template
                    ><template v-if="r.datePromesse"> pour le {{ date(r.datePromesse) }}</template>
                </span>
                <small class="text-muted-color"
                    >Par {{ r.nomAgent || '—' }}<template v-if="r.numeroEcheance"> · échéance n° {{ r.numeroEcheance }}</template></small
                >
                <p v-if="r.commentaire" class="m-0 break-words">« {{ r.commentaire }} »</p>
            </li>
        </ol>
    </section>
</template>

<style scoped>
.ligne-relance {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--surface-border);
}

.ligne-relance:first-child {
    padding-top: 0;
}

.ligne-relance:last-child {
    border-bottom: none;
    padding-bottom: 0;
}
</style>
