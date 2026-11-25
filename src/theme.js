import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * Charte SCE : rouge et blanc. Le rouge 500 (#c8102e) porte un texte blanc avec un contraste de 5,9 pour 1, au-dessus
 * du minimum de lisibilité (4,5). Les surfaces restent blanches et gris neutres.
 * Un champ actif est bordé de gris foncé : le rouge d'un champ ne veut dire qu'une chose, une erreur.
 */
const TEXTES_LISIBLES = {
    colorScheme: {
        light: {
            info: { color: '{blue.800}' },
            success: { color: '{green.800}' },
            warn: { color: '{yellow.800}' },
            error: { color: '{red.700}' }
        }
    }
};

export const SCE = definePreset(Aura, {
    semantic: {
        primary: {
            50: '#fdf2f3',
            100: '#fbe3e6',
            200: '#f6c2c9',
            300: '#ee97a3',
            400: '#e25f72',
            500: '#c8102e',
            600: '#b00e29',
            700: '#920b22',
            800: '#74091b',
            900: '#5c0716',
            950: '#3a040e'
        },
        colorScheme: {
            light: {
                primary: {
                    color: '{primary.500}',
                    contrastColor: '#ffffff',
                    hoverColor: '{primary.600}',
                    activeColor: '{primary.700}'
                },
                formField: {
                    focusBorderColor: '{surface.700}',
                    invalidBorderColor: '{red.600}'
                },
                highlight: {
                    background: '{primary.50}',
                    focusBackground: '{primary.100}',
                    color: '{primary.700}',
                    focusColor: '{primary.800}'
                }
            }
        }
    },
    components: {
        message: TEXTES_LISIBLES,
        toast: TEXTES_LISIBLES
    }
});

/** Textes des composants PrimeVue en français. */
export const FRANCAIS = {
    startsWith: 'Commence par',
    contains: 'Contient',
    notContains: 'Ne contient pas',
    endsWith: 'Finit par',
    equals: 'Égal à',
    notEquals: 'Différent de',
    noFilter: 'Sans filtre',
    lt: 'Inférieur à',
    lte: 'Inférieur ou égal à',
    gt: 'Supérieur à',
    gte: 'Supérieur ou égal à',
    dateIs: 'Le',
    dateIsNot: 'Pas le',
    dateBefore: 'Avant le',
    dateAfter: 'Après le',
    clear: 'Effacer',
    apply: 'Appliquer',
    matchAll: 'Toutes les conditions',
    matchAny: 'Au moins une condition',
    addRule: 'Ajouter une condition',
    removeRule: 'Retirer la condition',
    accept: 'Oui',
    reject: 'Non',
    choose: 'Choisir',
    upload: 'Envoyer',
    cancel: 'Annuler',
    completed: 'Terminé',
    pending: 'En attente',
    fileSizeTypes: ['o', 'Ko', 'Mo', 'Go', 'To', 'Po', 'Eo', 'Zo', 'Yo'],
    dayNames: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
    dayNamesShort: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
    dayNamesMin: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
    monthNames: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    monthNamesShort: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
    chooseYear: 'Choisir l’année',
    chooseMonth: 'Choisir le mois',
    chooseDate: 'Choisir la date',
    prevDecade: 'Décennie précédente',
    nextDecade: 'Décennie suivante',
    prevYear: 'Année précédente',
    nextYear: 'Année suivante',
    prevMonth: 'Mois précédent',
    nextMonth: 'Mois suivant',
    prevHour: 'Heure précédente',
    nextHour: 'Heure suivante',
    prevMinute: 'Minute précédente',
    nextMinute: 'Minute suivante',
    prevSecond: 'Seconde précédente',
    nextSecond: 'Seconde suivante',
    today: 'Aujourd’hui',
    weekHeader: 'Sem.',
    firstDayOfWeek: 1,
    dateFormat: 'dd/mm/yy',
    weak: 'Faible',
    medium: 'Moyen',
    strong: 'Fort',
    passwordPrompt: 'Saisissez un mot de passe',
    emptyFilterMessage: 'Aucun résultat',
    searchMessage: '{0} résultat(s)',
    selectionMessage: '{0} élément(s) choisi(s)',
    emptySelectionMessage: 'Aucun élément choisi',
    emptySearchMessage: 'Aucun résultat',
    emptyMessage: 'Aucune option',
    aria: {
        close: 'Fermer',
        previous: 'Précédent',
        next: 'Suivant',
        navigation: 'Navigation',
        firstPageLabel: 'Première page',
        lastPageLabel: 'Dernière page',
        nextPageLabel: 'Page suivante',
        prevPageLabel: 'Page précédente',
        rowsPerPageLabel: 'Lignes par page',
        pageLabel: 'Page {page}',
        showPassword: 'Afficher le mot de passe',
        hidePassword: 'Masquer le mot de passe',
        selectRow: 'Ligne choisie',
        unselectRow: 'Ligne non choisie',
        expandRow: 'Déplier la ligne',
        collapseRow: 'Replier la ligne'
    }
};
