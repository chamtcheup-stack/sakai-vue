<script setup>
import Champ from '@/components/Champ.vue';
import { enregistrerTexte, lireTexte, TEXTE_MAX, TITRE_MAX, verifierTexte } from '@/service/assistant';
import { ErreurApi } from '@/service/erreurs';
import { nombre } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { computed, reactive, ref, watch } from 'vue';

// La fenêtre « Ajouter un texte » (idTexte null) ou « Modifier le texte » : le contenu est relu à chaque ouverture
const props = defineProps({ idTexte: { type: Number, default: null } });
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['enregistre']);

const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
const saisie = reactive({ titre: '', texte: '' });
suivre(saisie, { titre: 'titre', texte: 'texte' });

const chargement = ref(false);
const erreurChargement = ref('');
const creation = computed(() => props.idTexte === null);
// Pas de maxlength sur le texte : un texte collé trop long serait coupé sans bruit ; il est signalé à la place
const tropLong = computed(() => saisie.texte.length > TEXTE_MAX);
let lecture = 0;

watch(visible, async (ouvert) => {
    if (!ouvert) {
        return;
    }
    const demande = ++lecture;
    Object.assign(saisie, { titre: '', texte: '' });
    vider();
    erreurChargement.value = '';
    if (creation.value) {
        return;
    }
    chargement.value = true;
    try {
        const texte = await lireTexte(props.idTexte);
        if (demande === lecture) {
            Object.assign(saisie, { titre: texte.titre, texte: texte.texte });
        }
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        if (demande === lecture) {
            erreurChargement.value = erreur.message;
        }
    } finally {
        if (demande === lecture) {
            chargement.value = false;
        }
    }
});

async function enregistrer() {
    vider();
    Object.assign(erreurs, verifierTexte(saisie));
    if (Object.keys(erreurs).length > 0) {
        return;
    }
    const id = props.idTexte;
    let resume = null;
    const reussi = await envoyer(async () => {
        resume = await enregistrerTexte(id, { titre: saisie.titre.trim(), texte: saisie.texte.trim() });
    });
    if (reussi) {
        visible.value = false;
        emit('enregistre', { resume, creation: id === null });
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal :header="creation ? 'Ajouter un texte' : 'Modifier le texte'" class="w-full max-w-3xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-texte" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="enregistrer">
            <Message v-if="message || erreurChargement" severity="error" icon="pi pi-exclamation-circle">{{ message || erreurChargement }}</Message>
            <p v-if="chargement" class="text-muted-color m-0">Chargement du texte…</p>
            <template v-else-if="!erreurChargement">
                <Champ id="titre-texte" libelle="Titre" :erreur="erreurs.titre" obligatoire>
                    <InputText id="titre-texte" v-model="saisie.titre" :maxlength="TITRE_MAX" autocomplete="off" :invalid="!!erreurs.titre" fluid />
                </Champ>
                <Champ id="contenu-texte" libelle="Texte" :erreur="erreurs.texte" aide="Ce texte part chez Amazon Bedrock pour être analysé." obligatoire>
                    <Textarea id="contenu-texte" v-model="saisie.texte" rows="14" :invalid="!!erreurs.texte || tropLong" fluid />
                    <small id="contenu-texte-compteur" class="self-end" :class="tropLong ? 'champ-erreur' : 'champ-aide'">{{ nombre(saisie.texte.length) }} / {{ nombre(TEXTE_MAX) }} caractères</small>
                </Champ>
            </template>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-texte" :label="occupe ? 'Analyse du texte…' : creation ? 'Ajouter le texte' : 'Enregistrer'" icon="pi pi-check" :loading="occupe" :disabled="occupe || chargement || !!erreurChargement" />
        </template>
    </Dialog>
</template>
