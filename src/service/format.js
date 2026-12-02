/** Mise en forme française : montants en FCFA, dates jj/mm/aaaa. Une valeur absente s'affiche « — ». */
const ABSENT = '—';
const nombres = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const dates = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const datesHeures = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const absente = (valeur) => valeur === null || valeur === undefined || valeur === '';

export function montant(valeur) {
    // L'espace insécable garde le nombre et « FCFA » sur la même ligne
    return absente(valeur) ? ABSENT : `${nombres.format(Number(valeur))}\u00a0FCFA`;
}

export function nombre(valeur) {
    return absente(valeur) ? ABSENT : nombres.format(Number(valeur));
}

function lireDate(valeur) {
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

export function decimal(valeur) {
    return absente(valeur) ? ABSENT : decimaux.format(Number(valeur));
}

/** Une valeur d'indicateur du serveur (GET /api/analyses/indicateurs), selon son format. */
export function valeurIndicateur(valeur, format) {
    const formats = { ENTIER: nombre, MONTANT: montant, POURCENT: pourcent, DECIMAL: decimal, DATE: date, DATE_HEURE: dateHeure };
    return (formats[format] ?? ((v) => (absente(v) ? ABSENT : String(v))))(valeur);
}
