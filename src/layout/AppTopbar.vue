<script setup>
import LogoSce from '@/components/LogoSce.vue';
import { useLayout } from '@/layout/composables/layout';
import { libelleRole } from '@/navigation';
import { deconnecter, session } from '@/service/session';
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

const { toggleMenu } = useLayout();
const router = useRouter();
const menu = ref();

const nom = computed(() => session.profil?.nomAffiche ?? '');
const role = computed(() => libelleRole(session.profil?.role));
const initiales = computed(() =>
    nom.value
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((mot) => mot[0].toUpperCase())
        .join('')
);

const actions = [{ label: 'Mon profil', icon: 'pi pi-user', command: () => router.push({ name: 'mon-profil' }) }, { separator: true }, { label: 'Se déconnecter', icon: 'pi pi-sign-out', command: deconnecter }];
</script>

<template>
    <header class="layout-topbar">
        <div class="layout-topbar-logo-container">
            <button type="button" class="layout-menu-button layout-topbar-action" aria-label="Ouvrir ou fermer le menu" @click="toggleMenu">
                <i class="pi pi-bars"></i>
            </button>
            <router-link to="/" class="layout-topbar-logo" aria-label="Accueil">
                <LogoSce />
            </router-link>
        </div>

        <button type="button" class="utilisateur" aria-haspopup="true" aria-controls="menu-utilisateur" @click="menu.toggle($event)">
            <span class="utilisateur-texte">
                <span class="utilisateur-nom">{{ nom }}</span>
                <span class="utilisateur-role">{{ role }}</span>
            </span>
            <span class="utilisateur-initiales" aria-hidden="true">{{ initiales }}</span>
            <span class="sr-only">Ouvrir le menu de mon compte</span>
        </button>
        <Menu id="menu-utilisateur" ref="menu" :model="actions" popup />
    </header>
</template>
