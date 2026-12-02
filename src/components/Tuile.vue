<script setup>
import Statut from '@/components/Statut.vue';

/** Un chiffre clé : son nom, sa valeur en grand, un détail, et son état s'il en a un. */
defineProps({
    libelle: { type: String, required: true },
    valeur: { type: String, required: true },
    detail: { type: String, default: '' },
    niveau: { type: String, default: '' },
    etat: { type: String, default: '' },
    definition: { type: String, default: '' }
});
</script>

<template>
    <article class="tuile">
        <h3 class="tuile-libelle">
            {{ libelle }}
            <i v-if="definition" v-tooltip.top="definition" class="pi pi-info-circle tuile-aide" tabindex="0" :aria-label="`Définition : ${definition}`"></i>
        </h3>
        <p class="tuile-valeur">{{ valeur }}</p>
        <Statut v-if="etat" :niveau="niveau" :libelle="etat" />
        <p v-if="detail" class="tuile-detail">{{ detail }}</p>
        <slot />
    </article>
</template>

<style scoped>
.tuile {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
    padding: 1rem 1.25rem;
    background: var(--surface-card);
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.tuile-libelle {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.3;
    color: var(--sce-encre-secondaire);
}

.tuile-aide {
    font-size: 0.8rem;
    cursor: help;
}

.tuile-aide:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
    border-radius: 50%;
}

.tuile-valeur {
    margin: 0;
    font-size: 1.6rem;
    font-weight: 600;
    line-height: 1.2;
    color: var(--sce-encre);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
}

.tuile-detail {
    margin: 0;
    font-size: 0.8125rem;
    line-height: 1.4;
    color: var(--sce-encre-secondaire);
}
</style>
