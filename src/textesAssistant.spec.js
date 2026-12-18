import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGES, SECTIONS } from '@/navigation';
import { SEUIL_PEU_FIABLE, TOLERANCE_REVENU } from '@/service/documents';
import { TYPES_PIECES_CLIENT } from '@/service/espaceClient';
import {
    CANAUX_RELANCE,
    RESULTATS_RELANCE,
    STATUTS_COMPTE_PROPOSES,
    STATUTS_DEMANDE_PROPOSES,
    STATUTS_PRET_PROPOSES,
    TYPES_COMPTE,
    TYPES_GARANTIE,
    etatControle,
    etatPiece,
    etatPromesse,
    niveauRisque,
    statutAlerte,
    statutDocument,
    statutEcheance
} from '@/service/libelles';
import { TRANCHES } from '@/service/recouvrement';

/**
 * Les textes de départ de l'assistant (src/main/resources/textes-assistant, côté serveur) reprennent mot pour mot les
 * libellés et les listes du site dans des phrases repères au format fixe (plan 2026-12-17-textes-assistant). Un libellé
 * qui change ici sans que le texte suive fait échouer ce test, qui nomme le texte et la phrase à corriger. Les faits
 * dont la source est dans le serveur sont vérifiés par TextesAssistantTest. Le test n'est sauté que si le site est
 * copié sans le serveur ; les fichiers sont lus sur le disque, depuis la racine du site, où Vitest est lancé.
 */
const SERVEUR = join(process.cwd(), '..', 'src', 'main', 'resources');
const DOSSIER = join(SERVEUR, 'textes-assistant');

/** Texte comparable : apostrophes droites, espaces insécables remplacés, suites de blancs réduites à un espace. */
const normaliser = (texte) =>
    texte
        .replaceAll('’', "'")
        .replace(/[\u00A0\u202F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
/** « a », « a et b », « a, b et c ». */
const liste = (elements) => (elements.length === 1 ? elements[0] : `${elements.slice(0, -1).join(', ')} et ${elements.at(-1)}`);
const libelles = (proposes) => proposes.map(({ libelle }) => libelle);
const textesPresents = () => (existsSync(DOSSIER) ? readdirSync(DOSSIER).filter((nom) => nom.endsWith('.md')) : []);

/** Le texte sans sa première ligne (le titre), normalisé. */
function corps(fichier) {
    const chemin = join(DOSSIER, fichier);
    expect(existsSync(chemin), `texte introuvable dans textes-assistant : ${fichier}`).toBe(true);
    const texte = readFileSync(chemin, 'utf-8').replace(/\r\n/g, '\n');
    return normaliser(texte.slice(texte.indexOf('\n') + 1));
}

const exiger = (fichier, phrase) => expect(corps(fichier), `${fichier} doit contenir : ${phrase}`).toContain(normaliser(phrase));

describe.skipIf(!existsSync(SERVEUR))('les textes de départ de l’assistant', () => {
    it('compte dix textes', () => {
        expect(textesPresents()).toHaveLength(10);
    });

    it('02 : les statuts d’une demande de prêt', () => {
        exiger('02-demande-de-pret.md', `Les statuts d'une demande de prêt sont : ${liste(libelles(STATUTS_DEMANDE_PROPOSES))}.`);
        exiger('02-demande-de-pret.md', `Les états d'une pièce exigée sont : ${liste(['VALIDEE', 'EN_VERIFICATION', 'EXPIREE', 'REJETEE', 'MANQUANTE'].map((code) => etatPiece(code).libelle))}.`);
    });

    it('03 : les statuts d’un prêt et d’une échéance', () => {
        const f = '03-pret-echeances-paiements.md';
        exiger(f, `Les statuts d'un prêt sont : ${liste(libelles(STATUTS_PRET_PROPOSES))}.`);
        exiger(f, `Les statuts d'une échéance sont : ${liste(['A_VENIR', 'EN_RETARD', 'PAYEE'].map((code) => statutEcheance(code).libelle))}.`);
    });

    it('02 et 03 : un prêt naît seulement d’une demande accordée, comme dans le site', () => {
        // Plus de prêt direct depuis le 2026-12-18 : ni le site ni les textes n'en parlent
        const prets = readFileSync(join(process.cwd(), 'src', 'views', 'Prets.vue'), 'utf-8');
        expect(prets, 'Prets.vue ne propose plus de prêt sans demande').not.toContain('sans demande');
        for (const fichier of textesPresents()) {
            expect(corps(fichier), `${fichier} ne doit plus parler de prêt sans demande`).not.toContain('sans demande');
        }
        exiger('02-demande-de-pret.md', "Un prêt de la SCE n'est accordé que sur une demande de prêt En attente.");
        exiger('03-pret-echeances-paiements.md', "Un prêt de la SCE naît seulement d'une demande de prêt accordée par les Engagements.");
    });

    it('04 : les types de garantie', () => {
        exiger('04-garanties.md', `Les types de garantie sont : ${liste(TYPES_GARANTIE)}.`);
    });

    it('05 : les tranches de retard, les relances et les promesses', () => {
        const f = '05-impayes-relances.md';
        exiger(f, `Les tranches de retard sont : ${liste(TRANCHES)}.`);
        exiger(f, `Les canaux de relance sont : ${liste(libelles(CANAUX_RELANCE))}.`);
        exiger(f, `Les résultats d'une relance sont : ${liste(libelles(RESULTATS_RELANCE))}.`);
        exiger(f, `Les états d'une promesse de paiement sont : ${liste(['A_VENIR', 'TENUE', 'NON_TENUE'].map((code) => etatPromesse(code).libelle))}.`);
    });

    it('06 : les pièces, les statuts et le contrôle des documents', () => {
        const f = '06-pieces-documents.md';
        exiger(f, `Les types de pièces sont : ${liste(TYPES_PIECES_CLIENT)}.`);
        exiger(f, `Les statuts d'un document sont : ${liste(['EN_LECTURE', 'EN_ATTENTE', 'INCOMPLET', 'ECHEC_LECTURE', 'VALIDE', 'REJETE'].map((code) => statutDocument(code).libelle))}.`);
        exiger(f, `Le revenu mensuel lu sur un bulletin de salaire concorde avec celui de la fiche du client quand l'écart est de ${TOLERANCE_REVENU} % au plus.`);
        exiger(f, `Les résultats du contrôle d'un champ lu sont : ${liste(['CONCORDE', 'DIFFERE', 'NON_LU', 'A_VERIFIER'].map((code) => etatControle(code).libelle))}.`);
        exiger(f, `Un document lu avec un score de confiance inférieur à ${SEUIL_PEU_FIABLE} est signalé comme peu fiable.`);
    });

    it('07 : les statuts et les types de compte', () => {
        const f = '07-comptes-operations.md';
        exiger(f, `Les statuts d'un compte sont : ${liste(libelles(STATUTS_COMPTE_PROPOSES))}.`);
        exiger(f, `Les types de compte sont : ${liste(TYPES_COMPTE)}.`);
    });

    it('08 : les niveaux et les statuts d’une alerte de fraude', () => {
        const f = '08-alertes-fraude.md';
        exiger(f, `Les niveaux d'une alerte de fraude sont : ${liste(['MOYEN', 'ELEVE'].map((code) => niveauRisque(code).libelle))}.`);
        exiger(f, `Les statuts d'une alerte de fraude sont : ${liste(['Nouvelle', 'En revue', 'Confirmée', 'Faux positif'].map((code) => statutAlerte(code).libelle))}.`);
    });

    it('ne nomme que des pages et des menus du site', () => {
        const textes = textesPresents().map(corps);
        const pages = textes.flatMap((texte) => [...texte.matchAll(/page « ([^»]+) »/g)].map(([, nom]) => nom));
        const menus = textes.flatMap((texte) => [...texte.matchAll(/menu « ([^»]+) »/g)].map(([, nom]) => nom));
        expect(pages.length, 'les textes nomment au moins une page').toBeGreaterThan(0);
        const titresPages = PAGES.map((page) => page.titre);
        const titresMenus = SECTIONS.map((section) => section.titre);
        expect(pages.filter((nom) => !titresPages.includes(nom))).toEqual([]);
        expect(menus.filter((nom) => !titresMenus.includes(nom))).toEqual([]);
    });
});
