<script setup>
import { computed } from 'vue';

/**
 * Un état, toujours avec une icône et un libellé : la couleur seule ne suffit jamais (daltonisme, impression).
 * Les quatre couleurs d'état sont réservées à cet usage ; le texte reste dans l'encre de la page.
 */
const props = defineProps({
    niveau: { type: String, default: 'neutre' }, // bon | attention | serieux | critique | info | neutre
    libelle: { type: String, required: true }
});

const ICONES = {
    bon: 'pi pi-check-circle',
    attention: 'pi pi-exclamation-triangle',
    serieux: 'pi pi-exclamation-circle',
    critique: 'pi pi-times-circle',
    info: 'pi pi-info-circle',
    neutre: 'pi pi-minus-circle'
};

const icone = computed(() => ICONES[props.niveau] ?? ICONES.neutre);
</script>

<template>
    <span class="statut" :class="`statut-${niveau}`">
        <i :class="icone" aria-hidden="true"></i>
        <span>{{ libelle }}</span>
    </span>
</template>

<style scoped>
.statut {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--sce-encre);
    white-space: nowrap;
}

.statut i {
    font-size: 1rem;
}

.statut-bon i {
    color: var(--sce-etat-bon);
}

.statut-attention i {
    color: var(--sce-etat-attention);
}

.statut-serieux i {
    color: var(--sce-etat-serieux);
}

.statut-critique i {
    color: var(--sce-etat-critique);
}

.statut-info i,
.statut-neutre i {
    color: var(--sce-encre-secondaire);
}
</style>
