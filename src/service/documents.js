import { date, montant } from './format';

/**
 * Les règles de la page Documents, sans rien demander au serveur : ce qui est « peu fiable » ou « à vérifier », les
 * chiffres par statut, les filtres, la comparaison des champs lus avec la fiche du client et le contrôle des fichiers
 * avant un envoi. Les valeurs viennent du serveur (DocumentService, DashboardController, application.properties).
 */

/** Une lecture sous cette confiance est « peu fiable » (le seuil que le serveur propose pour le signalement). */
export const SEUIL_PEU_FIABLE = 60;
/** Le salaire net lu sur un bulletin concorde avec le revenu mensuel de la fiche à ce pourcentage près (2026-12-18). */
export const TOLERANCE_REVENU = 10;
/** Nombre de fichiers d'un envoi groupé (DocumentService.FICHIERS_PAR_LOT_MAX). */
export const FICHIERS_PAR_LOT_MAX = 20;
/** Taille d'un envoi, en octets : la limite du serveur (10 Mo) compte aussi l'enveloppe de la requête. */
export const TAILLE_MAX_ENVOI = 10_000_000;
/** Délai d'attente d'un dépôt ou d'un essai de lecture : la lecture d'un lot ou d'un PDF scanné peut être longue. */
export const DELAI_LECTURE = 300_000;
export const EXTENSIONS_ACCEPTEES = ['png', 'jpg', 'jpeg', 'tif', 'tiff', 'pdf'];

const STATUTS_A_VERIFIER = ['EN_ATTENTE', 'INCOMPLET', 'ECHEC_LECTURE'];
const scores = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** La confiance d'une lecture, sur 100 : « 93 », « 41,5 », ou « non mesurée » quand le moteur ne la donne pas. */
export const confiance = (score) => (score === null || score === undefined ? 'non mesurée' : scores.format(score));
// Un document sans statut enregistré est en attente
const statutDe = (document) => document.statutVerification || 'EN_ATTENTE';

/** Lu avec une confiance sous 60. Un illisible (déjà compté à part) et un score absent ne le sont jamais. */
export function peuFiable(document) {
    const score = document.scoreConfiance;
    return score !== null && score !== undefined && score < SEUIL_PEU_FIABLE && statutDe(document) !== 'ECHEC_LECTURE';
}

/** Encore à vérifier : ni validé ni rejeté. */
export const aVerifier = (document) => STATUTS_A_VERIFIER.includes(statutDe(document));

/** Enregistré, et lu en arrière-plan (2026-12-18) : ni champs ni score pour l'instant, pas encore de décision. */
export const enLecture = (document) => statutDe(document) === 'EN_LECTURE';

/**
 * Les messages de ChampsLus : ceux que la réponse d'un dépôt donne déjà, sinon les champs demandés que la lecture n'a
 * pas trouvés (« champ manquant: montant ») et, pour un document illisible, « lecture impossible ».
 */
export function erreursDe(document) {
    if (Array.isArray(document?.erreurs)) {
        return document.erreurs;
    }
    const erreurs = (document?.champsManquants ?? []).map((champ) => `champ manquant: ${champ}`);
    return statutDe(document ?? {}) === 'ECHEC_LECTURE' ? [...erreurs, 'lecture impossible'] : erreurs;
}

/**
 * Attend la fin des lectures : toutes les `intervalle` ms, relit chaque document encore « Lecture en cours » (par
 * `lire(id)`), jusqu'à ce qu'aucun ne le soit, que `delai` soit écoulé ou que `arreter()` le demande. Une relecture qui
 * échoue est retentée au tour suivant. Rend les documents relus, par numéro.
 */
export async function attendreLectures(ids, lire, { intervalle = 2000, delai = DELAI_LECTURE, arreter = () => false } = {}) {
    const lus = new Map();
    let restants = [...ids];
    let ecoule = 0;
    while (restants.length && ecoule < delai && !arreter()) {
        await new Promise((fin) => setTimeout(fin, intervalle));
        ecoule += intervalle;
        const encore = [];
        for (const id of restants) {
            try {
                const document = await lire(id);
                lus.set(id, document);
                if (enLecture(document)) {
                    encore.push(id);
                }
            } catch {
                encore.push(id);
            }
        }
        restants = encore;
    }
    return lus;
}

/** Le nombre de documents de chaque statut, et celui des peu fiables encore en attente ou incomplets. */
export function chiffresDocuments(documents) {
    const chiffres = { EN_LECTURE: 0, EN_ATTENTE: 0, INCOMPLET: 0, ECHEC_LECTURE: 0, PEU_FIABLES: 0, VALIDE: 0, REJETE: 0 };
    for (const document of documents) {
        const statut = statutDe(document);
        if (statut in chiffres) {
            chiffres[statut] += 1;
        }
        if (peuFiable(document) && (statut === 'EN_ATTENTE' || statut === 'INCOMPLET')) {
            chiffres.PEU_FIABLES += 1;
        }
    }
    return chiffres;
}

/**
 * Les documents d'un filtre. « A_VERIFIER » (par défaut) : le plus ancien d'abord, comme une file ; « TOUS » ou un
 * statut : le plus récent d'abord. La liste reçue n'est pas modifiée.
 */
export function filtrerDocuments(documents, { statut = 'A_VERIFIER', peuFiables = false } = {}) {
    const garde = documents.filter((document) => {
        if (peuFiables && !peuFiable(document)) {
            return false;
        }
        if (statut === 'A_VERIFIER') {
            return aVerifier(document);
        }
        return !statut || statut === 'TOUS' || statutDe(document) === statut;
    });
    const sens = statut === 'A_VERIFIER' ? 1 : -1;
    return garde.sort((a, b) => sens * (a.idDocument - b.idDocument));
}

/** Pour comparer deux noms : minuscules, sans accents, tirets et apostrophes en espaces simples. */
export function normaliserNom(texte) {
    return (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']/g, '').replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Une date lue « jj/mm/aaaa » (séparateur « / », « . » ou « - ») : « aaaa-mm-jj », ou null si elle n'existe pas. */
export function lireDate(texte) {
    const morceaux = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*$/.exec(texte ?? '');
    if (!morceaux) {
        return null;
    }
    const [jour, mois, annee] = morceaux.slice(1).map(Number);
    const lue = new Date(Date.UTC(annee, mois - 1, jour));
    if (lue.getUTCFullYear() !== annee || lue.getUTCMonth() !== mois - 1 || lue.getUTCDate() !== jour) {
        return null;
    }
    return `${annee}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
}

const vide = (valeur) => valeur === null || valeur === undefined || String(valeur).trim() === '';

function etatNom(lu, fiche) {
    if (vide(lu)) {
        return 'NON_LU';
    }
    if (vide(fiche)) {
        return 'A_VERIFIER';
    }
    return normaliserNom(lu) === normaliserNom(fiche) ? 'CONCORDE' : 'DIFFERE';
}

function etatDate(lu, fiche) {
    if (vide(lu)) {
        return 'NON_LU';
    }
    const date = lireDate(lu);
    if (!date || vide(fiche)) {
        return 'A_VERIFIER';
    }
    return date === fiche ? 'CONCORDE' : 'DIFFERE';
}

/** La forme comparable d'un type de pièce, comme TypesPieces.cle du serveur : minuscules, sans accents, apostrophe droite. */
export const cleType = (type) => (type ?? '').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").replaceAll('‘', "'").toLowerCase().replace(/\s+/g, ' ').trim();

/** Une pièce d'identité, dont la date d'expiration est obligatoire à la validation (TypesPieces.estPieceIdentite). */
export function estPieceIdentite(type) {
    const cle = cleType(type);
    return cle.includes('identite') || cle.includes('passeport');
}

/** Expirée : sa date d'expiration (AAAA-MM-JJ) est passée ; le jour même, elle vaut encore. */
export function expiree(document, aujourdhui = new Date()) {
    if (!document?.dateExpiration) {
        return false;
    }
    const [annee, mois, jour] = document.dateExpiration.split('-').map(Number);
    return new Date(annee, mois - 1, jour + 1) <= aujourdhui;
}

/** Un montant lu (« 250 000 FCFA », « 250.000 », « 1 250 000,50 ») en nombre ; null s'il ne se lit pas. */
export function lireMontant(texte) {
    const chiffres = String(texte ?? '').replace(/[^\d.,]/g, '');
    if (!/\d/.test(chiffres)) {
        return null;
    }
    const decimales = chiffres.match(/[.,](\d{1,2})$/);
    const entier = (decimales ? chiffres.slice(0, -decimales[0].length) : chiffres).replace(/[.,]/g, '');
    const valeur = Number(entier + (decimales ? `.${decimales[1]}` : ''));
    return Number.isFinite(valeur) ? valeur : null;
}

// Le salaire net lu face au revenu mensuel de la fiche : il concorde à TOLERANCE_REVENU % près (2026-12-18)
function etatRevenu(lu, fiche) {
    if (vide(lu)) {
        return 'NON_LU';
    }
    const net = lireMontant(lu);
    const revenu = vide(fiche) ? null : Number(fiche);
    if (net === null || !revenu) {
        return 'A_VERIFIER';
    }
    return Math.abs(net - revenu) * 100 <= revenu * TOLERANCE_REVENU ? 'CONCORDE' : 'DIFFERE';
}

/**
 * Le nom, le prénom et la date de naissance lus, face à la fiche du client : CONCORDE, DIFFERE, NON_LU (rien de lu) ou
 * A_VERIFIER (date lue dans un autre format, ou rien sur la fiche). Pour un bulletin de salaire, aussi le salaire net
 * lu face au revenu mensuel de la fiche (2026-12-18).
 */
export function controleClient(champsConnus, client, typeDocument = null) {
    const lus = champsConnus ?? {};
    const fiche = client ?? {};
    const valeur = (v) => (vide(v) ? null : v);
    return [
        { champ: 'nom', libelle: 'Nom', lu: valeur(lus.nom), fiche: valeur(fiche.nom), etat: etatNom(lus.nom, fiche.nom) },
        { champ: 'prenom', libelle: 'Prénom', lu: valeur(lus.prenom), fiche: valeur(fiche.prenom), etat: etatNom(lus.prenom, fiche.prenom) },
        {
            champ: 'date_naissance',
            libelle: 'Date de naissance',
            lu: valeur(lus.date_naissance),
            fiche: vide(fiche.dateNaissanceCreation) ? null : date(fiche.dateNaissanceCreation),
            etat: etatDate(lus.date_naissance, fiche.dateNaissanceCreation)
        }
    ].concat(
        cleType(typeDocument) === 'bulletin de salaire'
            ? [{ champ: 'salaire_net', libelle: 'Revenu mensuel', lu: valeur(lus.salaire_net), fiche: vide(fiche.revenuMensuel) ? null : montant(fiche.revenuMensuel), etat: etatRevenu(lus.salaire_net, fiche.revenuMensuel) }]
            : []
    );
}

/** Le message qui empêche l'envoi de ces fichiers, ou '' : nombre, taille totale et type, comme le serveur. */
export function verifierFichiers(fichiers) {
    if (!fichiers || fichiers.length === 0) {
        return 'Choisissez au moins un fichier.';
    }
    if (fichiers.length > FICHIERS_PAR_LOT_MAX) {
        return `Un envoi groupé contient au plus ${FICHIERS_PAR_LOT_MAX} fichiers.`;
    }
    const refuse = fichiers.find((f) => {
        const morceaux = f.name.split('.');
        return morceaux.length < 2 || !EXTENSIONS_ACCEPTEES.includes(morceaux.at(-1).toLowerCase());
    });
    if (refuse) {
        return `Seuls les images (PNG, JPEG, TIFF) et les PDF sont acceptés : ${refuse.name}.`;
    }
    if (fichiers.reduce((somme, f) => somme + f.size, 0) > TAILLE_MAX_ENVOI) {
        return 'Les fichiers dépassent 10 Mo en tout : envoyez-les en plusieurs fois.';
    }
    return '';
}
