import AppLayout from '@/layout/AppLayout.vue';
import { PAGES } from '@/navigation';
import { estClient, estConnecte, peut } from '@/service/session';
import { createRouter, createWebHistory } from 'vue-router';

// Pages déjà écrites ; les autres affichent « en construction » avec leur étape
const VUES = {
    accueil: () => import('@/views/Accueil.vue'),
    utilisateurs: () => import('@/views/administration/Utilisateurs.vue')
};

const pages = PAGES.map((page) => ({
    path: page.chemin,
    name: page.nom,
    component: VUES[page.nom] ?? (() => import('@/views/EnConstruction.vue')),
    meta: { titre: page.titre, droits: page.droits ?? [], client: page.client === true, page }
}));

const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: '/connexion', name: 'connexion', component: () => import('@/views/Connexion.vue'), meta: { public: true, titre: 'Connexion' } },
        {
            path: '/',
            component: AppLayout,
            children: [
                ...pages,
                { path: '/mon-profil', name: 'mon-profil', component: () => import('@/views/MonProfil.vue'), meta: { titre: 'Mon profil', droits: [] } },
                { path: '/acces-refuse', name: 'acces-refuse', component: () => import('@/views/AccesRefuse.vue'), meta: { titre: 'Accès refusé', droits: [] } },
                { path: '/:reste(.*)*', name: 'page-inconnue', component: () => import('@/views/PageInconnue.vue'), meta: { titre: 'Page introuvable', droits: [] } }
            ]
        }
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
    // Une page du client n'est que pour lui ; une page du personnel demande une de ses permissions
    const autorise = destination.meta.client ? estClient.value : peut(...(destination.meta.droits ?? []));
    return autorise ? undefined : { name: 'acces-refuse' };
}

router.beforeEach(garde);

router.afterEach((destination) => {
    document.title = destination.meta.titre ? `${destination.meta.titre} · SCE` : 'SCE';
});

export default router;
