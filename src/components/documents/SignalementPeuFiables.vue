<script setup>
import { ErreurApi } from '@/service/erreurs';
import { decimal } from '@/service/format';
import { http } from '@/service/http';
import { useToast } from 'primevue/usetoast';
import { ref } from 'vue';

/**
 * Signale aux alertes techniques les documents lus avec une confiance inférieure au seuil
 * (POST /api/dashboard/alertes/detecter-anomalies, droit DETECTER_ANOMALIES). Partagé par la Supervision et la page
 * Documents ; le parent décide de l'afficher selon les droits.
 */
defineProps({
    aide: { type: String, default: '' } // une phrase sous le titre
});
const emit = defineEmits(['signale']);

const toast = useToast();
const detection = ref(false);
const seuil = ref(60);
const resultat = ref(null);

async function detecter() {
    detection.value = true;
    try {
        resultat.value = (await http.post('/dashboard/alertes/detecter-anomalies', null, { params: { seuil: seuil.value } })).data;
        emit('signale', resultat.value);
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        toast.add({ severity: 'error', summary: 'Action impossible', detail: erreur.message, life: 8000 });
    } finally {
        detection.value = false;
    }
}
</script>

<template>
    <form class="flex flex-col gap-3" @submit.prevent="detecter">
        <h3>Documents peu fiables</h3>
        <p v-if="aide" class="text-sm text-muted-color">{{ aide }}</p>
        <label for="seuil" class="text-sm">Signaler les documents lus avec une confiance inférieure à (sur 100)</label>
        <div class="flex gap-2">
            <!-- Largeur sur un cadre : le champ de PrimeVue ignore celle qu'on lui donne directement -->
            <div class="w-32 flex-none">
                <InputNumber v-model="seuil" input-id="seuil" :min="0" :max="100" :max-fraction-digits="1" show-buttons fluid />
            </div>
            <Button type="submit" label="Chercher" icon="pi pi-search" severity="secondary" outlined :loading="detection" />
        </div>
        <p v-if="resultat" class="text-sm" aria-live="polite">{{ resultat.documentsAnalyses }} document(s) analysé(s), {{ resultat.suspects.length }} sous le seuil, {{ resultat.nouvellesAlertes }} nouvelle(s) alerte(s).</p>
        <ul v-if="resultat?.suspects.length" class="m-0 pl-5 text-sm">
            <li v-for="doc in resultat.suspects.slice(0, 10)" :key="doc.idDocument">{{ doc.nomFichier }} · confiance {{ decimal(doc.scoreConfiance) }}</li>
        </ul>
    </form>
</template>
