<script setup>
import Champ from '@/components/Champ.vue';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { ref, watch } from 'vue';

/**
 * Nouveau mot de passe pour un client qui a oublié le sien (POST /api/clients/{id}/mot-de-passe), réservé à
 * l'administrateur. Le client le change ensuite lui-même depuis son espace.
 */
const props = defineProps({ client: { type: Object, required: true } });
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['enregistre']);

const { occupe, erreurs, message, envoyer, vider } = useFormulaire();
const motDePasse = ref('');

watch(visible, (ouvert) => {
    if (ouvert) {
        motDePasse.value = '';
        vider();
    }
});
watch(motDePasse, () => delete erreurs.nouveauMotDePasse);

async function enregistrer() {
    vider();
    if (!motDePasse.value) {
        erreurs.nouveauMotDePasse = 'Saisissez le nouveau mot de passe.';
        return;
    }
    const reussi = await envoyer(() => http.post(`/clients/${props.client.idClient}/mot-de-passe`, { nouveauMotDePasse: motDePasse.value }));
    if (reussi) {
        motDePasse.value = '';
        visible.value = false;
        emit('enregistre');
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Nouveau mot de passe" class="w-full max-w-lg mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-mot-de-passe" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="enregistrer">
            <p>
                Pour <strong>{{ client.nomComplet }}</strong
                >, qui a oublié le sien. Communiquez-le-lui de vive voix : il pourra le changer depuis son espace.
            </p>
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Champ id="mot-de-passe-client" libelle="Nouveau mot de passe" :erreur="erreurs.nouveauMotDePasse" aide="Au moins 8 caractères, dont une lettre et un chiffre." obligatoire>
                <Password input-id="mot-de-passe-client" v-model="motDePasse" :feedback="false" toggle-mask :invalid="!!erreurs.nouveauMotDePasse" :input-props="{ autocomplete: 'new-password' }" fluid />
            </Champ>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-mot-de-passe" label="Enregistrer le mot de passe" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
