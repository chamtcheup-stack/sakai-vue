import { nombre, pourcent } from './format';

/**
 * Les règles de la page Modèles de fraude, sans rien d'affiché : bornes de l'entraînement, corps envoyé, raison d'un
 * « Activer » grisé, mesures en français, registre et tuiles. Le serveur (Java, qui relaie le service Python) reste
 * le seul juge : ces contrôles évitent seulement ses refus en anglais (« Requête invalide ») et les allers-retours.
 */

/** Le serveur Java abandonne un entraînement après 300 secondes : le navigateur attend un peu plus. */
export const DELAI_ENTRAINEMENT = 320_000;

/** Les périodes proposées pour la surveillance, en jours (30 au départ). */
export const PERIODES_SURVEILLANCE = [7, 30, 90];

const ABSENT = '—';
const absente = (valeur) => valeur === null || valeur === undefined || valeur === '';
const entierEntre = (valeur, min, max) => Number.isInteger(valeur) && valeur >= min && valeur <= max;
const decimales = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });

/** Un seuil ou une mesure entre 0 et 1, avec trois décimales au plus : « 0,995 ». */
export const troisDecimales = (valeur) => (absente(valeur) ? ABSENT : decimales.format(Number(valeur)));

/** Les erreurs de la fenêtre « Entraîner », par champ ({} si tout va bien). Un champ vide laisse le réglage du service. */
export function verifierEntrainement({ typeModele, joursHistorique = null, maturiteJours = null } = {}) {
    const erreurs = {};
    if (!typeModele) {
        erreurs.typeModele = 'Choisissez le type de modèle.';
    }
    if (!absente(joursHistorique) && !entierEntre(joursHistorique, 30, 3650)) {
        erreurs.joursHistorique = 'Entre 30 et 3650 jours, en nombre entier.';
    }
    if (typeModele === 'SUPERVISE' && !absente(maturiteJours) && !entierEntre(maturiteJours, 0, 365)) {
        erreurs.maturiteJours = 'Entre 0 et 365 jours, en nombre entier.';
    }
    return erreurs;
}

/** Le corps de POST /fraude/ml/entrainer : les champs remplis seulement, la maturité pour le seul supervisé. */
export function corpsEntrainement({ typeModele, joursHistorique = null, maturiteJours = null }) {
    const corps = { typeModele };
    if (!absente(joursHistorique)) {
        corps.joursHistorique = joursHistorique;
    }
    if (typeModele === 'SUPERVISE' && !absente(maturiteJours)) {
        corps.maturiteJours = maturiteJours;
    }
    return corps;
}

/** Le motif d'un retrait ou d'un rejet : 3 à 1000 caractères, espaces du bord retirés ('' s'il convient). */
export function verifierMotif(texte) {
    const motif = (texte ?? '').trim();
    if (motif.length < 3) {
        return 'Le motif est obligatoire : 3 caractères au moins.';
    }
    return motif.length > 1000 ? 'Le motif fait 1000 caractères au plus.' : '';
}

/**
 * Pourquoi « Activer » est grisé ('' s'il ne l'est pas) : le statut, puis ce qui bloque, puis les quatre yeux. Des
 * quatre yeux inconnus (santé du service illisible) comptent comme exigés : c'est le réglage par défaut du service.
 */
export function raisonSansActivation(modele, { quatreYeux, idUtilisateur } = {}) {
    if (!['CANDIDAT', 'RETIRE'].includes(modele?.statut)) {
        return 'Seul un candidat ou un modèle retiré peut être activé.';
    }
    if (modele.metriques?.bloquant?.length) {
        return 'Activation impossible : voyez ce qui la bloque dans la fiche.';
    }
    if (quatreYeux !== false && !absente(modele.entrainePar) && modele.entrainePar === idUtilisateur) {
        return 'Un autre administrateur doit l’activer : vous avez entraîné ce modèle.';
    }
    return '';
}

const jours = (valeur) => (absente(valeur) ? ABSENT : `${nombre(valeur)} jours`);

// Les mesures de chaque type, dans l'ordre d'affichage : [clé, libellé, mise en forme (valeur, toutes les mesures)]
const MESURES = {
    ANOMALIE: [
        ['nbOperations', 'Opérations apprises', nombre],
        ['tauxAlerteAttendu', 'Part signalée au niveau moyen', pourcent],
        ['tauxAlerteEleveAttendu', 'Part signalée au niveau élevé', pourcent],
        ['tauxAlerteControle', 'Part signalée sur la période de contrôle', pourcent],
        ['nbControle', 'Opérations de la période de contrôle', nombre],
        ['fraudesConnues', 'Fraudes confirmées retrouvées', (connues, m) => (absente(connues) ? ABSENT : Number(connues) === 0 ? 'aucune fraude confirmée connue' : `${nombre(m.fraudesConnuesDetectees ?? 0)} sur ${nombre(connues)}`)]
    ],
    SUPERVISE: [
        ['methodeValidation', 'Méthode de validation', (texte) => (absente(texte) ? ABSENT : String(texte))],
        ['nbValidation', 'Exemples de validation', nombre],
        ['nbFraudesValidation', 'Fraudes de validation', nombre],
        ['prAuc', 'Précision moyenne (PR-AUC)', (valeur, m) => (absente(valeur) ? ABSENT : absente(m.tauxPositifs) ? troisDecimales(valeur) : `${troisDecimales(valeur)} (hasard : ${troisDecimales(m.tauxPositifs)})`)],
        ['rocAuc', 'Aire sous la courbe ROC', troisDecimales],
        ['rappelSeuilMoyen', 'Fraudes retrouvées au seuil moyen', pourcent],
        ['precisionSeuilMoyen', 'Alertes justes au seuil moyen', pourcent],
        ['rappelSeuilEleve', 'Fraudes retrouvées au seuil élevé', pourcent],
        ['precisionSeuilEleve', 'Alertes justes au seuil élevé', pourcent],
        ['tauxAlerteNormales', 'Opérations normales signalées', pourcent],
        ['maturiteJours', 'Maturité', jours]
    ]
};

// Montrées ailleurs dans la fiche (cadres, seuils, tableau des quatre cas) ou dans une autre mesure
const DEJA_MONTREES = ['avertissements', 'bloquant', 'matriceConfusionSeuilMoyen', 'tauxPositifs', 'seuilMoyen', 'seuilEleve', 'fraudesConnuesDetectees'];

/** Les mesures d'un modèle, mises en forme : [{ cle, libelle, valeur }] ; une mesure inconnue vient en dernier, sous son nom. */
export function mesuresDuModele(modele) {
    const metriques = modele?.metriques ?? {};
    const connues = MESURES[modele?.typeModele] ?? [];
    const lignes = connues.filter(([cle]) => cle in metriques).map(([cle, libelle, ecrire]) => ({ cle, libelle, valeur: ecrire(metriques[cle], metriques) }));
    const prises = new Set([...connues.map(([cle]) => cle), ...DEJA_MONTREES]);
    for (const [cle, valeur] of Object.entries(metriques)) {
        if (!prises.has(cle)) {
            lignes.push({ cle, libelle: cle, valeur: absente(valeur) ? ABSENT : typeof valeur === 'object' ? JSON.stringify(valeur) : String(valeur) });
        }
    }
    return lignes;
}

/** Les quatre cas au seuil moyen d'un modèle supervisé, ou null sans matrice. */
export function casDeConfusion(modele) {
    const matrice = modele?.metriques?.matriceConfusionSeuilMoyen;
    if (!matrice) {
        return null;
    }
    return [
        ['Fraudes signalées', 'vraisPositifs'],
        ['Fausses alertes', 'fauxPositifs'],
        ['Fraudes manquées', 'fauxNegatifs'],
        ['Opérations normales laissées', 'vraisNegatifs']
    ].map(([libelle, cle]) => ({ libelle, valeur: nombre(matrice[cle]) }));
}

/** Le registre filtré par type et par statut, le plus récent d'abord ; la liste reçue n'est pas modifiée. */
export function filtrerModeles(modeles, { type = 'TOUS', statut = 'TOUS' } = {}) {
    return (modeles ?? []).filter((m) => (type === 'TOUS' || m.typeModele === type) && (statut === 'TOUS' || m.statut === statut)).sort((a, b) => b.idModele - a.idModele);
}

/** Le modèle actif d'un type dans le registre, ou null. */
export const actifDuType = (modeles, type) => (modeles ?? []).find((m) => m.typeModele === type && m.statut === 'ACTIF') ?? null;

/** Le nom du compte qui a agi, ou « compte n° 9 » quand la liste des comptes ne le donne pas. */
export function nomAuteur(id, utilisateurs) {
    if (absente(id)) {
        return ABSENT;
    }
    return (utilisateurs ?? []).find((u) => u.idUtilisateur === id)?.nomUtilisateur ?? `compte n° ${id}`;
}

/**
 * La tuile du service d'apprentissage : sa santé (GET /fraude/ml/sante), ou l'erreur qui l'a empêchée d'être lue.
 * « etat » est le libellé court qui accompagne l'icône de l'état.
 */
export function etatService(sante, erreur) {
    if (erreur) {
        return { valeur: 'Injoignable', niveau: 'critique', etat: 'Ne répond pas', detail: erreur.message };
    }
    if (!sante) {
        return null;
    }
    if (sante.base !== 'OK') {
        return { valeur: 'Base injoignable', niveau: 'serieux', etat: 'Répond sans sa base', detail: 'Le service répond, mais ne lit plus la base de données.' };
    }
    return { valeur: 'En service', niveau: 'bon', etat: 'Répond', detail: `${nombre(sante.connexionsTempsReel ?? 0)} connexion(s) en direct` };
}

/** La tuile de l'emploi du modèle par la banque (GET /fraude/ml/configuration). */
export function emploiModeles(configuration) {
    if (!configuration) {
        return null;
    }
    if (!configuration.active) {
        return { valeur: 'Règles seules', detail: 'Le modèle n’est pas employé : les règles décident seules.' };
    }
    return configuration.mode === 'DECISION'
        ? { valeur: 'Décision', detail: 'La note retenue est la plus haute des deux : le modèle peut déclencher une alerte à lui seul.' }
        : { valeur: 'Observation', detail: 'Le modèle note les opérations ; seules les règles décident.' };
}

/** Le niveau d'une dérive selon l'indice de stabilité : les seuils du service (0,10 et 0,25). */
export function niveauDerive(indice) {
    if (absente(indice)) {
        return 'neutre';
    }
    return indice < 0.1 ? 'bon' : indice < 0.25 ? 'attention' : 'critique';
}
