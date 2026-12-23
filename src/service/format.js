/** Mise en forme française : montants en FCFA (ou dans la devise du compte), dates jj/mm/aaaa. Une valeur absente s'affiche « — ». */
const ABSENT = '—';
const nombres = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const signes = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0, signDisplay: 'exceptZero' });
const dates = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const datesHeures = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const absente = (valeur) => valeur === null || valeur === undefined || valeur === '';

// Le franc CFA (XAF, la devise par défaut des comptes) s'écrit FCFA ; une autre devise, par son code (EUR, USD…)
export const unite = (devise) => {
    const code = (devise || 'XAF').toUpperCase();
    return code === 'XAF' ? 'FCFA' : code;
};

/** Un montant, dans la devise de son compte. */
export function montant(valeur, devise = 'XAF') {
    // L'espace insécable garde le nombre et son unité sur la même ligne
    return absente(valeur) ? ABSENT : `${nombres.format(Number(valeur))}\u00a0${unite(devise)}`;
}

export function nombre(valeur) {
    return absente(valeur) ? ABSENT : nombres.format(Number(valeur));
}

/** Un écart, avec son signe : « +2 », « -3 », et « 0 » sans signe. */
export function nombreSigne(valeur) {
    return absente(valeur) ? ABSENT : signes.format(Number(valeur));
}

export function lireDate(valeur) {
    // Une date seule (« 2026-11-24 ») est un jour local : new Date la lirait en heure universelle
    const jour = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur);
    return jour ? new Date(Number(jour[1]), Number(jour[2]) - 1, Number(jour[3])) : new Date(valeur);
}

export function date(valeur) {
    return absente(valeur) ? ABSENT : dates.format(lireDate(valeur));
}

export function dateHeure(valeur) {
    return absente(valeur) ? ABSENT : datesHeures.format(lireDate(valeur)).replace(' à ', ' ').replace(',', '');
}

const decimaux = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Un taux donné en fraction (0,125) : « 12,5 % », comme le classeur Excel (format 0.0%). */
export function pourcent(valeur) {
    return absente(valeur) ? ABSENT : `${decimaux.format(Number(valeur) * 100)}\u00a0%`;
}

/** Un taux déjà donné en % par le serveur (16.9) : « 16,90 % », avec deux décimales par défaut, comme ses messages. */
export function pourcentage(valeur, chiffres = 2) {
    if (absente(valeur)) {
        return ABSENT;
    }
    const format = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: chiffres, maximumFractionDigits: chiffres });
    return `${format.format(Number(valeur))}\u00a0%`;
}

const taux2 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

/** Le taux d'un produit de prêt, tel qu'il est saisi (12 ou 9,5) : « 12 % », « 9,5 % ». */
export function taux(valeur) {
    return absente(valeur) ? ABSENT : `${taux2.format(Number(valeur))}\u00a0%`;
}

/** Les bornes de montant d'un produit de prêt : « 100 000 FCFA à 2 000 000 FCFA », « dès … », « jusqu’à … ». */
export function fourchette(min, max) {
    if (min && max) {
        return `${montant(min)} à ${montant(max)}`;
    }
    return min ? `dès ${montant(min)}` : max ? `jusqu’à ${montant(max)}` : ABSENT;
}

/** Les bornes de durée d'un produit de prêt : « 6 à 36 mois », « 12 mois », « dès … », « jusqu’à … ». */
export function duree(min, max) {
    if (min && max) {
        return min === max ? `${min} mois` : `${min} à ${max} mois`;
    }
    return min ? `dès ${min} mois` : max ? `jusqu’à ${max} mois` : ABSENT;
}

export function decimal(valeur) {
    return absente(valeur) ? ABSENT : decimaux.format(Number(valeur));
}

/** Une valeur d'indicateur du serveur (GET /api/analyses/indicateurs), selon son format. */
export function valeurIndicateur(valeur, format) {
    const formats = { ENTIER: nombre, MONTANT: montant, POURCENT: pourcent, DECIMAL: decimal, DATE: date, DATE_HEURE: dateHeure };
    return (formats[format] ?? ((v) => (absente(v) ? ABSENT : String(v))))(valeur);
}
