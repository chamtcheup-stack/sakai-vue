import { describe, expect, it } from 'vitest';
import { aVerifier, chiffresDocuments, confiance, controleClient, DELAI_LECTURE, FICHIERS_PAR_LOT_MAX, filtrerDocuments, lireDate, normaliserNom, peuFiable, SEUIL_PEU_FIABLE, TAILLE_MAX_ENVOI, verifierFichiers } from './documents';

const doc = (idDocument, statutVerification, scoreConfiance) => ({ idDocument, statutVerification, scoreConfiance });
const JEU = [doc(1, 'VALIDE', 40), doc(3, 'EN_ATTENTE', 59.9), doc(4, 'EN_ATTENTE', null), doc(5, 'INCOMPLET', 88), doc(8, 'ECHEC_LECTURE', 0), doc(9, 'REJETE', 95)];
const numeros = (documents) => documents.map((d) => d.idDocument);

describe('documents peu fiables et à vérifier', () => {
    it('garde les valeurs du serveur', () => {
        expect(SEUIL_PEU_FIABLE).toBe(60);
        expect(FICHIERS_PAR_LOT_MAX).toBe(20);
        expect(TAILLE_MAX_ENVOI).toBe(10_000_000);
        expect(DELAI_LECTURE).toBe(300_000);
    });

    it('écrit la confiance sans décimale inutile', () => {
        expect([confiance(93), confiance(41.5), confiance(0), confiance(null), confiance(undefined)]).toEqual(['93', '41,5', '0', 'non mesurée', 'non mesurée']);
    });

    it('dit peu fiable une lecture sous 60, jamais un illisible ni un score absent', () => {
        expect(peuFiable(doc(1, 'EN_ATTENTE', 59.9))).toBe(true);
        expect(peuFiable(doc(1, 'EN_ATTENTE', 60))).toBe(false);
        expect(peuFiable(doc(1, 'ECHEC_LECTURE', 0))).toBe(false);
        expect(peuFiable(doc(1, 'EN_ATTENTE', null))).toBe(false);
        expect(peuFiable(doc(1, 'VALIDE', 12))).toBe(true);
    });

    it('met à vérifier les documents en attente, incomplets, illisibles ou sans statut', () => {
        expect(['EN_ATTENTE', 'INCOMPLET', 'ECHEC_LECTURE', null, undefined].map((s) => aVerifier(doc(1, s, 90)))).toEqual([true, true, true, true, true]);
        expect(aVerifier(doc(1, 'VALIDE', 90))).toBe(false);
        expect(aVerifier(doc(1, 'REJETE', 90))).toBe(false);
    });

    it('compte les documents par statut, et les peu fiables encore à vérifier', () => {
        expect(chiffresDocuments(JEU)).toEqual({ EN_ATTENTE: 2, INCOMPLET: 1, ECHEC_LECTURE: 1, PEU_FIABLES: 1, VALIDE: 1, REJETE: 1 });
        expect(chiffresDocuments([doc(2, null, 30)])).toEqual({ EN_ATTENTE: 1, INCOMPLET: 0, ECHEC_LECTURE: 0, PEU_FIABLES: 1, VALIDE: 0, REJETE: 0 });
        expect(chiffresDocuments([])).toEqual({ EN_ATTENTE: 0, INCOMPLET: 0, ECHEC_LECTURE: 0, PEU_FIABLES: 0, VALIDE: 0, REJETE: 0 });
    });

    it('filtre : à vérifier le plus ancien d’abord, sinon le plus récent d’abord', () => {
        expect(numeros(filtrerDocuments(JEU))).toEqual([3, 4, 5, 8]);
        expect(numeros(filtrerDocuments(JEU, { statut: 'TOUS' }))).toEqual([9, 8, 5, 4, 3, 1]);
        expect(numeros(filtrerDocuments(JEU, { statut: 'TOUS', peuFiables: true }))).toEqual([3, 1]);
        expect(numeros(filtrerDocuments(JEU, { statut: 'EN_ATTENTE' }))).toEqual([4, 3]);
        expect(numeros(filtrerDocuments(JEU, { peuFiables: true }))).toEqual([3]);
        expect(numeros(filtrerDocuments(JEU, { statut: null }))).toEqual([9, 8, 5, 4, 3, 1]);
        // La liste reçue n'est pas réordonnée sur place
        expect(numeros(JEU)).toEqual([1, 3, 4, 5, 8, 9]);
    });
});

describe('contrôle avec la fiche du client', () => {
    const CLIENT = { nom: 'Mballa', prenom: 'Hélène-Marie', dateNaissanceCreation: '1990-03-12' };
    const etats = (champs, client = CLIENT) => Object.fromEntries(controleClient(champs, client).map((l) => [l.champ, l.etat]));

    it('compare sans tenir compte des majuscules, des accents, des espaces ni des tirets', () => {
        expect(normaliserNom('  Hélène-Marie  ')).toBe('helene marie');
        expect(normaliserNom('N’GUESSAN  Ama')).toBe('nguessan ama');
        expect(etats({ nom: 'MBALLA', prenom: 'helene marie', date_naissance: '12/03/1990' })).toEqual({ nom: 'CONCORDE', prenom: 'CONCORDE', date_naissance: 'CONCORDE' });
        expect(etats({ nom: 'Ngo', prenom: 'Hélène' })).toEqual({ nom: 'DIFFERE', prenom: 'DIFFERE', date_naissance: 'NON_LU' });
        expect(etats({})).toEqual({ nom: 'NON_LU', prenom: 'NON_LU', date_naissance: 'NON_LU' });
    });

    it('lit la date au format jour, mois, année sur quatre chiffres', () => {
        expect(['12/03/1990', '12.03.1990', '12-03-1990', ' 2/3/1990 '].map(lireDate)).toEqual(['1990-03-12', '1990-03-12', '1990-03-12', '1990-03-02']);
        expect(['12/03/90', '31/02/1990', '1990-03-12', 'le 12 mars', '', null].map(lireDate)).toEqual([null, null, null, null, null, null]);
        expect(etats({ date_naissance: '12/03/90' }).date_naissance).toBe('A_VERIFIER');
        expect(etats({ date_naissance: '31/02/1990' }).date_naissance).toBe('A_VERIFIER');
        expect(etats({ date_naissance: '13/03/1990' }).date_naissance).toBe('DIFFERE');
    });

    it('rien sur la fiche : à vérifier à l’œil', () => {
        expect(etats({ nom: 'Mballa', date_naissance: '12/03/1990' }, { nom: 'Mballa', prenom: null, dateNaissanceCreation: null })).toEqual({ nom: 'CONCORDE', prenom: 'NON_LU', date_naissance: 'A_VERIFIER' });
    });

    it('donne pour chaque ligne la valeur lue et celle de la fiche', () => {
        expect(controleClient({ nom: 'MBALLA' }, CLIENT)).toEqual([
            { champ: 'nom', libelle: 'Nom', lu: 'MBALLA', fiche: 'Mballa', etat: 'CONCORDE' },
            { champ: 'prenom', libelle: 'Prénom', lu: null, fiche: 'Hélène-Marie', etat: 'NON_LU' },
            { champ: 'date_naissance', libelle: 'Date de naissance', lu: null, fiche: '12/03/1990', etat: 'NON_LU' }
        ]);
    });
});

describe('fichiers à envoyer', () => {
    const fichier = (nom, taille = 1000) => ({ name: nom, size: taille });

    it('accepte les images et les PDF, jusqu’à 20 fichiers et 10 Mo en tout', () => {
        expect(verifierFichiers([fichier('CNI.PDF'), fichier('photo.jpeg'), fichier('scan.tif'), fichier('a.png')])).toBe('');
        expect(verifierFichiers(Array.from({ length: 20 }, (_, i) => fichier(`p${i}.png`)))).toBe('');
        expect(verifierFichiers([fichier('a.png', 6_000_000), fichier('b.pdf', 4_000_000)])).toBe('');
    });

    it('refuse ce que le serveur refuserait, avant tout envoi', () => {
        expect(verifierFichiers([])).toBe('Choisissez au moins un fichier.');
        expect(verifierFichiers(Array.from({ length: 21 }, (_, i) => fichier(`p${i}.png`)))).toBe('Un envoi groupé contient au plus 20 fichiers.');
        expect(verifierFichiers([fichier('a.png', 6_000_000), fichier('b.pdf', 4_000_001)])).toBe('Les fichiers dépassent 10 Mo en tout : envoyez-les en plusieurs fois.');
        expect(verifierFichiers([fichier('a.png'), fichier('note.docx')])).toBe('Seuls les images (PNG, JPEG, TIFF) et les PDF sont acceptés : note.docx.');
        expect(verifierFichiers([fichier('sans-extension')])).toBe('Seuls les images (PNG, JPEG, TIFF) et les PDF sont acceptés : sans-extension.');
    });
});
