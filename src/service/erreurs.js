/**
 * Une erreur de l'API, sous une forme unique pour toutes les pages.
 *
 * Le serveur répond {"erreur": "...", "erreurs": [...], "champs": {"montant": "..."}} ; champs dit quel champ du
 * formulaire est en cause. statut vaut 0 quand le serveur n'a pas répondu. Le service d'apprentissage ajoute parfois
 * "problemes" (les raisons d'une activation refusée) : la liste est gardée pour être affichée sous le message.
 */
export class ErreurApi extends Error {
    constructor(statut, message, champs = {}, problemes = []) {
        super(message);
        this.name = 'ErreurApi';
        this.statut = statut;
        this.champs = champs;
        this.problemes = problemes;
    }
}

const MESSAGES = {
    0: 'Le serveur ne répond pas. Vérifiez qu’il est démarré, puis réessayez.',
    401: 'Votre session a expiré : reconnectez-vous.',
    403: 'Vous n’avez pas le droit de faire cette action.',
    404: 'Élément introuvable.',
    429: 'Trop de tentatives : patientez quelques minutes.',
    502: 'Le serveur ne répond pas. Vérifiez qu’il est démarré, puis réessayez.',
    503: 'Ce service est momentanément indisponible.',
    504: 'Le serveur ne répond pas. Vérifiez qu’il est démarré, puis réessayez.'
};

/** Transforme une erreur d'axios en ErreurApi. Le message du serveur est préféré, sauf pour un refus d'accès. */
export function versErreurApi(erreur) {
    if (erreur instanceof ErreurApi) {
        return erreur;
    }
    const reponse = erreur?.response;
    const statut = reponse?.status ?? 0;
    const corps = reponse?.data && typeof reponse.data === 'object' ? reponse.data : {};
    // Le proxy de Vite répond 500 sans corps quand le backend est arrêté
    if (!reponse || (statut === 500 && !corps.erreur)) {
        return new ErreurApi(0, MESSAGES[0]);
    }
    const message = statut === 403 ? MESSAGES[403] : corps.erreur || MESSAGES[statut] || 'Une erreur inattendue est survenue.';
    return new ErreurApi(statut, message, corps.champs ?? {}, Array.isArray(corps.problemes) ? corps.problemes : []);
}
