import { ErreurApi } from './erreurs';
import { http } from './http';

/**
 * L'assistant (conception du 2026-12-09) : les questions du personnel, et les textes de l'entreprise que l'administrateur
 * lui donne. Les limites sont celles du serveur (RagPipelineService, TexteAssistantService), qui reste le seul juge :
 * les contrôles d'ici évitent seulement un aller-retour.
 */

/** Une question attend la recherche puis la rédaction par Claude (60 s au plus côté serveur, repli compris : deux fois). */
export const DELAI_QUESTION = 150_000;
/** Un texte enregistré attend l'analyse de chacun de ses passages par Amazon Bedrock. */
export const DELAI_ANALYSE = 300_000;
export const QUESTION_MAX = 1000;
export const TITRE_MAX = 255;
export const TEXTE_MAX = 100_000;

/** Sur la question et la liste des textes, un 404 veut dire que l'assistant est éteint (app.rag.actif). */
export const ASSISTANT_INACTIF = 'L’assistant n’est pas activé sur le serveur. Prévenez l’administrateur.';

function siEteint(erreur) {
    throw erreur instanceof ErreurApi && erreur.statut === 404 ? new ErreurApi(404, ASSISTANT_INACTIF) : erreur;
}

/** POST /rag/question : { reponse, sources: [{ titre, numero, score, extrait }] }, dans l'ordre de pertinence. */
export async function poserQuestion(question) {
    return (await http.post('/rag/question', { question }, { timeout: DELAI_QUESTION }).catch(siEteint)).data;
}

/** Les textes, sans leur contenu : [{ idTexte, titre, dateMiseAJour, nombrePassages }]. */
export async function listerTextes() {
    return (await http.get('/rag/textes').catch(siEteint)).data;
}

/** Un texte avec son contenu, pour le modifier. */
export async function lireTexte(id) {
    return (await http.get(`/rag/textes/${id}`)).data;
}

/** Ajoute le texte (id null) ou le remplace ; rend son résumé. */
export async function enregistrerTexte(id, { titre, texte }) {
    const corps = { titre, texte };
    const options = { timeout: DELAI_ANALYSE };
    return (await (id === null ? http.post('/rag/textes', corps, options) : http.put(`/rag/textes/${id}`, corps, options))).data;
}

export async function supprimerTexte(id) {
    await http.delete(`/rag/textes/${id}`);
}

/** Les questions restées sans réponse (2026-12-18), la plus récente d'abord : [{ idQuestion, question, dateQuestion, role }]. */
export async function questionsSansReponse() {
    return (await http.get('/rag/questions-sans-reponse').catch(siEteint)).data ?? [];
}

/** Retire une question traitée. */
export async function retirerQuestion(id) {
    await http.delete(`/rag/questions-sans-reponse/${id}`);
}

const longueur = (valeur) => (valeur ?? '').trim().length;

/** Le refus d'une question ('' si elle convient). Comme le serveur, les espaces du bord ne comptent pas. */
export function verifierQuestion(question) {
    if (longueur(question) === 0) {
        return 'La question est obligatoire.';
    }
    return longueur(question) > QUESTION_MAX ? 'La question fait 1 000 caractères au plus.' : '';
}

/** Les erreurs d'un texte, par champ ({} s'il convient). */
export function verifierTexte({ titre, texte }) {
    const erreurs = {};
    if (longueur(titre) === 0) {
        erreurs.titre = 'Le titre est obligatoire.';
    } else if (longueur(titre) > TITRE_MAX) {
        erreurs.titre = 'Le titre fait 255 caractères au plus.';
    }
    if (longueur(texte) === 0) {
        erreurs.texte = 'Le texte est obligatoire.';
    } else if (longueur(texte) > TEXTE_MAX) {
        erreurs.texte = 'Le texte fait 100 000 caractères au plus.';
    }
    return erreurs;
}
