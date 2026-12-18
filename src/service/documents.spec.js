import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    attendreLectures,
    aVerifier,
    chiffresDocuments,
    confiance,
    controleClient,
    DELAI_LECTURE,
    enLecture,
    erreursDe,
    estPieceIdentite,
    expiree,
    FICHIERS_PAR_LOT_MAX,
    filtrerDocuments,
    lireDate,
    lireMontant,
    normaliserNom,
    peuFiable,
    SEUIL_PEU_FIABLE,
    TAILLE_MAX_ENVOI,
    verifierFichiers
} from './documents';
import { statutDocument } from './libelles';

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
        expect(chiffresDocuments(JEU)).toEqual({ EN_LECTURE: 0, EN_ATTENTE: 2, INCOMPLET: 1, ECHEC_LECTURE: 1, PEU_FIABLES: 1, VALIDE: 1, REJETE: 1 });
        expect(chiffresDocuments([doc(2, null, 30)])).toEqual({ EN_LECTURE: 0, EN_ATTENTE: 1, INCOMPLET: 0, ECHEC_LECTURE: 0, PEU_FIABLES: 1, VALIDE: 0, REJETE: 0 });
        expect(chiffresDocuments([])).toEqual({ EN_LECTURE: 0, EN_ATTENTE: 0, INCOMPLET: 0, ECHEC_LECTURE: 0, PEU_FIABLES: 0, VALIDE: 0, REJETE: 0 });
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

describe('lecture en arrière-plan (2026-12-18)', () => {
    afterEach(() => vi.useRealTimers());

    it('« Lecture en cours » se compte à part et ne se vérifie pas encore', () => {
        expect(enLecture({ statutVerification: 'EN_LECTURE' })).toBe(true);
        expect(enLecture({ statutVerification: 'EN_ATTENTE' })).toBe(false);
        expect(aVerifier({ statutVerification: 'EN_LECTURE' })).toBe(false);
        expect(chiffresDocuments([doc(1, 'EN_LECTURE', null), doc(2, 'EN_ATTENTE', 90)])).toMatchObject({ EN_LECTURE: 1, EN_ATTENTE: 1 });
        expect(statutDocument('EN_LECTURE')).toEqual({ libelle: 'Lecture en cours', niveau: 'info' });
    });

    it('les champs demandés et absents deviennent les erreurs à afficher', () => {
        expect(erreursDe({ statutVerification: 'INCOMPLET', champsManquants: ['montant'] })).toEqual(['champ manquant: montant']);
        expect(erreursDe({ statutVerification: 'ECHEC_LECTURE', champsManquants: [] })).toEqual(['lecture impossible']);
        expect(erreursDe({ statutVerification: 'INCOMPLET', erreurs: ['champ manquant: nom'] })).toEqual(['champ manquant: nom']);
        expect(erreursDe({ statutVerification: 'EN_ATTENTE' })).toEqual([]);
    });

    it('attend la fin des lectures en relisant chaque document', async () => {
        vi.useFakeTimers();
        const suites = { 7: ['EN_LECTURE', 'EN_LECTURE', 'EN_ATTENTE'], 8: ['INCOMPLET'] };
        const lire = vi.fn(async (id) => ({ idDocument: id, statutVerification: suites[id].length > 1 ? suites[id].shift() : suites[id][0] }));
        const attente = attendreLectures([7, 8], lire, { intervalle: 2000, delai: 300_000 });
        await vi.advanceTimersByTimeAsync(6000);
        const lus = await attente;
        expect(lus.get(7).statutVerification).toBe('EN_ATTENTE');
        expect(lus.get(8).statutVerification).toBe('INCOMPLET');
        expect(lire.mock.calls.filter(([id]) => id === 8)).toHaveLength(1);
        expect(lire.mock.calls.filter(([id]) => id === 7)).toHaveLength(3);
    });

    it('rend les documents tels quels au bout du délai, et réessaie après une erreur', async () => {
        vi.useFakeTimers();
        let appels = 0;
        const lire = vi.fn(async (id) => {
            appels += 1;
            if (appels === 1) {
                throw new Error('réseau');
            }
            return { idDocument: id, statutVerification: 'EN_LECTURE' };
        });
        const attente = attendreLectures([9], lire, { intervalle: 1000, delai: 3000 });
        await vi.advanceTimersByTimeAsync(5000);
        const lus = await attente;
        expect(lus.get(9).statutVerification).toBe('EN_LECTURE');
        expect(lire).toHaveBeenCalledTimes(3);
    });
});

describe('expiration et revenu lu (2026-12-18)', () => {
    it('une pièce est expirée le lendemain de sa date d’expiration', () => {
        const aujourdhui = new Date(2026, 11, 18, 10, 0, 0);
        expect(expiree({ dateExpiration: '2026-12-17' }, aujourdhui)).toBe(true);
        expect(expiree({ dateExpiration: '2026-12-18' }, aujourdhui)).toBe(false);
        expect(expiree({ dateExpiration: null }, aujourdhui)).toBe(false);
        expect(expiree({}, aujourdhui)).toBe(false);
    });

    it('reconnaît une pièce d’identité comme le serveur', () => {
        expect(estPieceIdentite('Pièce d’identité')).toBe(true);
        expect(estPieceIdentite('CARTE NATIONALE D’IDENTITÉ')).toBe(true);
        expect(estPieceIdentite('Passeport')).toBe(true);
        expect(estPieceIdentite('Bulletin de salaire')).toBe(false);
        expect(estPieceIdentite(null)).toBe(false);
    });

    it('lit un montant écrit comme sur un bulletin', () => {
        expect(lireMontant('250 000 FCFA')).toBe(250000);
        expect(lireMontant('250\u00a0000 F CFA')).toBe(250000);
        expect(lireMontant('250.000')).toBe(250000);
        expect(lireMontant('1 250 000,50')).toBe(1250000.5);
        expect(lireMontant('net')).toBeNull();
        expect(lireMontant(null)).toBeNull();
    });

    it('compare le salaire net d’un bulletin au revenu mensuel de la fiche, à 10 % près', () => {
        const client = { nom: 'Mballa', prenom: 'Jeanne', revenuMensuel: 250000 };
        const ligne = (lu, fiche = client, type = 'Bulletin de salaire') => controleClient({ salaire_net: lu }, fiche, type).find((l) => l.champ === 'salaire_net');
        expect(ligne('245 000 FCFA')).toMatchObject({ libelle: 'Revenu mensuel', lu: '245 000 FCFA', etat: 'CONCORDE' });
        expect(ligne('275 000 FCFA').etat).toBe('CONCORDE');
        expect(ligne('200 000 FCFA').etat).toBe('DIFFERE');
        expect(ligne('245 000 FCFA', { ...client, revenuMensuel: null }).etat).toBe('A_VERIFIER');
        expect(ligne('environ deux cent mille').etat).toBe('A_VERIFIER');
        expect(ligne(undefined).etat).toBe('NON_LU');
        expect(ligne('245 000 FCFA', client, 'BULLETIN DE SALAIRE').etat).toBe('CONCORDE');
        expect(ligne('245 000 FCFA', client, 'Pièce d’identité')).toBeUndefined();
        expect(controleClient({}, client)).toHaveLength(3);
    });
});
