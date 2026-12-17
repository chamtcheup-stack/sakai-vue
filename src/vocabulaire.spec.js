import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * La SCE n'est pas une banque (demande de l'utilisateur, 2026-12-17) : aucun fichier du site, commentaires compris, ne
 * la nomme ainsi. « bancaire » reste permis : un relevé bancaire ou un aval bancaire vient de la banque du client.
 * Les fichiers sont lus sur le disque (Vitest rendrait les feuilles de style vides), depuis la racine du site, où Vitest est lancé.
 */
const RACINE = process.cwd();
const SRC = join(RACINE, 'src');
const fichiers = [
    join(RACINE, 'index.html'),
    ...readdirSync(SRC, { recursive: true })
        .map((nom) => join(SRC, nom))
        .filter((chemin) => /\.(vue|js|css|scss)$/.test(chemin) && !/\.spec\.js$/.test(chemin) && !relative(SRC, chemin).startsWith('assets'))
];
const SOURCES = Object.fromEntries(fichiers.map((chemin) => [relative(RACINE, chemin).replaceAll('\\', '/'), readFileSync(chemin, 'utf-8')]));

describe('le vocabulaire du site', () => {
    it('ne parle jamais de « banque » : la SCE n’en est pas une', () => {
        expect(Object.keys(SOURCES).length).toBeGreaterThan(50);
        // Le test lit bien chaque sorte de fichier, sinon il passerait sans rien prouver
        for (const fichier of ['index.html', 'src/main.js', 'src/styles/sce.css', 'src/views/Assistant.vue']) {
            expect(SOURCES[fichier], fichier).toMatch(/SCE|sce/);
        }
        const fautes = Object.entries(SOURCES).flatMap(([fichier, texte]) =>
            texte
                .split('\n')
                .map((ligne, i) => ({ ligne: ligne.trim(), numero: i + 1 }))
                .filter(({ ligne }) => /banque/i.test(ligne))
                .map(({ ligne, numero }) => `${fichier}:${numero} ${ligne}`)
        );
        expect(fautes).toEqual([]);
    });
});
