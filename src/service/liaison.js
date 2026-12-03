import { dateHeure, nombre } from './format';
import { etatLiaison } from './libelles';

/**
 * La liaison avec le service d'apprentissage (GET /api/fraude/connexion-ml, ou le direct), résumée pour une tuile :
 * { valeur, niveau, etat, detail }, ou null tant qu'elle n'est pas lue. Partagée par la Supervision et la console de
 * fraude, pour qu'elles disent la même chose.
 */
export function resumeLiaison(liaison) {
    if (!liaison) {
        return null;
    }
    const morceaux = [];
    if (liaison.etat === 'COUPEE' && liaison.prochainEssai) {
        morceaux.push(`nouvel essai à ${dateHeure(liaison.prochainEssai).slice(-5)}`);
    }
    if (liaison.operationsEnAttente > 0) {
        morceaux.push(`${nombre(liaison.operationsEnAttente)} opération(s) à reprendre`);
    }
    if (liaison.secoursHttp) {
        morceaux.push('secours par HTTP');
    }
    if (liaison.motif && liaison.etat !== 'CONNECTEE') {
        morceaux.push(liaison.motif);
    }
    const etat = etatLiaison(liaison.etat);
    return { valeur: etat.libelle, niveau: etat.niveau, etat: liaison.depuis ? `Depuis le ${dateHeure(liaison.depuis)}` : '', detail: morceaux.join(' · ') };
}
