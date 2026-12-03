import { reactive } from 'vue';
import { http, total } from './http';

const estVide = (valeur) => valeur === null || valeur === undefined || (typeof valeur === 'string' && valeur.trim() === '');

/**
 * Une liste paginée, triée et filtrée par le serveur, pour un DataTable PrimeVue en mode « lazy » : le serveur reçoit
 * page (à partir de 0), taille, tri (« champ,asc » ou « champ,desc ») et les filtres remplis, et donne le nombre total
 * de lignes dans l'en-tête X-Total-Count.
 *
 * Une réponse en retard (les filtres ont changé entre-temps) ne remplace jamais celle d'une demande plus récente.
 */
export function useListeServeur(chemin, { taille = 20, tri = null, filtres = () => ({}) } = {}) {
    let numero = 0;

    const liste = reactive({
        lignes: [],
        total: 0,
        premiere: 0,
        taille,
        tri,
        chargement: false,
        erreur: null,

        async charger() {
            const demande = ++numero;
            liste.chargement = true;
            const params = { page: Math.floor(liste.premiere / liste.taille), taille: liste.taille };
            if (liste.tri) {
                params.tri = liste.tri;
            }
            for (const [nom, valeur] of Object.entries(filtres())) {
                if (!estVide(valeur)) {
                    params[nom] = typeof valeur === 'string' ? valeur.trim() : valeur;
                }
            }
            try {
                const reponse = await http.get(chemin, { params });
                if (demande === numero) {
                    liste.lignes = reponse.data ?? [];
                    liste.total = total(reponse);
                    liste.erreur = null;
                }
            } catch (erreur) {
                if (demande === numero) {
                    liste.lignes = [];
                    liste.total = 0;
                    liste.erreur = erreur;
                }
            } finally {
                if (demande === numero) {
                    liste.chargement = false;
                }
            }
        },

        /** Filtres changés : retour à la première page. */
        recommencer() {
            liste.premiere = 0;
            return liste.charger();
        },

        /** Événement « page » du DataTable. */
        surPage({ first, rows }) {
            liste.premiere = first;
            liste.taille = rows;
            return liste.charger();
        },

        /** Événement « sort » du DataTable : un nouveau tri repart de la première page. */
        surTri({ sortField, sortOrder }) {
            liste.tri = sortField ? `${sortField},${sortOrder === -1 ? 'desc' : 'asc'}` : null;
            liste.premiere = 0;
            return liste.charger();
        }
    });

    return liste;
}
