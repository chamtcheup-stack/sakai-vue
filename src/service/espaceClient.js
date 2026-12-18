import { cleType, expiree } from './documents';
import { ErreurApi } from './erreurs';
import { lireDate, montant } from './format';
import { http } from './http';
import { etatEcheance, resteEcheance } from './recouvrement';

/**
 * Les aides communes aux pages de l'espace client (conception du 2026-12-10). Le serveur ne rend au client que ses
 * propres comptes, opérations, demandes, prêts et documents : le site n'envoie jamais d'identifiant de client.
 */

/**
 * Ce que le client doit refaire (2026-12-18) : chaque document rejeté ou expiré qui n'a pas été remplacé par un document
 * plus récent du même type. La liste reçue n'est pas modifiée.
 */
export function documentsARefaire(documents, aujourdhui = new Date()) {
    const vus = new Set();
    const aRefaire = [];
    for (const document of [...documents].sort((a, b) => b.idDocument - a.idDocument)) {
        const type = cleType(document.typeDocument);
        if (vus.has(type)) {
            continue;
        }
        vus.add(type);
        if (document.statutVerification === 'REJETE' || expiree(document, aujourdhui)) {
            aRefaire.push(document);
        }
    }
    return aRefaire;
}

/**
 * Les pièces demandées pour les demandes de prêt en attente du client (2026-12-18) : pour chacune, ses pièces exigées pas
 * encore validées. Une erreur du serveur n'empêche pas la page de s'afficher : rien n'est rendu.
 */
export async function chargerPiecesDemandees() {
    try {
        const demandes = (await http.get('/demandes-pret', { params: { statut: 'EN_ATTENTE', taille: 50 } })).data ?? [];
        const resultats = await Promise.all(demandes.map(async (demande) => ({ demande, pieces: ((await http.get(`/demandes-pret/${demande.idDemande}/pieces`)).data ?? []).filter((piece) => piece.etat !== 'VALIDEE') })));
        return resultats.filter(({ pieces }) => pieces.length);
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        return [];
    }
}

/** Les types de pièces proposés au client qui dépose un document (un texte libre : ce ne sont que des suggestions). */
export const TYPES_PIECES_CLIENT = ['Pièce d’identité', 'Justificatif de domicile', 'Bulletin de salaire', 'Relevé bancaire', 'Avis d’imposition', 'Titre de propriété'];

/** Un identifiant lu dans l'adresse (?compte=12) : un entier positif, sinon null. */
export const entierPositif = (valeur) => {
    const n = Number(valeur);
    return Number.isInteger(n) && n > 0 ? n : null;
};

/** Un compte sans statut enregistré est actif (CompteService). */
export const estActif = (compte) => (compte?.statut || 'ACTIF').toUpperCase() === 'ACTIF';

const deviseDe = (compte) => (compte?.devise || 'XAF').toUpperCase();

/** Le total des comptes non fermés, s'il y en a au moins deux et qu'ils ont la même devise ; sinon null. */
export function totalDesComptes(comptes) {
    const ouverts = (comptes ?? []).filter((compte) => (compte?.statut || 'ACTIF').toUpperCase() !== 'FERME');
    if (ouverts.length < 2 || new Set(ouverts.map(deviseDe)).size > 1) {
        return null;
    }
    return { montant: ouverts.reduce((somme, compte) => somme + (Number(compte.solde) || 0), 0), devise: deviseDe(ouverts[0]) };
}

// Le signe reste collé au nombre (espace insécable)
const SIGNES = { CREDIT: '+\u00a0', DEBIT: '\u2212\u00a0' };

/** Le montant d'une opération, signé selon son sens : « + » pour un crédit, « − » pour un débit. */
export function montantSigne(operation, devise = 'XAF') {
    return `${SIGNES[operation?.sens] ?? ''}${montant(operation?.montant, devise)}`;
}

/** Un numéro de compte comme le serveur le lit (VirementClientService) : sans espaces, en majuscules. */
export const normaliserNumero = (numero) =>
    String(numero ?? '')
        .replace(/\s+/g, '')
        .toUpperCase();

/**
 * Les contrôles du site avant la confirmation d'un virement, toutes les erreurs à la fois, avec les messages du serveur ;
 * en plus, le montant ne dépasse pas le solde affiché. Rend { champ: message } ({} si tout va bien).
 */
export function controlerVirement({ compte, numero, montant: somme }) {
    const erreurs = {};
    if (!compte) {
        erreurs.idCompteSource = 'Le compte à débiter est obligatoire.';
    }
    const destinataire = normaliserNumero(numero);
    if (!destinataire) {
        erreurs.numeroCompteDestination = 'Le numéro du compte destinataire est obligatoire.';
    } else if (compte && destinataire === normaliserNumero(compte.numeroCompte)) {
        erreurs.numeroCompteDestination = 'Le compte destinataire doit être différent du compte débité.';
    }
    if (!(Number(somme) > 0)) {
        erreurs.montant = 'Le montant du virement doit être supérieur à 0.';
    } else if (compte && Number(somme) > Number(compte.solde)) {
        erreurs.montant = `Le montant dépasse le solde de ce compte (${montant(compte.solde, compte.devise)}).`;
    }
    return erreurs;
}

const arrondi = (valeur) => Math.round(valeur * 100) / 100;
// Une échéance sans date passe après les autres
const moment = (echeance) => (echeance.dateEcheance ? lireDate(echeance.dateEcheance).getTime() : Infinity);
// Une échéance payée sans montant enregistré compte pour son montant dû
const payeSur = (echeance) => Number(echeance.montantPaye ?? (echeance.statutPaiement === 'PAYEE' ? echeance.montantDu : 0) ?? 0);

/**
 * Le résumé d'un prêt pour son client, à partir de ses échéances : ce qu'il a déjà payé, ce qui reste dû, la prochaine
 * échéance (la plus ancienne non payée, avec son reste) et le nombre d'échéances en retard au jour donné. Les retards se
 * comptent sur les dates, comme dans l'échéancier : le statut enregistré n'est pas mis à jour chaque jour.
 */
export function resumePret(echeances, aujourdhui = new Date()) {
    const liste = echeances ?? [];
    const [prochaine] = liste.filter((e) => e.statutPaiement !== 'PAYEE').sort((a, b) => moment(a) - moment(b) || (a.numeroEcheance ?? 0) - (b.numeroEcheance ?? 0));
    return {
        paye: arrondi(liste.reduce((somme, e) => somme + payeSur(e), 0)),
        resteDu: arrondi(liste.reduce((somme, e) => somme + resteEcheance(e), 0)),
        prochaine: prochaine ? { dateEcheance: prochaine.dateEcheance, reste: resteEcheance(prochaine) } : null,
        enRetard: liste.filter((e) => etatEcheance(e, aujourdhui) === 'EN_RETARD').length
    };
}
