<script setup>
import Champ from '@/components/Champ.vue';
import RefusService from '@/components/modeles/RefusService.vue';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { corpsEntrainement, DELAI_ENTRAINEMENT, verifierEntrainement } from '@/service/modeles';
import { reactive, watch } from 'vue';

/**
 * Entraîner un modèle (POST /fraude/ml/entrainer). La période et la maturité sont vides au départ : le service prend
 * alors ses propres réglages, que la page ne peut pas lire, et le corps ne les porte pas. L'entraînement répond quand il
 * est fini (la fiche du candidat) : la fenêtre reste ouverte jusque-là, et le navigateur attend 320 secondes, plus que
 * le serveur (300), pour que sa réponse arrive toujours.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['entraine']);

const TYPES = [
    { valeur: 'ANOMALIE', libelle: 'Détecteur d’anomalies', aide: 'Apprend le comportement normal des clients ; n’a pas besoin de fraudes confirmées.' },
    { valeur: 'SUPERVISE', libelle: 'Modèle supervisé', aide: 'Apprend des alertes décidées : fraudes confirmées et fausses alertes (30 fraudes confirmées au moins, sauf réglage contraire du service).' }
];

const VIDE = { typeModele: null, joursHistorique: null, maturiteJours: null };
const saisie = reactive({ ...VIDE });
const { occupe, erreurs, message, problemes, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { typeModele: 'typeModele', joursHistorique: 'joursHistorique', maturiteJours: 'maturiteJours' });

// Chaque ouverture repart de zéro
watch(visible, (ouverte) => {
    if (ouverte) {
        Object.assign(saisie, VIDE);
        vider();
    }
});

async function lancer() {
    const locales = verifierEntrainement(saisie);
    if (Object.keys(locales).length > 0) {
        vider();
        Object.assign(erreurs, locales);
        return;
    }
    let fiche = null;
    const ok = await envoyer(async () => {
        fiche = (await http.post('/fraude/ml/entrainer', corpsEntrainement(saisie), { timeout: DELAI_ENTRAINEMENT })).data;
    });
    if (ok) {
        visible.value = false;
        emit('entraine', fiche);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Entraîner un modèle" class="w-full max-w-xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-entrainement" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="lancer">
            <p class="text-muted-color m-0">Le nouveau modèle est un candidat : il ne note rien tant qu’un autre administrateur ne l’a pas activé.</p>
            <RefusService :message="message" :problemes="problemes" />

            <fieldset class="flex flex-col gap-3 border-0 p-0 m-0" :aria-describedby="erreurs.typeModele ? 'type-modele-erreur' : undefined">
                <legend class="font-medium mb-2">Type de modèle<span class="text-primary" aria-hidden="true"> *</span></legend>
                <div v-for="t in TYPES" :key="t.valeur" class="flex items-start gap-3">
                    <RadioButton v-model="saisie.typeModele" :input-id="`type-${t.valeur}`" name="type-modele" :value="t.valeur" :disabled="occupe" :invalid="!!erreurs.typeModele" class="mt-1" />
                    <label :for="`type-${t.valeur}`" class="flex flex-col gap-1">
                        <span class="font-medium">{{ t.libelle }}</span>
                        <span class="text-sm text-muted-color">{{ t.aide }}</span>
                    </label>
                </div>
                <small v-if="erreurs.typeModele" id="type-modele-erreur" class="champ-erreur" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ erreurs.typeModele }}</small>
            </fieldset>

            <Champ id="jours-historique" libelle="Jours d’historique" :erreur="erreurs.joursHistorique" aide="Vide : le service prend son propre réglage (365 jours sauf réglage contraire). Sinon, de 30 à 3650 jours.">
                <InputNumber v-model="saisie.joursHistorique" input-id="jours-historique" :use-grouping="false" :max-fraction-digits="0" suffix=" jours" placeholder="Réglage du service" :disabled="occupe" :invalid="!!erreurs.joursHistorique" fluid />
            </Champ>

            <Champ
                v-if="saisie.typeModele === 'SUPERVISE'"
                id="maturite-jours"
                libelle="Maturité"
                :erreur="erreurs.maturiteJours"
                aide="Vide : le réglage du service (30 jours sauf réglage contraire). Sinon, de 0 à 365 jours. Une opération sans alerte plus récente que ce délai est écartée : une fraude peut encore y être découverte."
            >
                <InputNumber v-model="saisie.maturiteJours" input-id="maturite-jours" :use-grouping="false" :max-fraction-digits="0" suffix=" jours" placeholder="Réglage du service" :disabled="occupe" :invalid="!!erreurs.maturiteJours" fluid />
            </Champ>

            <Message v-if="occupe" severity="info" icon="pi pi-spin pi-spinner">Entraînement en cours… Il peut durer quelques minutes ; la fenêtre se fermera d’elle-même.</Message>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-entrainement" :label="occupe ? 'Entraînement en cours…' : 'Lancer l’entraînement'" icon="pi pi-play" :loading="occupe" />
        </template>
    </Dialog>
</template>
