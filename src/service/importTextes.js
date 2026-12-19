import { TEXTE_MAX, verifierTexte } from './assistant';

/**
 * Import des textes de l'assistant depuis des fichiers (conception du 2026-12-19) : un fichier .md ou .txt, en UTF-8,
 * devient un texte. Le titre est sa première ligne « # … », sinon le nom du fichier sans son extension. Les contrôles
 * d'ici reprennent ceux du serveur (TexteAssistantService), qui reste le seul juge : ils évitent seulement d'envoyer
 * un fichier qui serait refusé.
 */

export const EXTENSIONS_TEXTE = ['md', 'txt'];
export const ACCEPTE_TEXTE = EXTENSIONS_TEXTE.map((e) => `.${e}`).join(',');

export const FORMAT_REFUSE = 'Format non pris en charge : .md ou .txt seulement.';
export const PAS_UTF8 = 'Accents illisibles : enregistrez le fichier en UTF-8.';
export const FICHIER_VIDE = 'Le fichier est vide.';
export const FICHIER_ILLISIBLE = 'Le fichier n’a pas pu être lu.';
export const TITRE_EN_DOUBLE = 'Titre en double dans les fichiers choisis.';
export const TITRE_PRIS = 'Un autre texte porte déjà ce titre.';

// Le message du serveur et de verifierTexte pour un texte trop long
const TROP_LONG = 'Le texte fait 100 000 caractères au plus.';
// Un caractère tient en 4 octets au plus en UTF-8 : au-delà, le texte est trop long sans qu'il faille lire le fichier
const OCTETS_MAX = TEXTE_MAX * 4;
// Un titre Markdown de premier niveau ; « ## » est un intertitre
const TITRE_MARKDOWN = /^#[ \t]+(.+)$/;

function extension(nom) {
    const point = nom.lastIndexOf('.');
    return point >= 0 ? nom.slice(point + 1).toLowerCase() : '';
}

function sansExtension(nom) {
    const point = nom.lastIndexOf('.');
    return point > 0 ? nom.slice(0, point) : nom;
}

/** Titre et texte d'un fichier : la première ligne « # … » donne le titre ; sinon, le nom du fichier sans extension. */
export function preparerTexte(nomFichier, contenu) {
    const lignes = (contenu ?? '')
        .replace(/^\uFEFF/, '')
        .replace(/\r\n?/g, '\n')
        .split('\n');
    while (lignes.length > 0 && lignes[0].trim() === '') {
        lignes.shift();
    }
    const titre = lignes.length > 0 ? lignes[0].match(TITRE_MARKDOWN) : null;
    if (titre) {
        return { titre: titre[1].trim(), texte: lignes.slice(1).join('\n').trim() };
    }
    return { titre: sansExtension(nomFichier), texte: lignes.join('\n').trim() };
}

// jsdom n'offre ni File.text() ni File.arrayBuffer() : FileReader marche partout
function lireOctets(fichier) {
    return new Promise((resolve, reject) => {
        const lecteur = new FileReader();
        lecteur.onload = () => resolve(new Uint8Array(lecteur.result));
        lecteur.onerror = () => reject(lecteur.error);
        lecteur.readAsArrayBuffer(fichier);
    });
}

/** Lit un fichier choisi : { nom, titre, texte, probleme }, probleme valant '' si le fichier est prêt à envoyer. */
export async function lireFichier(fichier) {
    const nom = fichier.name;
    const refus = (probleme) => ({ nom, titre: '', texte: '', probleme });
    if (!EXTENSIONS_TEXTE.includes(extension(nom))) {
        return refus(FORMAT_REFUSE);
    }
    if (fichier.size > OCTETS_MAX) {
        return refus(TROP_LONG);
    }
    let octets;
    try {
        octets = await lireOctets(fichier);
    } catch {
        return refus(FICHIER_ILLISIBLE);
    }
    let contenu;
    try {
        // Décodage strict : un fichier en Windows-1252 serait sinon enregistré avec des accents remplacés par « � »
        contenu = new TextDecoder('utf-8', { fatal: true }).decode(octets);
    } catch {
        return refus(PAS_UTF8);
    }
    if (contenu.trim() === '') {
        return refus(FICHIER_VIDE);
    }
    const { titre, texte } = preparerTexte(nom, contenu);
    const erreurs = verifierTexte({ titre, texte });
    return { nom, titre, texte, probleme: erreurs.titre ?? erreurs.texte ?? '' };
}

/**
 * Lit les fichiers dans l'ordre et signale, comme le serveur, sans tenir compte de la casse ni des espaces autour, un
 * titre déjà pris par un texte de la liste, puis un titre en double dans la sélection.
 */
export async function lireFichiers(fichiers, titresExistants = []) {
    const cle = (titre) => (titre ?? '').trim().toLowerCase();
    const pris = new Set(titresExistants.map(cle));
    const vus = new Set();
    const lus = [];
    for (const fichier of fichiers) {
        const lu = await lireFichier(fichier);
        if (!lu.probleme) {
            const titre = cle(lu.titre);
            if (pris.has(titre)) {
                lu.probleme = TITRE_PRIS;
            } else if (vus.has(titre)) {
                lu.probleme = TITRE_EN_DOUBLE;
            } else {
                vus.add(titre);
            }
        }
        lus.push(lu);
    }
    return lus;
}
