import { reactive, ref, watch } from 'vue';
import { ErreurApi } from './erreurs';

/**
 * L'envoi d'un formulaire : bouton occupé, erreurs rangées champ par champ (celles du serveur), message général, et la
 * liste des problèmes qu'un refus peut détailler (« Activation refusée » : ce qui l'empêche).
 *
 *   const { occupe, erreurs, message, envoyer, suivre } = useFormulaire();
 *   suivre(saisie, { nom: 'nomUtilisateur' });               // corriger un champ efface son erreur
 *   await envoyer(() => http.post('/...', donnees));         // rend vrai si l'envoi a réussi
 */
export function useFormulaire() {
    const occupe = ref(false);
    const erreurs = reactive({});
    const message = ref('');
    const problemes = ref([]);
    /** Code HTTP du dernier refus, ou null. */
    const statut = ref(null);

    function vider() {
        Object.keys(erreurs).forEach((champ) => delete erreurs[champ]);
        message.value = '';
        problemes.value = [];
        statut.value = null;
    }

    async function envoyer(action) {
        if (occupe.value) {
            return false;
        }
        occupe.value = true;
        vider();
        try {
            await action();
            return true;
        } catch (erreur) {
            if (!(erreur instanceof ErreurApi)) {
                throw erreur;
            }
            statut.value = erreur.statut;
            Object.assign(erreurs, erreur.champs);
            // Une erreur déjà montrée sous son champ n'est pas répétée en haut du formulaire
            message.value = Object.keys(erreur.champs).length > 0 ? '' : erreur.message;
            problemes.value = erreur.problemes ?? [];
            return false;
        } finally {
            occupe.value = false;
        }
    }

    /** Efface l'erreur d'un champ dès que sa saisie change. « champs » : { propriété de la saisie: nom du champ en erreur }. */
    function suivre(saisie, champs) {
        for (const [propriete, champ] of Object.entries(champs)) {
            watch(
                () => saisie[propriete],
                () => delete erreurs[champ]
            );
        }
    }

    return { occupe, erreurs, message, problemes, statut, envoyer, vider, suivre };
}
