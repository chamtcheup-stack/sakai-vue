import AppLayout from '@/layout/AppLayout.vue';
import { pageDAccueil, PAGES } from '@/navigation';
import { estClient, estConnecte, peut } from '@/service/session';
import { createRouter, createWebHistory } from 'vue-router';

const VUES = {
    supervision: () => import('@/views/Supervision.vue'),
    modeles: () => import('@/views/ModelesFraude.vue'),
    sce: () => import('@/views/LaSce.vue'),
    clients: () => import('@/views/Clients.vue'),
    comptes: () => import('@/views/Comptes.vue'),
    guichet: () => import('@/views/Guichet.vue'),
    fraude: () => import('@/views/ConsoleFraude.vue'),
    documents: () => import('@/views/Documents.vue'),
    assistant: () => import('@/views/Assistant.vue'),
    demandes: () => import('@/views/DemandesPret.vue'),
    prets: () => import('@/views/Prets.vue'),
    recouvrement: () => import('@/views/Recouvrement.vue'),
    espace: () => import('@/views/MonEspace.vue'),
    mesComptes: () => import('@/views/MesComptes.vue'),
    virement: () => import('@/views/Virement.vue'),
    mesDocuments: () => import('@/views/MesDocuments.vue'),
    mesDemandes: () => import('@/views/MesDemandes.vue'),
    mesPrets: () => import('@/views/MesPrets.vue')
};

const pages = PAGES.map((page) => ({
    path: page.chemin,
    name: page.nom,
    component: VUES[page.nom],
    meta: { titre: page.titre, droits: page.droits, page, client: page.client === true }
}));

const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: '/connexion', name: 'connexion', component: () => import('@/views/Connexion.vue'), meta: { public: true, titre: 'Connexion' } },
        {
            path: '/',
            component: AppLayout,
            children: [
                // « / » n'affiche rien : la garde envoie chacun sur sa page d'accueil
                { path: '', name: 'accueil', component: { render: () => null }, meta: { droits: [] } },
                ...pages
            ]
        },
        // Adresse inconnue (ou ancienne page) : retour à l'accueil de l'utilisateur
        { path: '/:reste(.*)*', name: 'inconnue', redirect: '/' }
    ],
    scrollBehavior: () => ({ top: 0 })
});

/** Où aller à la place, si cette page n'est pas permise ; undefined si elle l'est. */
export function garde(destination) {
    if (destination.meta.public) {
        // Déjà connecté : la page de connexion n'a plus de sens
        return destination.name === 'connexion' && estConnecte.value ? { name: 'accueil' } : undefined;
    }
    if (!estConnecte.value) {
        return { name: 'connexion', query: destination.fullPath === '/' ? {} : { retour: destination.fullPath } };
    }
    if (destination.name === 'accueil') {
        return { name: pageDAccueil(peut, estClient.value).nom };
    }
    // Page de l'autre espace (adresse saisie à la main) : retour à la page d'accueil de l'utilisateur
    if (estClient.value !== (destination.meta.client === true)) {
        return { name: 'accueil' };
    }
    // Une page du client s'ouvre au client ; une page du personnel, selon ses permissions
    return estClient.value || peut(...(destination.meta.droits ?? [])) ? undefined : { name: 'accueil' };
}

router.beforeEach(garde);

router.afterEach((destination) => {
    document.title = destination.meta.titre ? `${destination.meta.titre} · SCE` : 'SCE';
});

export default router;
