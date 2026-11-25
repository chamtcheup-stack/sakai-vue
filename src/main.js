import { createApp } from 'vue';
import App from './App.vue';
import router from './router';
import { brancherSession } from './service/http';
import { quandDeconnecte, session, terminer } from './service/session';
import { FRANCAIS, SCE } from './theme';

import PrimeVue from 'primevue/config';
import ConfirmationService from 'primevue/confirmationservice';
import ToastService from 'primevue/toastservice';

import '@/assets/tailwind.css';
import '@/assets/styles.scss';
import '@/styles/sce.css';

brancherSession({ jeton: () => session.jeton, sessionExpiree: terminer });

// Fin de session, voulue ou non : retour à la connexion ; après une fin imposée, on reviendra sur la même page
quandDeconnecte((raison) => {
    const page = router.currentRoute.value;
    const retour = raison && page.name !== 'connexion' && page.fullPath !== '/' ? { retour: page.fullPath } : {};
    router.push({ name: 'connexion', query: retour });
});

const app = createApp(App);

app.use(router);
app.use(PrimeVue, {
    theme: { preset: SCE, options: { darkModeSelector: '.app-dark' } },
    locale: FRANCAIS
});
app.use(ToastService);
app.use(ConfirmationService);

app.mount('#app');
