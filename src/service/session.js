import { computed, reactive, readonly, ref } from 'vue';
import { http } from './http';
import { ErreurApi } from './erreurs';

/**
 * La session de l'utilisateur, gardée seulement en mémoire (choix validé) : rien n'est écrit dans le navigateur, et
 * recharger la page demande de se reconnecter.
 *
 * Le jeton dure 1 heure. Il est renouvelé 5 minutes avant sa fin si l'utilisateur a été actif depuis le renouvellement
 * précédent ; sinon la session s'arrête. Le serveur la limite de toute façon à 12 heures.
 */
export const ESPACE_PERSONNEL = 'dashboard';
export const ESPACE_CLIENT = 'client';

const MARGE_RENOUVELLEMENT_MS = 5 * 60 * 1000;
const DERNIERE_CHANCE_MS = 30 * 1000;

const etat = reactive({ jeton: null, expiration: null, finSession: null, profil: null });

let minuterie = null;
let actif = false;
let surDeconnexion = () => {};
// Change à chaque fin de session : une réponse demandée avant n'est jamais rangée dans la session suivante
let numeroSession = 0;

const noterActivite = () => {
    actif = true;
};

export const session = readonly(etat);
export const estConnecte = computed(() => etat.jeton !== null && etat.profil !== null);
export const estClient = computed(() => etat.profil?.type === 'CLIENT');

/** L'espace de la session précédente, proposé à la connexion suivante. */
export const dernierEspace = ref(ESPACE_CLIENT);

/** Pourquoi la session précédente s'est arrêtée, à afficher sur la page de connexion (en mémoire, jamais dans l'adresse). */
export const raisonDeFin = ref(null);

/** Les permissions de l'utilisateur, telles que le serveur les donne (GET /api/moi). */
export const droits = computed(() => new Set(etat.profil?.actionsDashboard ?? []));

/** A-t-il au moins une de ces permissions ? Sans permission demandée : oui. */
export function peut(...permissions) {
    return permissions.length === 0 || permissions.some((p) => droits.value.has(p));
}

/** Fonction appelée quand la session s'arrête, avec la raison à afficher (ou null pour une déconnexion voulue). */
export function quandDeconnecte(fonction) {
    surDeconnexion = fonction;
}

export async function connecter(espace, email, motDePasse) {
    const { data } = await http.post(`/auth/${espace}/connexion`, { email, motDePasseSaisi: motDePasse }, { sansSession: true });
    poserJeton(data);
    try {
        await rechargerProfil();
    } catch (erreur) {
        effacer();
        throw erreur;
    }
    raisonDeFin.value = null;
    dernierEspace.value = espace;
    ecouterActivite(true);
}

export async function rechargerProfil() {
    const numero = numeroSession;
    const { data } = await http.get('/moi');
    if (numero === numeroSession) {
        etat.profil = data;
    }
}

/** Déconnexion demandée par l'utilisateur. Le jeton n'est que dans cette page : l'oublier suffit. */
export function deconnecter() {
    terminer(null);
}

/** Fin de session imposée (jeton expiré, compte désactivé) : appelée aussi par http.js sur une réponse 401. */
export function terminer(raison) {
    const etaitConnecte = etat.jeton !== null;
    effacer();
    if (etaitConnecte) {
        raisonDeFin.value = raison;
        surDeconnexion(raison);
    }
}

function poserJeton({ jeton, expiration, finSession }) {
    etat.jeton = jeton;
    etat.expiration = new Date(expiration);
    etat.finSession = new Date(finSession);
    actif = false;
    programmerSuite();
}

function effacer() {
    numeroSession++;
    clearTimeout(minuterie);
    minuterie = null;
    etat.jeton = null;
    etat.expiration = null;
    etat.finSession = null;
    etat.profil = null;
    ecouterActivite(false);
}

// Ce qui arrivera au jeton : un renouvellement, ou la fin de la session
function programmerSuite() {
    if (etat.expiration >= etat.finSession) {
        // Le serveur ne prolonge pas un jeton au-delà de la fin de session (12 heures) : rien à renouveler
        planifier(0, () => terminer('Votre session a atteint sa durée maximale : reconnectez-vous.'));
        return;
    }
    planifier(MARGE_RENOUVELLEMENT_MS, () => {
        if (actif) {
            renouveler();
            return;
        }
        // Personne devant l'écran depuis le dernier renouvellement : une dernière chance juste avant la fin du jeton
        planifier(DERNIERE_CHANCE_MS, () => (actif ? renouveler() : terminer('Session fermée après une longue inactivité.')));
    });
}

// Lance une action un peu avant la fin du jeton
function planifier(avantLaFin, action) {
    clearTimeout(minuterie);
    minuterie = setTimeout(action, Math.max(etat.expiration.getTime() - Date.now() - avantLaFin, 0));
}

async function renouveler() {
    const numero = numeroSession;
    try {
        const { data } = await http.post('/auth/renouveler', null, { sansSession: true, headers: { Authorization: `Bearer ${etat.jeton}` } });
        if (numero === numeroSession) {
            poserJeton(data);
        }
    } catch (erreur) {
        if (numero === numeroSession) {
            terminer(erreur instanceof ErreurApi && erreur.statut === 401 ? erreur.message : 'Session terminée : reconnectez-vous.');
        }
    }
}

function ecouterActivite(oui) {
    const methode = oui ? 'addEventListener' : 'removeEventListener';
    for (const evenement of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
        window[methode](evenement, noterActivite, { passive: true });
    }
}
