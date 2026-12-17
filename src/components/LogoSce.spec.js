import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import LogoSce from './LogoSce.vue';

// Le logo officiel, détouré du fichier remis par la société : la forme courte (flamme et SCE) pour la barre du haut,
// la forme complète (avec la devise) pour la connexion, en blanc sur le bandeau rouge
describe('LogoSce', () => {
    const image = (props = {}) => mount(LogoSce, { props }).find('img');

    it('affiche par défaut la forme courte, avec le nom de la société en texte de remplacement', () => {
        const logo = image();
        expect(logo.attributes('src')).toMatch(/logo-sce-court\.png$/);
        expect(logo.attributes('alt')).toBe('SCE — Société Camerounaise d’Equipement');
    });

    it('affiche la forme complète quand on la demande', () => {
        expect(image({ variante: 'complet' }).attributes('src')).toMatch(/logo-sce\.png$/);
    });

    it('affiche la forme complète en blanc pour un fond rouge', () => {
        expect(image({ variante: 'complet-blanc' }).attributes('src')).toMatch(/logo-sce-blanc\.png$/);
    });
});
