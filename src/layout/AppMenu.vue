<script setup>
import { menuPour } from '@/navigation';
import { estClient, peut } from '@/service/session';
import { computed } from 'vue';
import AppMenuItem from './AppMenuItem.vue';

// Le menu suit les permissions reçues du serveur : une page non permise n'y apparaît pas, une section vide non plus.
// Un client voit les pages de son espace.
const menu = computed(() =>
    menuPour(peut, estClient.value).map((section) => ({
        label: section.titre,
        items: section.pages.map((page) => ({ label: page.titre, icon: `pi-fw ${page.icone}`, to: page.chemin }))
    }))
);
</script>

<template>
    <nav aria-label="Menu principal">
        <ul class="layout-menu">
            <app-menu-item v-for="section in menu" :key="section.label" :item="section" />
        </ul>
    </nav>
</template>
