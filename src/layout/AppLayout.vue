<script setup>
import { useLayout } from '@/layout/composables/layout';
import { pagesPour } from '@/navigation';
import { estClient, peut } from '@/service/session';
import { computed } from 'vue';
import AppFooter from './AppFooter.vue';
import AppSidebar from './AppSidebar.vue';
import AppTopbar from './AppTopbar.vue';

const { layoutConfig, layoutState, hideMobileMenu } = useLayout();

// Une seule page permise : pas de menu, la page prend toute la largeur. Un client compte les pages de son espace.
const avecMenu = computed(() => pagesPour(peut, estClient.value).length > 1);

const containerClass = computed(() => {
    return {
        'layout-overlay': layoutConfig.menuMode === 'overlay',
        'layout-static': layoutConfig.menuMode === 'static',
        'layout-overlay-active': avecMenu.value && layoutState.overlayMenuActive,
        'layout-mobile-active': avecMenu.value && layoutState.mobileMenuActive,
        'layout-static-inactive': !avecMenu.value || layoutState.staticMenuInactive
    };
});
</script>

<template>
    <div class="layout-wrapper" :class="containerClass">
        <AppTopbar :avec-menu="avecMenu" />
        <AppSidebar v-if="avecMenu" />
        <div class="layout-main-container">
            <div class="layout-main">
                <router-view />
            </div>
            <AppFooter />
        </div>
        <div class="layout-mask animate-fadein" @click="hideMobileMenu" />
    </div>
    <Toast />
</template>
