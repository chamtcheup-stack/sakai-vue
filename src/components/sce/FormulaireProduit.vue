<script setup>
import Champ from '@/components/Champ.vue';
import { cleType } from '@/service/documents';
import { TYPES_PIECES_CLIENT } from '@/service/espaceClient';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { computed, reactive, watch } from 'vue';

/**
 * Ajouter ou modifier un produit de prêt (Engagements, droit GERER_PRODUITS, 2026-12-18) : ses conditions, et les pièces
 * exigées pour accorder un prêt de ce produit, choisies parmi les types proposés au client ou écrites. POST
 * /api/produits-pret pour un nouveau produit, PUT /api/produits-pret/{id} pour une modification (le produit entier est
 * renvoyé) : le serveur contrôle tout, et chaque erreur s'affiche sous son champ.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({
    produit: { type: Object, default: null } // le produit du serveur (avec idProduit) à modifier, ou null pour un nouveau
});
const emit = defineEmits(['enregistre']);

const saisie = reactive({ nomProduit: '', tauxInteret: null, dureeMinMois: null, dureeMaxMois: null, montantMin: null, montantMax: null, pieces: [], autre: '' });
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { nomProduit: 'nomProduit', tauxInteret: 'tauxInteret', dureeMinMois: 'dureeMinMois', dureeMaxMois: 'dureeMaxMois', montantMin: 'montantMin', montantMax: 'montantMax', pieces: 'piecesExigees' });

const modification = computed(() => !!props.produit?.idProduit);
// Les pièces écrites, qui ne sont pas parmi les types proposés
const autres = computed(() => saisie.pieces.filter((piece) => !TYPES_PIECES_CLIENT.some((type) => cleType(type) === cleType(piece))));
const nombre = (valeur) => (valeur === null || valeur === undefined ? null : Number(valeur));

watch(visible, (ouvert) => {
    if (ouvert) {
        vider();
        const produit = props.produit;
        Object.assign(saisie, {
            nomProduit: produit?.nomProduit ?? '',
            tauxInteret: nombre(produit?.tauxInteret),
            dureeMinMois: produit?.dureeMinMois ?? null,
            dureeMaxMois: produit?.dureeMaxMois ?? null,
            montantMin: nombre(produit?.montantMin),
            montantMax: nombre(produit?.montantMax),
            pieces: [...(produit?.piecesExigees ?? [])],
            autre: ''
        });
    }
});

function ajouterAutre() {
    const type = saisie.autre.trim();
    if (type && !saisie.pieces.some((piece) => cleType(piece) === cleType(type))) {
        saisie.pieces = [...saisie.pieces, type];
    }
    saisie.autre = '';
}

function retirer(type) {
    saisie.pieces = saisie.pieces.filter((piece) => piece !== type);
}

async function enregistrer() {
    const corps = {
        nomProduit: saisie.nomProduit.trim(),
        typeProduit: props.produit?.typeProduit ?? null,
        tauxInteret: saisie.tauxInteret,
        dureeMinMois: saisie.dureeMinMois,
        dureeMaxMois: saisie.dureeMaxMois,
        montantMin: saisie.montantMin,
        montantMax: saisie.montantMax,
        piecesExigees: saisie.pieces
    };
    let produit = null;
    const ok = await envoyer(async () => {
        produit = (await (modification.value ? http.put(`/produits-pret/${props.produit.idProduit}`, corps) : http.post('/produits-pret', corps))).data;
    });
    if (ok) {
        visible.value = false;
        emit('enregistre', produit);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal :header="modification ? 'Modifier le produit' : 'Ajouter un produit'" class="w-full max-w-2xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-produit" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="enregistrer">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Champ id="nom-produit" libelle="Nom du produit" :erreur="erreurs.nomProduit" obligatoire>
                <InputText id="nom-produit" v-model="saisie.nomProduit" maxlength="255" autocomplete="off" :invalid="!!erreurs.nomProduit" fluid />
            </Champ>
            <Champ id="taux-produit" libelle="Taux annuel" :erreur="erreurs.tauxInteret" aide="Le taux d’intérêt annuel, en %. Un prêt garde le taux du jour de son octroi." obligatoire>
                <InputNumber v-model="saisie.tauxInteret" input-id="taux-produit" :min="0" :max="100" :max-fraction-digits="2" locale="fr-FR" suffix=" %" :invalid="!!erreurs.tauxInteret" fluid />
            </Champ>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Champ id="duree-min-produit" libelle="Durée minimale" :erreur="erreurs.dureeMinMois" obligatoire>
                    <InputNumber v-model="saisie.dureeMinMois" input-id="duree-min-produit" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" mois" :invalid="!!erreurs.dureeMinMois" fluid />
                </Champ>
                <Champ id="duree-max-produit" libelle="Durée maximale" :erreur="erreurs.dureeMaxMois" obligatoire>
                    <InputNumber v-model="saisie.dureeMaxMois" input-id="duree-max-produit" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" mois" :invalid="!!erreurs.dureeMaxMois" fluid />
                </Champ>
                <Champ id="montant-min-produit" libelle="Montant minimal" :erreur="erreurs.montantMin" obligatoire>
                    <InputNumber v-model="saisie.montantMin" input-id="montant-min-produit" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.montantMin" fluid />
                </Champ>
                <Champ id="montant-max-produit" libelle="Montant maximal" :erreur="erreurs.montantMax" obligatoire>
                    <InputNumber v-model="saisie.montantMax" input-id="montant-max-produit" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.montantMax" fluid />
                </Champ>
            </div>
            <fieldset class="flex flex-col gap-3 border-0 p-0 m-0" :aria-describedby="erreurs.piecesExigees ? 'pieces-produit-erreur' : undefined">
                <legend class="font-medium mb-1">Pièces exigées pour accorder un prêt</legend>
                <p class="m-0 text-sm text-muted-color">Une demande n’est éligible que si chacune est validée et non expirée. Aucune pièce cochée : rien n’est exigé.</p>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div v-for="(type, i) in TYPES_PIECES_CLIENT" :key="type" class="flex items-center gap-2">
                        <Checkbox v-model="saisie.pieces" :input-id="`piece-produit-${i}`" :value="type" />
                        <label :for="`piece-produit-${i}`">{{ type }}</label>
                    </div>
                </div>
                <ul v-if="autres.length" class="flex flex-col gap-2 m-0 p-0 list-none">
                    <li v-for="type in autres" :key="type" class="flex flex-wrap items-center gap-2">
                        <span class="break-words">{{ type }}</span>
                        <Button icon="pi pi-times" text rounded size="small" severity="secondary" :aria-label="`Retirer ${type}`" @click="retirer(type)" />
                    </li>
                </ul>
                <div class="flex flex-wrap items-end gap-2">
                    <div class="flex flex-col gap-2 grow">
                        <label for="autre-piece">Une autre pièce</label>
                        <InputText id="autre-piece" v-model="saisie.autre" maxlength="255" autocomplete="off" @keydown.enter.prevent="ajouterAutre" />
                    </div>
                    <Button label="Ajouter cette pièce" icon="pi pi-plus" outlined :disabled="!saisie.autre.trim()" @click="ajouterAutre" />
                </div>
                <small v-if="erreurs.piecesExigees" id="pieces-produit-erreur" class="champ-erreur"><i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ erreurs.piecesExigees }}</small>
            </fieldset>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-produit" label="Enregistrer" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
