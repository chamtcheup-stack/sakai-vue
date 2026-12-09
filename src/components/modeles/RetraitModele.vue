<script setup>
import Champ from '@/components/Champ.vue';
import RefusService from '@/components/modeles/RefusService.vue';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { verifierMotif } from '@/service/modeles';
import { computed, reactive, watch } from 'vue';

/**
 * Retirer un modèle actif ou rejeter un candidat (POST /fraude/ml/modeles/{id}/retirer), avec un motif de 3 à 1000
 * caractères. Retiré, un modèle pourra être réactivé ; rejeté, un candidat ne revient plus. Qui retire, le serveur le
 * lit dans le jeton.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({ modele: { type: Object, required: true } });
const emit = defineEmits(['retire']);

const rejet = computed(() => props.modele.statut === 'CANDIDAT');
const titre = computed(() => (rejet.value ? 'Rejeter le modèle' : 'Retirer le modèle'));
const effet = computed(() =>
    rejet.value
        ? `Le rejet est définitif : le candidat n° ${props.modele.idModele} ne pourra plus être activé.`
        : `Le modèle n° ${props.modele.idModele} cesse de noter les opérations ; sans autre modèle actif de ce type, les règles décident seules. Plus tard, il pourra être réactivé.`
);

const saisie = reactive({ motif: '' });
const { occupe, erreurs, message, problemes, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { motif: 'motif' });

watch(visible, (ouverte) => {
    if (ouverte) {
        saisie.motif = '';
        vider();
    }
});

async function confirmer() {
    const refus = verifierMotif(saisie.motif);
    if (refus) {
        vider();
        erreurs.motif = refus;
        return;
    }
    let retire = null;
    const ok = await envoyer(async () => {
        retire = (await http.post(`/fraude/ml/modeles/${props.modele.idModele}/retirer`, { motif: saisie.motif.trim() })).data;
    });
    if (ok) {
        visible.value = false;
        emit('retire', retire);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal :header="titre" class="w-full max-w-lg mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-retrait" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="confirmer">
            <p class="m-0">{{ effet }}</p>
            <RefusService :message="message" :problemes="problemes" />
            <Champ id="motif-retrait" :libelle="rejet ? 'Motif du rejet' : 'Motif du retrait'" :erreur="erreurs.motif" aide="De 3 à 1000 caractères : il reste dans le journal du modèle." obligatoire>
                <Textarea id="motif-retrait" v-model="saisie.motif" rows="3" maxlength="1000" auto-resize :disabled="occupe" :invalid="!!erreurs.motif" fluid />
            </Champ>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-retrait" :label="rejet ? 'Confirmer le rejet' : 'Confirmer le retrait'" :icon="rejet ? 'pi pi-times' : 'pi pi-power-off'" severity="danger" :loading="occupe" />
        </template>
    </Dialog>
</template>
