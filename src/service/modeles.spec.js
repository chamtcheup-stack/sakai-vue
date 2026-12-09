import { describe, expect, it } from 'vitest';
import { nombre, pourcent } from './format';
import {
    actifDuType,
    casDeConfusion,
    corpsEntrainement,
    DELAI_ENTRAINEMENT,
    emploiModeles,
    etatService,
    filtrerModeles,
    mesuresDuModele,
    niveauDerive,
    nomAuteur,
    PERIODES_SURVEILLANCE,
    raisonSansActivation,
    troisDecimales,
    verifierEntrainement,
    verifierMotif
} from './modeles';

// Les mêmes champs que les vraies réponses du serveur (copie jetable, 2026-12-09)
const DETECTEUR = {
    idModele: 1,
    typeModele: 'ANOMALIE',
    algorithme: 'IsolationForest',
    statut: 'CANDIDAT',
    entrainePar: 3,
    metriques: {
        bloquant: [],
        nbControle: 63,
        nbOperations: 1250,
        avertissements: ['Seulement 1250 opérations : le profil « normal » reste approximatif.'],
        fraudesConnues: 4,
        tauxAlerteAttendu: 0.02,
        tauxAlerteControle: 0.06349206349206349,
        tauxAlerteEleveAttendu: 0.005,
        fraudesConnuesDetectees: 3
    },
    seuils: { moyen: 0.98, eleve: 0.995 }
};
const SUPERVISE = {
    idModele: 2,
    typeModele: 'SUPERVISE',
    algorithme: 'HistGradientBoostingClassifier',
    statut: 'ACTIF',
    entrainePar: 4,
    metriques: {
        methodeValidation: 'Découpage temporel : apprentissage sur les 75 % les plus anciennes',
        nbValidation: 400,
        nbFraudesValidation: 20,
        prAuc: 0.81234,
        rocAuc: 0.95,
        tauxPositifs: 0.05,
        seuilMoyen: 0.3,
        seuilEleve: null,
        rappelSeuilMoyen: 0.8,
        precisionSeuilMoyen: 0.4,
        rappelSeuilEleve: null,
        precisionSeuilEleve: null,
        matriceConfusionSeuilMoyen: { vraisPositifs: 16, fauxPositifs: 24, fauxNegatifs: 4, vraisNegatifs: 356 },
        tauxAlerteNormales: 0.063,
        maturiteJours: 30,
        avertissements: [],
        bloquant: [],
        nouvelleMesure: 7
    },
    seuils: { moyen: 0.3, eleve: null }
};

describe('entraînement', () => {
    it('accepte un détecteur aux champs vides', () => {
        expect(verifierEntrainement({ typeModele: 'ANOMALIE', joursHistorique: null, maturiteJours: null })).toEqual({});
    });

    it('refuse une période hors de 30 à 3650 jours, ou qui n’est pas un nombre entier', () => {
        for (const jours of [29, 3651, 365.5]) {
            expect(verifierEntrainement({ typeModele: 'ANOMALIE', joursHistorique: jours }), String(jours)).toEqual({ joursHistorique: 'Entre 30 et 3650 jours, en nombre entier.' });
        }
        expect(verifierEntrainement({ typeModele: 'ANOMALIE', joursHistorique: 30 })).toEqual({});
        expect(verifierEntrainement({ typeModele: 'ANOMALIE', joursHistorique: 3650 })).toEqual({});
    });

    it('ne contrôle la maturité que pour le modèle supervisé', () => {
        expect(verifierEntrainement({ typeModele: 'SUPERVISE', maturiteJours: 366 })).toEqual({ maturiteJours: 'Entre 0 et 365 jours, en nombre entier.' });
        expect(verifierEntrainement({ typeModele: 'SUPERVISE', maturiteJours: 2.5 })).toEqual({ maturiteJours: 'Entre 0 et 365 jours, en nombre entier.' });
        expect(verifierEntrainement({ typeModele: 'SUPERVISE', maturiteJours: 0 })).toEqual({});
        expect(verifierEntrainement({ typeModele: 'ANOMALIE', maturiteJours: 366 })).toEqual({});
    });

    it('demande le type de modèle', () => {
        expect(verifierEntrainement({ typeModele: null })).toEqual({ typeModele: 'Choisissez le type de modèle.' });
    });

    it('n’envoie que les champs remplis, et la maturité du seul supervisé', () => {
        expect(corpsEntrainement({ typeModele: 'ANOMALIE', joursHistorique: null, maturiteJours: null })).toEqual({ typeModele: 'ANOMALIE' });
        expect(corpsEntrainement({ typeModele: 'SUPERVISE', joursHistorique: 730, maturiteJours: 0 })).toEqual({ typeModele: 'SUPERVISE', joursHistorique: 730, maturiteJours: 0 });
        expect(corpsEntrainement({ typeModele: 'ANOMALIE', joursHistorique: null, maturiteJours: 10 })).toEqual({ typeModele: 'ANOMALIE' });
    });

    it('attend plus longtemps que le serveur, et surveille sur 7, 30 ou 90 jours', () => {
        expect(DELAI_ENTRAINEMENT).toBe(320_000);
        expect(PERIODES_SURVEILLANCE).toEqual([7, 30, 90]);
    });
});

describe('motif d’un retrait ou d’un rejet', () => {
    const OBLIGATOIRE = 'Le motif est obligatoire : 3 caractères au moins.';

    it('exige 3 à 1000 caractères, espaces du bord retirés', () => {
        expect(verifierMotif('ab')).toBe(OBLIGATOIRE);
        expect(verifierMotif('    ')).toBe(OBLIGATOIRE);
        expect(verifierMotif(' ab ')).toBe(OBLIGATOIRE);
        expect(verifierMotif(null)).toBe(OBLIGATOIRE);
        expect(verifierMotif('a'.repeat(1001))).toBe('Le motif fait 1000 caractères au plus.');
        expect(verifierMotif('abc')).toBe('');
        expect(verifierMotif('a'.repeat(1000))).toBe('');
    });
});

describe('activation', () => {
    const QUATRE_YEUX = 'Un autre administrateur doit l’activer : vous avez entraîné ce modèle.';
    const candidat = { statut: 'CANDIDAT', entrainePar: 3, metriques: { bloquant: [] } };

    it('grise Activer pour qui a entraîné le modèle, sauf si les quatre yeux ne sont pas exigés', () => {
        expect(raisonSansActivation(candidat, { quatreYeux: true, idUtilisateur: 3 })).toBe(QUATRE_YEUX);
        expect(raisonSansActivation(candidat, { quatreYeux: undefined, idUtilisateur: 3 })).toBe(QUATRE_YEUX);
        expect(raisonSansActivation(candidat, { quatreYeux: false, idUtilisateur: 3 })).toBe('');
        expect(raisonSansActivation(candidat, { quatreYeux: true, idUtilisateur: 4 })).toBe('');
    });

    it('dit d’abord le statut, puis ce qui bloque', () => {
        const bloque = { ...candidat, metriques: { bloquant: ['Qualité insuffisante : PR-AUC de 0,120'] } };
        expect(raisonSansActivation(bloque, { quatreYeux: true, idUtilisateur: 4 })).toBe('Activation impossible : voyez ce qui la bloque dans la fiche.');
        expect(raisonSansActivation({ ...bloque, statut: 'ACTIF' }, { quatreYeux: true, idUtilisateur: 4 })).toBe('Seul un candidat ou un modèle retiré peut être activé.');
        expect(raisonSansActivation({ ...candidat, statut: 'REJETE' }, { quatreYeux: true, idUtilisateur: 4 })).toBe('Seul un candidat ou un modèle retiré peut être activé.');
        expect(raisonSansActivation({ ...candidat, statut: 'RETIRE' }, { quatreYeux: true, idUtilisateur: 4 })).toBe('');
    });
});

describe('mesures d’un modèle', () => {
    const lignes = (modele) => mesuresDuModele(modele).map((m) => [m.libelle, m.valeur]);

    it('écrit les mesures d’un détecteur d’anomalies, dans l’ordre', () => {
        expect(lignes(DETECTEUR)).toEqual([
            ['Opérations apprises', nombre(1250)],
            ['Part signalée au niveau moyen', pourcent(0.02)],
            ['Part signalée au niveau élevé', pourcent(0.005)],
            ['Part signalée sur la période de contrôle', pourcent(0.06349206349206349)],
            ['Opérations de la période de contrôle', '63'],
            ['Fraudes confirmées retrouvées', '3 sur 4']
        ]);
    });

    it('dit quand aucune fraude confirmée n’est connue', () => {
        const sansFraude = { ...DETECTEUR, metriques: { ...DETECTEUR.metriques, fraudesConnues: 0, fraudesConnuesDetectees: 0 } };
        expect(lignes(sansFraude).at(-1)).toEqual(['Fraudes confirmées retrouvées', 'aucune fraude confirmée connue']);
    });

    it('écrit les mesures d’un supervisé : PR-AUC et hasard, valeur absente, mesure inconnue en dernier', () => {
        expect(lignes(SUPERVISE)).toEqual([
            ['Méthode de validation', 'Découpage temporel : apprentissage sur les 75 % les plus anciennes'],
            ['Exemples de validation', '400'],
            ['Fraudes de validation', '20'],
            ['Précision moyenne (PR-AUC)', '0,812 (hasard : 0,05)'],
            ['Aire sous la courbe ROC', '0,95'],
            ['Fraudes retrouvées au seuil moyen', pourcent(0.8)],
            ['Alertes justes au seuil moyen', pourcent(0.4)],
            ['Fraudes retrouvées au seuil élevé', '—'],
            ['Alertes justes au seuil élevé', '—'],
            ['Opérations normales signalées', pourcent(0.063)],
            ['Maturité', '30 jours'],
            ['nouvelleMesure', '7']
        ]);
    });

    it('donne les quatre cas au seuil moyen, et rien pour un détecteur', () => {
        expect(casDeConfusion(SUPERVISE)).toEqual([
            { libelle: 'Fraudes signalées', valeur: '16' },
            { libelle: 'Fausses alertes', valeur: '24' },
            { libelle: 'Fraudes manquées', valeur: '4' },
            { libelle: 'Opérations normales laissées', valeur: '356' }
        ]);
        expect(casDeConfusion(DETECTEUR)).toBeNull();
    });

    it('écrit un seuil avec trois décimales au plus', () => {
        expect(troisDecimales(0.98)).toBe('0,98');
        expect(troisDecimales(0.995)).toBe('0,995');
        expect(troisDecimales(null)).toBe('—');
    });
});

describe('registre et tuiles', () => {
    const modele = (idModele, typeModele, statut) => ({ idModele, typeModele, statut });
    const MODELES = [modele(3, 'ANOMALIE', 'RETIRE'), modele(7, 'ANOMALIE', 'ACTIF'), modele(5, 'SUPERVISE', 'CANDIDAT'), modele(8, 'ANOMALIE', 'CANDIDAT')];
    const numeros = (liste) => liste.map((m) => m.idModele);

    it('range le plus récent d’abord, et filtre par type et par statut', () => {
        expect(numeros(filtrerModeles(MODELES))).toEqual([8, 7, 5, 3]);
        expect(numeros(filtrerModeles(MODELES, { type: 'ANOMALIE' }))).toEqual([8, 7, 3]);
        expect(numeros(filtrerModeles(MODELES, { statut: 'CANDIDAT' }))).toEqual([8, 5]);
        expect(numeros(filtrerModeles(MODELES, { type: 'SUPERVISE', statut: 'ACTIF' }))).toEqual([]);
        expect(numeros(MODELES)).toEqual([3, 7, 5, 8]);
    });

    it('trouve le modèle actif d’un type', () => {
        expect(actifDuType(MODELES, 'ANOMALIE')).toMatchObject({ idModele: 7 });
        expect(actifDuType(MODELES, 'SUPERVISE')).toBeNull();
    });

    it('nomme l’auteur par son compte, ou par son numéro', () => {
        const utilisateurs = [{ idUtilisateur: 1, nomUtilisateur: 'essai.admin' }];
        expect(nomAuteur(1, utilisateurs)).toBe('essai.admin');
        expect(nomAuteur(9, utilisateurs)).toBe('compte n° 9');
        expect(nomAuteur(9, [])).toBe('compte n° 9');
        expect(nomAuteur(null, utilisateurs)).toBe('—');
    });

    it('résume l’état du service pour sa tuile', () => {
        expect(etatService({ statut: 'OK', base: 'OK', connexionsTempsReel: 2 }, null)).toEqual({ valeur: 'En service', niveau: 'bon', etat: 'Répond', detail: '2 connexion(s) en direct' });
        expect(etatService({ statut: 'OK', base: 'INJOIGNABLE', connexionsTempsReel: 0 }, null)).toEqual({
            valeur: 'Base injoignable',
            niveau: 'serieux',
            etat: 'Répond sans sa base',
            detail: 'Le service répond, mais ne lit plus la base de données.'
        });
        expect(etatService(null, { message: 'Service d’apprentissage injoignable : vérifiez qu’il est lancé.' })).toEqual({
            valeur: 'Injoignable',
            niveau: 'critique',
            etat: 'Ne répond pas',
            detail: 'Service d’apprentissage injoignable : vérifiez qu’il est lancé.'
        });
        expect(etatService(null, null)).toBeNull();
    });

    it('dit comment la banque emploie le modèle', () => {
        expect(emploiModeles({ active: false, mode: 'OBSERVATION' })).toEqual({ valeur: 'Règles seules', detail: 'Le modèle n’est pas employé : les règles décident seules.' });
        expect(emploiModeles({ active: true, mode: 'OBSERVATION' })).toEqual({ valeur: 'Observation', detail: 'Le modèle note les opérations ; seules les règles décident.' });
        expect(emploiModeles({ active: true, mode: 'DECISION' })).toEqual({ valeur: 'Décision', detail: 'La note retenue est la plus haute des deux : le modèle peut déclencher une alerte à lui seul.' });
        expect(emploiModeles(null)).toBeNull();
    });

    it('classe la dérive selon l’indice de stabilité', () => {
        expect(niveauDerive(0.05)).toBe('bon');
        expect(niveauDerive(0.1)).toBe('attention');
        expect(niveauDerive(0.12)).toBe('attention');
        expect(niveauDerive(0.25)).toBe('critique');
        expect(niveauDerive(0.3)).toBe('critique');
        expect(niveauDerive(null)).toBe('neutre');
    });
});
