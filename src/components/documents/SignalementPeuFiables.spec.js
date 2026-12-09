import { fauxServeur } from '@/essais/fauxServeur';
import { DOMWrapper, flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import Toast from 'primevue/toast';
import ToastService from 'primevue/toastservice';
import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'vue';
import SignalementPeuFiables from './SignalementPeuFiables.vue';

// Les messages (toasts) s'affichent hors du composant, dans le corps du document
const ecran = new DOMWrapper(document.body);
let page;
let signales;

function ouvrir(reponses, props = {}) {
    const appels = fauxServeur(reponses);
    signales = [];
    page = mount({ render: () => [h(Toast), h(SignalementPeuFiables, { ...props, onSignale: (r) => signales.push(r) })] }, { global: { plugins: [PrimeVue, ToastService] }, attachTo: document.body });
    return appels;
}

const RESULTAT = {
    seuil: 45,
    documentsAnalyses: 7,
    suspects: [
        { idDocument: 3, nomFichier: 'cni-floue.png', typeDocument: 'CNI', scoreConfiance: 41.5, statutVerification: 'EN_ATTENTE' },
        { idDocument: 8, nomFichier: 'illisible.pdf', typeDocument: null, scoreConfiance: 0, statutVerification: 'ECHEC_LECTURE' }
    ],
    nouvellesAlertes: 1
};

describe('signalement des documents peu fiables', () => {
    afterEach(() => {
        page?.unmount();
        document.body.innerHTML = '';
    });

    it('envoie le seuil et dit ce qui a été trouvé', async () => {
        const appels = ouvrir({ 'POST /dashboard/alertes/detecter-anomalies': { donnees: RESULTAT } }, { aide: 'Le serveur regarde tous les documents.' });
        expect(page.text()).toContain('Documents peu fiables');
        expect(page.text()).toContain('Le serveur regarde tous les documents.');
        expect(page.findComponent({ name: 'InputNumber' }).props('modelValue')).toBe(60);

        page.findComponent({ name: 'InputNumber' }).vm.$emit('update:modelValue', 45);
        await flushPromises();
        await page.find('form').trigger('submit');
        await flushPromises();

        expect(appels).toHaveLength(1);
        expect(appels[0]).toMatchObject({ cle: 'POST /dashboard/alertes/detecter-anomalies', params: { seuil: 45 } });
        expect(page.text()).toContain('7 document(s) analysé(s), 2 sous le seuil, 1 nouvelle(s) alerte(s).');
        expect(page.text()).toContain('cni-floue.png · confiance 41,5');
        expect(signales).toEqual([RESULTAT]);
    });

    it('un refus s’affiche sans rien casser', async () => {
        ouvrir({ 'POST /dashboard/alertes/detecter-anomalies': { statut: 403, donnees: { erreur: 'Accès refusé' } } });
        await page.find('form').trigger('submit');
        await flushPromises();

        expect(ecran.text()).toContain('Action impossible');
        expect(ecran.text()).toContain('Vous n’avez pas le droit de faire cette action.');
        expect(page.text()).not.toContain('analysé(s)');
        expect(signales).toEqual([]);
    });
});
