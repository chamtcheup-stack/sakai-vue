<script setup>
import Statut from '@/components/Statut.vue';
import { confiance, peuFiable } from '@/service/documents';
import { libelleChamp } from '@/service/libelles';
import { computed } from 'vue';

/**
 * Ce que la lecture automatique a tiré d'un document : la confiance (sur 100), les champs reconnus (nom, prénom,
 * montant, dates, type), les autres « Libellé : valeur », les champs demandés et absents, et le texte brut (replié).
 * Sert à la fiche d'un document, au résultat d'un dépôt d'un seul fichier et à l'essai de lecture.
 */
const props = defineProps({
    scoreConfiance: { type: Number, default: null },
    statut: { type: String, default: null }, // statut du document, s'il est enregistré
    champsConnus: { type: Object, default: () => ({}) },
    champsInconnus: { type: Object, default: () => ({}) },
    erreurs: { type: Array, default: () => [] }, // « champ manquant: nom », ou la cause d'une lecture impossible
    texte: { type: String, default: null },
    sansChamps: { type: Array, default: () => [] } // champs que l'appelant montre déjà
});

const illisible = computed(() => props.statut === 'ECHEC_LECTURE');
const mesuree = computed(() => props.scoreConfiance !== null && props.scoreConfiance !== undefined);
const fiabilite = computed(() => {
    if (illisible.value) {
        return { niveau: 'critique', libelle: 'Lecture impossible' };
    }
    if (!mesuree.value) {
        return null;
    }
    return peuFiable({ scoreConfiance: props.scoreConfiance, statutVerification: props.statut }) ? { niveau: 'attention', libelle: 'Peu fiable' } : { niveau: 'bon', libelle: 'Lecture fiable' };
});

const reconnus = computed(() => Object.entries(props.champsConnus ?? {}).filter(([cle, valeur]) => !props.sansChamps.includes(cle) && valeur !== null && valeur !== ''));
const autres = computed(() => Object.entries(props.champsInconnus ?? {}));
const MANQUANT = /^champ manquant:\s*/;
const manquants = computed(() => props.erreurs.filter((e) => MANQUANT.test(e)).map((e) => libelleChamp(e.replace(MANQUANT, ''))));
const autresErreurs = computed(() => props.erreurs.filter((e) => !MANQUANT.test(e)));
</script>

<template>
    <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-2">
            <span class="font-medium">Confiance de la lecture :</span>
            <span class="whitespace-nowrap">{{ mesuree ? `${confiance(scoreConfiance)} / 100` : 'non mesurée' }}</span>
            <Statut v-if="fiabilite" v-bind="fiabilite" />
        </div>
        <Message v-if="illisible" severity="warn" icon="pi pi-exclamation-triangle">La lecture automatique a échoué : vérifiez la pièce à l’œil, dans le fichier.</Message>
        <Message v-if="manquants.length" severity="warn" icon="pi pi-exclamation-triangle">Champs demandés et absents : {{ manquants.join(', ') }}.</Message>
        <Message v-else-if="statut === 'INCOMPLET'" severity="warn" icon="pi pi-exclamation-triangle">Un champ demandé n’a pas été trouvé sur ce document.</Message>
        <Message v-for="e in autresErreurs" :key="e" severity="warn" icon="pi pi-exclamation-triangle">{{ e }}</Message>

        <div class="flex flex-col gap-2">
            <h4 class="titre-champs">Champs reconnus</h4>
            <p v-if="reconnus.length === 0" class="text-muted-color">Aucun champ reconnu.</p>
            <dl v-else class="fiche">
                <div v-for="[cle, valeur] in reconnus" :key="cle">
                    <dt>{{ libelleChamp(cle) }}</dt>
                    <dd class="break-words">{{ valeur }}</dd>
                </div>
            </dl>
        </div>

        <div v-if="autres.length" class="flex flex-col gap-2">
            <h4 class="titre-champs">Autres champs</h4>
            <dl class="fiche">
                <div v-for="[cle, valeur] in autres" :key="cle">
                    <dt class="break-words">{{ cle }}</dt>
                    <dd class="break-words">{{ valeur ?? '—' }}</dd>
                </div>
            </dl>
        </div>

        <details v-if="texte" class="texte-lu">
            <summary>Texte lu</summary>
            <pre>{{ texte }}</pre>
        </details>
    </div>
</template>

<style scoped>
.titre-champs {
    font-size: 0.95rem;
    font-weight: 600;
    margin: 0;
}

.fiche {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: 0.75rem 1.5rem;
    margin: 0;
}

.fiche dt {
    font-size: 0.875rem;
    color: var(--sce-encre-secondaire);
}

.fiche dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
}

.texte-lu summary {
    cursor: pointer;
    font-weight: 500;
}

.texte-lu pre {
    margin: 0.75rem 0 0;
    max-height: 20rem;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 0.875rem;
}
</style>
