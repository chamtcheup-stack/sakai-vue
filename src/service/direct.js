import { onBeforeUnmount, reactive, watch } from 'vue';
import { session } from './session';
import { ouvrirTempsReel } from './tempsReel';

/** L'adresse du direct sur le serveur (ConfigurationTempsReel.ADRESSE), relayée par Vite en développement. */
export const ADRESSE_DIRECT = '/api/temps-reel';

/**
 * Le direct pour une page : ouvert à son affichage, fermé quand on la quitte ou que la session s'arrête.
 * « sujets » : { '/topic/...': (message) => {} }, seulement ceux que l'utilisateur a le droit de suivre.
 * « surReprise » : appelée à chaque reconnexion après une coupure, pour recharger ce qui a pu être manqué.
 * Rend l'état, à afficher : etat = connexion | ouverte | coupee | arretee | inutile (aucun sujet permis).
 */
export function useDirect(sujets, { surReprise } = {}) {
    const etat = reactive({ etat: 'connexion', prochainEssai: null, raison: '' });
    if (Object.keys(sujets).length === 0) {
        etat.etat = 'inutile';
        return etat;
    }
    let ouvertures = 0;
    let direct = ouvrirTempsReel(ADRESSE_DIRECT, () => session.jeton, sujets, {
        surOuverture: () => {
            Object.assign(etat, { etat: 'ouverte', prochainEssai: null, raison: '' });
            if (ouvertures++ > 0) {
                surReprise?.();
            }
        },
        // Sans prochain essai : refus du serveur (jeton ou droit), le direct s'arrête
        surFermeture: (fin) => Object.assign(etat, { etat: fin.prochainEssai === null ? 'arretee' : 'coupee', prochainEssai: fin.prochainEssai, raison: fin.raison })
    });
    const arreter = () => {
        direct?.fermer();
        direct = null;
    };
    const finDeSession = watch(
        () => session.jeton,
        (jeton) => !jeton && arreter()
    );
    onBeforeUnmount(() => {
        finDeSession();
        arreter();
    });
    return etat;
}
