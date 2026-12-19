import { describe, expect, it } from 'vitest';
import { FICHIER_VIDE, FORMAT_REFUSE, lireFichier, lireFichiers, PAS_UTF8, preparerTexte, TITRE_EN_DOUBLE, TITRE_PRIS } from './importTextes';

const fichier = (nom, contenu) => new File([contenu], nom); // contenu : texte (UTF-8) ou Uint8Array

describe('preparerTexte', () => {
    it('prend le titre sur la première ligne « # … » et le reste comme texte', () => {
        expect(preparerTexte('01-produits.md', '# Les produits de prêt de la SCE\n\nCrédit immobilier : 8,5 %.\n')).toEqual({ titre: 'Les produits de prêt de la SCE', texte: 'Crédit immobilier : 8,5 %.' });
    });

    it('lit les fins de ligne Windows, ignore le BOM et les lignes vides du début', () => {
        expect(preparerTexte('a.md', '\uFEFF\r\n# Titre\r\nLigne 1\r\nLigne 2\r\n')).toEqual({ titre: 'Titre', texte: 'Ligne 1\nLigne 2' });
    });

    it('sans ligne « # … », prend le nom du fichier sans son extension', () => {
        expect(preparerTexte('notes.de.service.txt', 'Les agences ouvrent à 8 h.')).toEqual({ titre: 'notes.de.service', texte: 'Les agences ouvrent à 8 h.' });
    });

    it('un intertitre « ## » n’est pas le titre', () => {
        expect(preparerTexte('guide.md', '## Horaires\nDe 8 h à 15 h 30.')).toEqual({ titre: 'guide', texte: '## Horaires\nDe 8 h à 15 h 30.' });
    });
});

describe('lireFichier', () => {
    it('lit un fichier UTF-8 prêt à envoyer', async () => {
        expect(await lireFichier(fichier('10-agences.md', '# Les agences de la SCE\nDouala et Yaoundé.'))).toEqual({ nom: '10-agences.md', titre: 'Les agences de la SCE', texte: 'Douala et Yaoundé.', probleme: '' });
    });

    it('refuse un autre format sans le lire ; l’extension se lit sans tenir compte de la casse', async () => {
        expect((await lireFichier(fichier('rapport.pdf', '%PDF-1.7'))).probleme).toBe(FORMAT_REFUSE);
        expect((await lireFichier(fichier('NOTES.TXT', 'Texte.'))).probleme).toBe('');
    });

    it('refuse des accents illisibles (fichier qui n’est pas en UTF-8)', async () => {
        // « Déjà » enregistré en Windows-1252
        expect((await lireFichier(fichier('ancien.txt', new Uint8Array([0x44, 0xe9, 0x6a, 0xe0])))).probleme).toBe(PAS_UTF8);
    });

    it('refuse un fichier vide, ou sans texte sous son titre', async () => {
        expect((await lireFichier(fichier('vide.md', '  \n'))).probleme).toBe(FICHIER_VIDE);
        expect((await lireFichier(fichier('titre-seul.md', '# Titre seul\n'))).probleme).toBe('Le texte est obligatoire.');
    });

    it('refuse un texte de plus de 100 000 caractères, même très gros, et un titre de plus de 255', async () => {
        expect((await lireFichier(fichier('long.txt', 'x'.repeat(100_001)))).probleme).toBe('Le texte fait 100 000 caractères au plus.');
        expect((await lireFichier(fichier('enorme.txt', 'x'.repeat(400_001)))).probleme).toBe('Le texte fait 100 000 caractères au plus.');
        expect((await lireFichier(fichier('titre.md', `# ${'T'.repeat(256)}\nTexte.`))).probleme).toBe('Le titre fait 255 caractères au plus.');
    });
});

describe('lireFichiers', () => {
    it('garde l’ordre et signale les titres déjà pris ou en double, sans tenir compte de la casse ni des espaces', async () => {
        const lus = await lireFichiers([fichier('a.md', '# Procédure prêt\nA.'), fichier('b.md', '# Horaires\nB.'), fichier('c.md', '#  HORAIRES \nC.'), fichier('d.pdf', 'x')], ['procédure prêt']);
        expect(lus.map((f) => [f.nom, f.probleme])).toEqual([
            ['a.md', TITRE_PRIS],
            ['b.md', ''],
            ['c.md', TITRE_EN_DOUBLE],
            ['d.pdf', FORMAT_REFUSE]
        ]);
    });
});
