import axios from 'axios';
import { versErreurApi } from './erreurs';

/**
 * Le seul client HTTP du site. Il ajoute le jeton de la session, et transforme toute erreur en ErreurApi.
 * Option « sansSession » : pour la connexion et le renouvellement, qui gèrent eux-mêmes leur jeton et leurs 401.
 */
export const http = axios.create({ baseURL: '/api', timeout: 30_000 });

let lireJeton = () => null;
let surSessionExpiree = () => {};

/** Branchement fait une seule fois, au démarrage (main.js) : évite que http et session se chargent l'un l'autre. */
export function brancherSession({ jeton, sessionExpiree }) {
    lireJeton = jeton;
    surSessionExpiree = sessionExpiree;
}

http.interceptors.request.use((requete) => {
    const jeton = requete.sansSession ? null : lireJeton();
    if (jeton) {
        requete.headers.set('Authorization', `Bearer ${jeton}`);
        requete.jetonUtilise = jeton;
    }
    return requete;
});

http.interceptors.response.use(
    (reponse) => reponse,
    (erreur) => {
        const erreurApi = versErreurApi(erreur);
        // Une réponse en retard, demandée par une session déjà remplacée, ne ferme pas la nouvelle
        const jetonUtilise = erreur.config?.jetonUtilise;
        if (erreurApi.statut === 401 && jetonUtilise && jetonUtilise === lireJeton()) {
            surSessionExpiree('Votre session a expiré : reconnectez-vous.');
        }
        return Promise.reject(erreurApi);
    }
);

/** Nombre total d'une liste paginée (en-tête X-Total-Count), ou la longueur de la liste. */
export function total(reponse) {
    const entete = Number(reponse.headers?.['x-total-count']);
    return Number.isFinite(entete) && reponse.headers?.['x-total-count'] !== undefined ? entete : (reponse.data?.length ?? 0);
}
