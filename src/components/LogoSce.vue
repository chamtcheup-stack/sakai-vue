<script setup>
// Logo officiel de la SCE, détouré du fichier remis par la société (fond transparent, rouge du logo #cd3424).
// « court » : la flamme et SCE, lisible en petit (barre du haut) ; « complet » : avec « Société Camerounaise
// d’Equipement » ; « complet-blanc » : le même en blanc, pour un fond rouge.
import { computed } from 'vue';
import complet from '@/images/logo-sce.png';
import completBlanc from '@/images/logo-sce-blanc.png';
import court from '@/images/logo-sce-court.png';

const IMAGES = { court, complet, 'complet-blanc': completBlanc };

const props = defineProps({
    variante: { type: String, default: 'court', validator: (valeur) => ['court', 'complet', 'complet-blanc'].includes(valeur) }
});

const source = computed(() => IMAGES[props.variante]);
</script>

<template>
    <img :src="source" alt="SCE — Société Camerounaise d’Equipement" class="logo-sce" />
</template>

<style scoped>
.logo-sce {
    height: 2.25rem;
    width: auto;
    display: block;
}
</style>
