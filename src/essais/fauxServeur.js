import { AxiosError } from 'axios';
import { http } from '@/service/http';

/**
 * Remplace le serveur pendant un test. « reponses » : { 'GET /moi': { statut, donnees, entetes } ou fonction }.
 * Une adresse absente répond 404. Rend la liste des appels reçus, avec leur corps, leurs paramètres, leur jeton et, s'il
 * n'est pas celui du client HTTP, leur délai d'attente.
 */
export function fauxServeur(reponses) {
    const appels = [];
    http.defaults.adapter = async (config) => {
        const cle = `${config.method.toUpperCase()} ${config.url}`;
        // Un envoi de fichiers (FormData) est gardé tel quel ; un délai d'attente autre que celui du client HTTP est noté
        const corps = config.data instanceof FormData ? config.data : config.data ? JSON.parse(config.data) : null;
        const appel = { cle, corps, jeton: config.headers.get('Authorization') ?? null, ...(config.params ? { params: config.params } : {}), ...(config.timeout !== http.defaults.timeout ? { delai: config.timeout } : {}) };
        appels.push(appel);
        const prevue = reponses[cle] ?? { statut: 404 };
        const { statut = 200, donnees = null, entetes = {} } = typeof prevue === 'function' ? await prevue(appel) : prevue;
        const reponse = { data: donnees, status: statut, statusText: '', headers: entetes, config, request: {} };
        if (statut >= 400) {
            throw new AxiosError(`statut ${statut}`, AxiosError.ERR_BAD_REQUEST, config, {}, reponse);
        }
        return reponse;
    };
    return appels;
}

/** Une réponse de connexion ou de renouvellement. */
export function jeton(nom, { minutes = 60, heuresDeSession = 12 } = {}) {
    const maintenant = Date.now();
    return { jeton: nom, expiration: new Date(maintenant + minutes * 60_000).toISOString(), finSession: new Date(maintenant + heuresDeSession * 3_600_000).toISOString() };
}

/** Un profil du personnel, tel que le rend GET /moi. */
export const profil = (role, actions = [], id = 1) => ({ type: 'PERSONNEL', id, email: 'essai@exemple.test', role, nomAffiche: 'Compte Essai', actionsDashboard: actions, personnel: {} });

/** Un profil de client, tel que le rend GET /moi : aucune permission, et sa fiche (ClientDTO) dans « client ». */
export const profilClient = (client = {}) => ({ type: 'CLIENT', id: 7, email: 'client@exemple.test', role: 'ROLE_CLIENT', nomAffiche: 'Client Essai', actionsDashboard: [], client });
