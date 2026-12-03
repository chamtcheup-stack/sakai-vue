import { lireDate } from '@/service/format';

/**
 * Les calculs du recouvrement, faits dans le navigateur à partir des échéances du serveur (EcheanceDTO) : une échéance
 * non payée datée d'avant aujourd'hui est en retard (règle du serveur, GET /api/echeances/en-retard), et le retard d'un
 * prêt se range dans les tranches du classeur Excel de l'administrateur (Calculs.TRANCHES, sans « À jour »).
 */
export const TRANCHES = ['1 à 30 jours', '31 à 60 jours', '61 à 90 jours', '91 à 180 jours', 'Plus de 180 jours'];
const BORNES = [30, 60, 90, 180];

const JOUR = 24 * 60 * 60 * 1000;
const minuit = (moment) => new Date(moment.getFullYear(), moment.getMonth(), moment.getDate());
const arrondi = (valeur) => Math.round(valeur * 100) / 100;

/** Les jours entiers entre la date de l'échéance et aujourd'hui (négatif avant l'échéance), en dates locales. */
export function joursDeRetard(dateEcheance, aujourdhui = new Date()) {
    if (!dateEcheance) {
        return 0;
    }
    // Math.round : un jour de changement d'heure dure 23 ou 25 heures
    return Math.round((minuit(aujourdhui) - minuit(lireDate(dateEcheance))) / JOUR);
}

/** La tranche d'un retard, null sans retard. */
export function trancheRetard(jours) {
    if (!(jours > 0)) {
        return null;
    }
    const rang = BORNES.findIndex((borne) => jours <= borne);
    return TRANCHES[rang === -1 ? TRANCHES.length - 1 : rang];
}

/** PAYEE, EN_RETARD ou A_VENIR : la date décide, pas le statut enregistré (le serveur ne le met pas à jour chaque jour). */
export function etatEcheance(echeance, aujourdhui = new Date()) {
    if (echeance.statutPaiement === 'PAYEE') {
        return 'PAYEE';
    }
    return joursDeRetard(echeance.dateEcheance, aujourdhui) > 0 ? 'EN_RETARD' : 'A_VENIR';
}

/** Ce qui reste à payer sur une échéance : le montant dû moins l'acompte déjà versé, jamais moins de zéro. */
export function resteEcheance(echeance) {
    if (echeance.statutPaiement === 'PAYEE') {
        return 0;
    }
    return Math.max(0, arrondi(Number(echeance.montantDu ?? 0) - Number(echeance.montantPaye ?? 0)));
}

/**
 * Les dossiers d'impayés : un par prêt, avec ses échéances en retard (la plus ancienne d'abord), leur nombre, le reste
 * dû, la date de la plus ancienne, son retard en jours et sa tranche. Le plus long retard vient en premier.
 */
export function regrouperParPret(echeances, aujourdhui = new Date()) {
    const dossiers = new Map();
    for (const echeance of echeances) {
        if (etatEcheance(echeance, aujourdhui) !== 'EN_RETARD') {
            continue;
        }
        if (!dossiers.has(echeance.idPret)) {
            dossiers.set(echeance.idPret, {
                idPret: echeance.idPret,
                numeroPret: echeance.numeroPret,
                idClient: echeance.idClient,
                nomClient: echeance.nomClient,
                echeances: []
            });
        }
        dossiers.get(echeance.idPret).echeances.push(echeance);
    }
    return [...dossiers.values()]
        .map((dossier) => {
            const triees = [...dossier.echeances].sort((a, b) => joursDeRetard(b.dateEcheance, aujourdhui) - joursDeRetard(a.dateEcheance, aujourdhui) || (a.numeroEcheance ?? 0) - (b.numeroEcheance ?? 0));
            const plusAncienne = triees[0].dateEcheance;
            const jours = joursDeRetard(plusAncienne, aujourdhui);
            return {
                ...dossier,
                echeances: triees,
                nombre: triees.length,
                montant: arrondi(triees.reduce((somme, e) => somme + resteEcheance(e), 0)),
                plusAncienne,
                jours,
                tranche: trancheRetard(jours)
            };
        })
        .sort((a, b) => b.jours - a.jours || (a.numeroPret ?? '').localeCompare(b.numeroPret ?? ''));
}

/** Le bilan des dossiers : reste dû, nombre de prêts et de clients distincts, et les cinq tranches (même vides). */
export function bilan(dossiers) {
    const parTranche = TRANCHES.map((tranche) => {
        const dedans = dossiers.filter((d) => d.tranche === tranche);
        return { tranche, prets: dedans.length, montant: arrondi(dedans.reduce((somme, d) => somme + d.montant, 0)) };
    });
    return {
        montant: arrondi(dossiers.reduce((somme, d) => somme + d.montant, 0)),
        prets: dossiers.length,
        clients: new Set(dossiers.map((d) => d.idClient)).size,
        parTranche
    };
}
