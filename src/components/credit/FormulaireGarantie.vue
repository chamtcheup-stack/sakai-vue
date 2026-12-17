<script setup>
import Champ from '@/components/Champ.vue';
import { lireDate } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { computed, reactive, ref, watch } from 'vue';

/**
 * L'ajout ou la modification d'une garantie d'un prêt en cours (POST /api/garanties, PUT /api/garanties/{id}, droit
 * GERER_PRETS) : le type (texte libre, avec en suggestion les types courants et ceux du prêt), la description
 * (facultative), la valeur estimée en FCFA et la date d'évaluation, aujourd'hui au plus tard. Le prêt d'une garantie
 * ne change pas. Le serveur contrôle à nouveau et range chaque refus sous son champ ; un refus sur le prêt lui-même
 * (remboursé entre-temps) s'affiche en haut de la fenêtre, et la fiche se relit (« perimee »).
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({
    idPret: { type: Number, required: true },
    /** La garantie à modifier ; null pour un ajout. */
    garantie: { type: Object, default: null },
    /** Les types proposés en suggestion. */
    types: { type: Array, default: () => [] }
});
const emit = defineEmits(['enregistree', 'perimee']);

const saisie = reactive({ type: '', description: '', valeur: null, date: null });
const aujourdhui = ref(jour());
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { type: 'typeGarantie', description: 'description', valeur: 'valeurEstimee', date: 'dateEvaluation' });

const modification = computed(() => !!props.garantie?.idGarantie);

/** Aujourd'hui, à minuit (heure locale). */
function jour() {
    const resultat = new Date();
    resultat.setHours(0, 0, 0, 0);
    return resultat;
}

// Le jour choisi, tel que le serveur l'attend (AAAA-MM-JJ, jour local : toISOString reculerait d'un jour avant 1 h)
const iso = (valeur) => `${valeur.getFullYear()}-${String(valeur.getMonth() + 1).padStart(2, '0')}-${String(valeur.getDate()).padStart(2, '0')}`;

watch(visible, (ouvert) => {
    if (ouvert) {
        const garantie = props.garantie;
        Object.assign(saisie, {
            type: garantie?.typeGarantie ?? '',
            description: garantie?.description ?? '',
            valeur: garantie?.valeurEstimee == null ? null : Number(garantie.valeurEstimee),
            date: garantie?.dateEvaluation ? lireDate(garantie.dateEvaluation) : null
        });
        aujourdhui.value = jour();
        vider();
    }
});

function verifier() {
    vider();
    if (!(saisie.type ?? '').trim()) {
        erreurs.typeGarantie = 'Le type de garantie est obligatoire.';
    }
    if (!(saisie.valeur > 0)) {
        erreurs.valeurEstimee = 'La valeur estimée doit être plus grande que zéro.';
    }
    if (!saisie.date) {
        erreurs.dateEvaluation = 'La date d’évaluation est obligatoire.';
    }
    return Object.keys(erreurs).length === 0;
}

async function enregistrer() {
    if (!verifier()) {
        return;
    }
    const description = (saisie.description ?? '').trim();
    const corps = {
        typeGarantie: saisie.type.trim(),
        description: description || null,
        valeurEstimee: saisie.valeur,
        dateEvaluation: iso(saisie.date),
        pret: { idPret: props.idPret }
    };
    const reussi = await envoyer(() => (modification.value ? http.put(`/garanties/${props.garantie.idGarantie}`, corps) : http.post('/garanties', corps)));
    if (reussi) {
        visible.value = false;
        emit('enregistree');
    } else if (erreurs.pret) {
        emit('perimee');
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal :header="modification ? 'Modifier la garantie' : 'Ajouter une garantie'" class="w-full max-w-lg mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-garantie" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="enregistrer">
            <!-- Le prêt n'est pas un champ de la fenêtre : son refus s'affiche en haut -->
            <Message v-if="erreurs.pret || message" severity="error" icon="pi pi-exclamation-circle">{{ erreurs.pret || message }}</Message>
            <Champ id="type-garantie" libelle="Type de garantie" :erreur="erreurs.typeGarantie" aide="Un type proposé, ou un autre écrit en toutes lettres." obligatoire>
                <InputText id="type-garantie" v-model="saisie.type" list="types-garantie" maxlength="255" autocomplete="off" :invalid="!!erreurs.typeGarantie" fluid />
                <datalist id="types-garantie">
                    <option v-for="type in types" :key="type" :value="type" />
                </datalist>
            </Champ>
            <Champ id="description-garantie" libelle="Description" :erreur="erreurs.description" aide="Facultative : le bien, son titre ou sa référence.">
                <Textarea id="description-garantie" v-model="saisie.description" rows="2" maxlength="255" auto-resize :invalid="!!erreurs.description" fluid />
            </Champ>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Champ id="valeur-garantie" libelle="Valeur estimée" :erreur="erreurs.valeurEstimee" obligatoire>
                    <InputNumber v-model="saisie.valeur" input-id="valeur-garantie" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.valeurEstimee" fluid />
                </Champ>
                <Champ id="date-garantie" libelle="Date d’évaluation" :erreur="erreurs.dateEvaluation" aide="Aujourd’hui au plus tard." obligatoire>
                    <!-- Choisie dans le calendrier, bornée à aujourd'hui : une date tapée hors des bornes serait ignorée sans un mot -->
                    <DatePicker v-model="saisie.date" input-id="date-garantie" :max-date="aujourdhui" :manual-input="false" date-format="dd/mm/yy" placeholder="JJ/MM/AAAA" show-icon icon-display="input" :invalid="!!erreurs.dateEvaluation" fluid />
                </Champ>
            </div>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-garantie" label="Enregistrer la garantie" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
