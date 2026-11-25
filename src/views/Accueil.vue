<script setup>
import { libelleRole, menuPour } from '@/navigation';
import { estClient, peut, session } from '@/service/session';
import { computed } from 'vue';

// Les raccourcis suivent le menu : seulement ce que l'utilisateur peut ouvrir
const raccourcis = computed(() =>
    menuPour(session.profil, peut)
        .flatMap((section) => section.pages)
        .filter((page) => page.nom !== 'accueil')
);

const salutation = computed(() => {
    const heure = new Date().getHours();
    return heure < 18 && heure >= 5 ? 'Bonjour' : 'Bonsoir';
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="card flex flex-col gap-1">
            <h1>{{ salutation }}, {{ session.profil?.nomAffiche }}</h1>
            <p class="text-muted-color">
                <template v-if="estClient">Bienvenue dans votre espace client.</template>
                <template v-else>Espace du personnel · {{ libelleRole(session.profil?.role) }}</template>
            </p>
        </div>

        <Message v-if="raccourcis.length === 0" severity="warn" icon="pi pi-exclamation-triangle"> Aucun droit n’est attribué à votre rôle. Adressez-vous à l’administrateur. </Message>

        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <router-link v-for="page in raccourcis" :key="page.nom" :to="page.chemin" class="raccourci">
                <span class="raccourci-icone" aria-hidden="true"><i :class="page.icone"></i></span>
                <span class="min-w-0">
                    <span class="font-semibold block">{{ page.titre }}</span>
                    <span class="text-muted-color text-sm block">{{ page.resume }}</span>
                    <Tag v-if="page.etape" severity="secondary" :value="`Étape ${page.etape}`" class="mt-2" />
                </span>
            </router-link>
        </div>
    </div>
</template>

<style scoped>
.raccourci {
    display: flex;
    gap: 1rem;
    align-items: flex-start;
    padding: 1.25rem;
    background: var(--surface-card);
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
    transition:
        border-color 0.2s,
        box-shadow 0.2s;
}

.raccourci:hover {
    border-color: var(--primary-color);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.raccourci:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
}

.raccourci-icone {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 0.75rem;
    background: var(--p-primary-50);
    color: var(--p-primary-600);
    font-size: 1.2rem;
}
</style>
