<script setup>
// Logo texte SCE, rouge et blanc, en attendant le fichier officiel. « inverse » : pour un fond rouge.
defineProps({ inverse: { type: Boolean, default: false } });
</script>

<template>
    <svg viewBox="0 0 132 48" role="img" aria-label="SCE" class="logo-sce" :class="{ inverse }">
        <rect x="1" y="1" width="130" height="46" rx="10" class="fond" />
        <text x="66" y="34.5" text-anchor="middle" class="lettres">SCE</text>
    </svg>
</template>

<style scoped>
.logo-sce {
    height: 2.25rem;
    width: auto;
    display: block;
}

.fond {
    fill: #c8102e;
}

.lettres {
    fill: #ffffff;
    font-family: 'Segoe UI', system-ui, Arial, sans-serif;
    font-size: 30px;
    font-weight: 800;
    letter-spacing: 4px;
}

.inverse .fond {
    fill: #ffffff;
}

.inverse .lettres {
    fill: #c8102e;
}
</style>
