<script setup>
/** Un refus du serveur dans une fenêtre : son message, puis le détail de ses problèmes quand il en donne. */
defineProps({
    message: { type: String, default: '' },
    problemes: { type: Array, default: () => [] }
});
</script>

<template>
    <Message v-if="message || problemes.length" severity="error" icon="pi pi-exclamation-circle">
        <span>{{ message }}</span>
        <ul v-if="problemes.length" class="problemes list-disc mt-2 mb-0 pl-5">
            <li v-for="probleme in problemes" :key="probleme">{{ probleme }}</li>
        </ul>
    </Message>
</template>
