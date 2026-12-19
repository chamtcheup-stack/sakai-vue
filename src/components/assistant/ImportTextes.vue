<script setup>
import Champ from '@/components/Champ.vue';
import Statut from '@/components/Statut.vue';
import { enregistrerTexte } from '@/service/assistant';
import { ErreurApi } from '@/service/erreurs';
import { nombre } from '@/service/format';
import { ACCEPTE_TEXTE, lireFichiers } from '@/service/importTextes';
import { computed, ref, watch } from 'vue';

/**
 * La fenêtre « Importer des fichiers » (conception du 2026-12-19) : un texte par fichier .md ou .txt. L'aperçu montre ce
 * qui partira et écarte ce que le serveur refuserait ; les textes partent l'un après l'autre, comme par « Ajouter un
 * texte ». Un refus du serveur pour un fichier n'arrête rien ; toute autre erreur (panne d'Amazon, serveur arrêté,
 * session expirée) arrête l'import. Le bilan reste affiché jusqu'à la fermeture ou à une nouvelle sélection.
 */
const props = defineProps({ titresExistants: { type: Array, default: () => [] } });
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['importe']);

// Le serveur refuse ce fichier-là (titre pris, texte invalide) : l'import passe au suivant
const REFUS_DU_FICHIER = [400, 409];

// Une ligne par fichier : { nom, titre, texte, probleme, etat, passages, raison } ;
// etat : pret, ecarte (par l'aperçu), ajoute, refuse (par le serveur) ou non-envoye
const fichiers = ref([]);
const champFichiers = ref(null);
const lecture = ref(false);
const occupe = ref(false);
const enCours = ref(0); // rang du fichier en cours d'envoi, à partir de 1
const total = ref(0);
const panne = ref('');
const bilan = ref(null); // { ajoutes, total } après un import
let selection = 0; // une lecture dépassée par une sélection plus récente est ignorée

const prets = computed(() => fichiers.value.filter((f) => f.etat === 'pret'));
const libelleImport = computed(() => {
    if (occupe.value) {
        return `Import en cours… (${enCours.value} sur ${total.value})`;
    }
    const n = prets.value.length;
    if (n === 0) {
        return 'Importer';
    }
    return n === 1 ? 'Importer 1 texte' : `Importer ${nombre(n)} textes`;
});

// Toujours une icône et un libellé (composant Statut)
const ETATS = {
    pret: () => ({ niveau: 'neutre', libelle: 'Prêt' }),
    ecarte: (f) => ({ niveau: 'attention', libelle: f.probleme }),
    ajoute: (f) => ({ niveau: 'bon', libelle: `Ajouté : ${nombre(f.passages)} passage(s)` }),
    refuse: (f) => ({ niveau: 'critique', libelle: `Refusé : ${f.raison}` }),
    'non-envoye': () => ({ niveau: 'neutre', libelle: 'Non envoyé' })
};

// Chaque ouverture repart d'une sélection vide
watch(visible, (ouverte) => {
    if (!ouverte) {
        return;
    }
    selection++;
    fichiers.value = [];
    lecture.value = false;
    panne.value = '';
    bilan.value = null;
    if (champFichiers.value) {
        champFichiers.value.value = '';
    }
});

async function choisir(evenement) {
    const liste = Array.from(evenement.target.files ?? []);
    const demande = ++selection;
    panne.value = '';
    bilan.value = null;
    lecture.value = true;
    const lus = await lireFichiers(liste, props.titresExistants);
    if (demande !== selection) {
        return;
    }
    fichiers.value = lus.map((f) => ({ ...f, etat: f.probleme ? 'ecarte' : 'pret', passages: null, raison: '' }));
    lecture.value = false;
}

async function importer() {
    const aEnvoyer = prets.value;
    if (aEnvoyer.length === 0 || occupe.value) {
        return;
    }
    occupe.value = true;
    panne.value = '';
    total.value = aEnvoyer.length;
    let ajoutes = 0;
    try {
        for (const [rang, fichier] of aEnvoyer.entries()) {
            enCours.value = rang + 1;
            try {
                const resume = await enregistrerTexte(null, { titre: fichier.titre, texte: fichier.texte });
                Object.assign(fichier, { etat: 'ajoute', passages: resume.nombrePassages });
                ajoutes++;
            } catch (erreur) {
                if (!(erreur instanceof ErreurApi)) {
                    throw erreur;
                }
                if (REFUS_DU_FICHIER.includes(erreur.statut)) {
                    Object.assign(fichier, { etat: 'refuse', raison: erreur.champs?.titre || erreur.champs?.texte || erreur.message });
                    continue;
                }
                Object.assign(fichier, { etat: 'refuse', raison: erreur.message });
                aEnvoyer.slice(rang + 1).forEach((suivant) => (suivant.etat = 'non-envoye'));
                panne.value = erreur.message;
                break;
            }
        }
    } finally {
        occupe.value = false;
    }
    bilan.value = { ajoutes, total: aEnvoyer.length };
    emit('importe', { ajoutes, total: aEnvoyer.length });
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Importer des fichiers" class="w-full max-w-3xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <div class="flex flex-col gap-5 pt-1">
            <Message v-if="panne" severity="error" icon="pi pi-exclamation-circle">L’import s’est arrêté : {{ panne }}</Message>
            <!-- En haut : visible sans faire défiler, même avec beaucoup de fichiers -->
            <p v-if="bilan" id="bilan-import" class="font-medium m-0" aria-live="polite">{{ nombre(bilan.ajoutes) }} texte(s) ajouté(s) sur {{ nombre(bilan.total) }}.</p>
            <p v-else-if="occupe" class="sr-only" aria-live="polite">Import en cours : {{ enCours }} sur {{ total }}.</p>
            <Champ id="fichiers-textes" libelle="Fichiers" aide="Fichiers .md ou .txt, en UTF-8 ; le titre est la première ligne « # … », sinon le nom du fichier. Ces textes partent chez Amazon Bedrock pour être analysés.">
                <input id="fichiers-textes" ref="champFichiers" type="file" multiple :accept="ACCEPTE_TEXTE" class="choix-fichiers" :disabled="occupe" @change="choisir" />
            </Champ>

            <p v-if="lecture" class="text-muted-color m-0">Lecture des fichiers…</p>
            <ul v-else-if="fichiers.length" id="liste-import" class="flex flex-col gap-2 m-0 p-0 list-none" aria-label="Fichiers choisis">
                <li v-for="(f, i) in fichiers" :key="`${i}-${f.nom}`" class="grid grid-cols-1 md:grid-cols-3 gap-1 md:gap-3 border border-surface rounded-lg p-3">
                    <span class="nom-fichier font-medium break-all">{{ f.nom }}</span>
                    <span class="titre-fichier break-words">{{ f.titre || '—' }}</span>
                    <Statut class="etat-fichier" v-bind="ETATS[f.etat](f)" />
                </li>
            </ul>
        </div>
        <template #footer>
            <Button :label="bilan ? 'Fermer' : 'Annuler'" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button :label="libelleImport" icon="pi pi-upload" :loading="occupe" :disabled="occupe || lecture || prets.length === 0" @click="importer" />
        </template>
    </Dialog>
</template>

<style scoped>
.choix-fichiers {
    max-width: 100%;
}

/* Le bouton du choix de fichiers : le style de base de Tailwind l'efface, il reprend l'allure d'un bouton bordé */
.choix-fichiers::file-selector-button {
    margin-right: 0.75rem;
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--p-primary-color);
    border-radius: var(--p-content-border-radius);
    background: transparent;
    color: var(--p-primary-color);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
}

.choix-fichiers::file-selector-button:hover {
    background: var(--p-primary-50);
}

/* La raison d'un refus est une phrase : elle passe à la ligne (Statut ne le fait pas, pour garder les tableaux nets) */
#liste-import .etat-fichier {
    white-space: normal;
}
</style>
