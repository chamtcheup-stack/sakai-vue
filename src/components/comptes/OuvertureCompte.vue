<script setup>
import Champ from '@/components/Champ.vue';
import ChoixClient from '@/components/ChoixClient.vue';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { TYPES_COMPTE } from '@/service/libelles';
import { reactive, watch } from 'vue';

/**
 * Ouverture d'un compte par les Finances (POST /api/comptes). Le serveur attribue le numéro et ouvre le compte actif,
 * daté du jour ; l'argent apporté devient une opération « Dépôt » du relevé. Le titulaire peut être déjà choisi : celui
 * des comptes affichés (/comptes?client=).
 */
const props = defineProps({ client: { type: Object, default: null } });
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['enregistre']);

const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
const saisie = reactive({ titulaire: null, typeCompte: 'Courant', devise: 'XAF', depot: null });
suivre(saisie, { titulaire: 'client', typeCompte: 'typeCompte', devise: 'devise', depot: 'solde' });

watch(visible, (ouvert) => {
    if (ouvert) {
        Object.assign(saisie, { titulaire: props.client?.idClient ? props.client : null, typeCompte: 'Courant', devise: 'XAF', depot: null });
        vider();
    }
});

// Le modèle du choix est le texte tapé tant qu'aucun client n'est choisi
const titulaireChoisi = () => (saisie.titulaire && typeof saisie.titulaire === 'object' && saisie.titulaire.idClient ? saisie.titulaire : null);

async function ouvrir() {
    vider();
    if (!titulaireChoisi()) {
        erreurs.client = 'Choisissez le titulaire du compte.';
        return;
    }
    const corps = {
        client: { idClient: titulaireChoisi().idClient },
        typeCompte: saisie.typeCompte,
        devise: (saisie.devise ?? '').trim().toUpperCase() || 'XAF',
        solde: saisie.depot ?? 0
    };
    let ouvert = null;
    const reussi = await envoyer(async () => {
        ouvert = (await http.post('/comptes', corps)).data;
    });
    if (reussi) {
        visible.value = false;
        emit('enregistre', ouvert);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Ouvrir un compte" class="w-full max-w-xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-ouverture" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="ouvrir">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Champ id="titulaire-compte" libelle="Titulaire" :erreur="erreurs.client" obligatoire>
                <ChoixClient v-model="saisie.titulaire" input-id="titulaire-compte" :invalid="!!erreurs.client" />
            </Champ>
            <Champ id="type-ouverture" libelle="Type de compte" :erreur="erreurs.typeCompte">
                <SelectButton v-model="saisie.typeCompte" :options="TYPES_COMPTE" :allow-empty="false" aria-labelledby="type-ouverture-libelle" />
            </Champ>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Champ id="devise-ouverture" libelle="Devise" :erreur="erreurs.devise" aide="XAF : franc CFA.">
                    <InputText id="devise-ouverture" v-model="saisie.devise" maxlength="3" autocomplete="off" :invalid="!!erreurs.devise" fluid />
                </Champ>
                <Champ id="depot-compte" libelle="Dépôt initial" :erreur="erreurs.solde" aide="Facultatif : il s’inscrit au relevé comme un dépôt.">
                    <InputNumber v-model="saisie.depot" input-id="depot-compte" :min="0" :max-fraction-digits="0" locale="fr-FR" :invalid="!!erreurs.solde" fluid />
                </Champ>
            </div>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-ouverture" label="Ouvrir le compte" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
