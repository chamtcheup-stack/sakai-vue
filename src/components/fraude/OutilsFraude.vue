<script setup>
import Champ from '@/components/Champ.vue';
import { nombre } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { ref, watch } from 'vue';

/**
 * Les outils du Secrétariat : analyser une opération à la demande (POST /api/fraude/analyser/{id} : 200 avec l'alerte
 * créée, 204 sans alerte), et rattraper les opérations des dernières minutes après une panne (POST
 * /api/fraude/rattrapage?minutes=, au plus 7 jours).
 */
const emit = defineEmits(['alerte', 'rattrapage']);

const pluriel = (n, un, plusieurs) => `${nombre(n)} ${n > 1 ? plusieurs : un}`;

// ----- Analyse d'une opération -----
const numeroOperation = ref('');
const resultatAnalyse = ref('');
const { occupe: occupeAnalyse, erreurs: erreursAnalyse, message: messageAnalyse, envoyer: envoyerAnalyse, vider: viderAnalyse } = useFormulaire();
watch(numeroOperation, () => delete erreursAnalyse.idTransaction);

async function analyser() {
    viderAnalyse();
    resultatAnalyse.value = '';
    const texte = String(numeroOperation.value ?? '').trim();
    const id = Number(texte);
    if (!/^\d+$/.test(texte) || id <= 0) {
        erreursAnalyse.idTransaction = 'Saisissez le numéro de l’opération : un nombre entier, comme 104.';
        return;
    }
    let reponse = null;
    const reussi = await envoyerAnalyse(async () => {
        reponse = await http.post(`/fraude/analyser/${id}`);
    });
    if (!reussi) {
        return;
    }
    if (reponse.data?.idAlerte) {
        resultatAnalyse.value = `Alerte n° ${reponse.data.idAlerte} créée pour l’opération n° ${id}.`;
        emit('alerte', reponse.data);
    } else {
        resultatAnalyse.value = `Aucune nouvelle alerte pour l’opération n° ${id} : elle paraît normale, ou elle a déjà son alerte.`;
    }
}

// ----- Rattrapage après une panne -----
const minutes = ref(60);
const resultatRattrapage = ref('');
const { occupe: occupeRattrapage, erreurs: erreursRattrapage, message: messageRattrapage, envoyer: envoyerRattrapage, vider: viderRattrapage } = useFormulaire();
watch(minutes, () => delete erreursRattrapage.minutes);

async function rattraper() {
    viderRattrapage();
    resultatRattrapage.value = '';
    if (!(minutes.value >= 1)) {
        erreursRattrapage.minutes = 'Saisissez une durée d’au moins 1 minute.';
        return;
    }
    let resultat = null;
    const reussi = await envoyerRattrapage(async () => {
        resultat = (await http.post('/fraude/rattrapage', null, { params: { minutes: minutes.value } })).data;
    });
    if (reussi) {
        resultatRattrapage.value = `${pluriel(resultat?.transactionsAnalysees ?? 0, 'opération analysée', 'opérations analysées')}, ${pluriel(resultat?.alertesCreees ?? 0, 'alerte créée', 'alertes créées')}.`;
        emit('rattrapage');
    }
}
</script>

<template>
    <section id="outils-fraude" class="card flex flex-col gap-5" aria-labelledby="titre-outils-fraude">
        <div class="flex flex-col gap-1">
            <h2 id="titre-outils-fraude" class="titre-section">Outils</h2>
            <p class="text-muted-color">Pour une démonstration, ou après une panne du Fraud Watcher.</p>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form id="formulaire-analyse" class="flex flex-col gap-3" novalidate @submit.prevent="analyser">
                <Champ id="operation-analyse" libelle="Analyser une opération" :erreur="erreursAnalyse.idTransaction" aide="Son numéro figure au guichet et sur le relevé.">
                    <InputText id="operation-analyse" v-model="numeroOperation" inputmode="numeric" autocomplete="off" placeholder="Numéro de l’opération" :invalid="!!erreursAnalyse.idTransaction" fluid />
                </Champ>
                <div>
                    <Button type="submit" label="Analyser" icon="pi pi-search" outlined :loading="occupeAnalyse" />
                </div>
                <Message v-if="messageAnalyse" severity="error" icon="pi pi-exclamation-circle">{{ messageAnalyse }}</Message>
                <Message v-if="resultatAnalyse" severity="info" icon="pi pi-info-circle">{{ resultatAnalyse }}</Message>
            </form>
            <form id="formulaire-rattrapage" class="flex flex-col gap-3" novalidate @submit.prevent="rattraper">
                <Champ id="minutes-rattrapage" libelle="Rattraper les opérations des dernières minutes" :erreur="erreursRattrapage.minutes" aide="Après une panne : au plus 7 jours (10 080 minutes).">
                    <InputNumber v-model="minutes" input-id="minutes-rattrapage" :min="1" :max="10080" :use-grouping="false" suffix=" min" :invalid="!!erreursRattrapage.minutes" fluid />
                </Champ>
                <div>
                    <Button type="submit" label="Lancer le rattrapage" icon="pi pi-replay" outlined :loading="occupeRattrapage" />
                </div>
                <Message v-if="messageRattrapage" severity="error" icon="pi pi-exclamation-circle">{{ messageRattrapage }}</Message>
                <Message v-if="resultatRattrapage" severity="info" icon="pi pi-info-circle">{{ resultatRattrapage }}</Message>
            </form>
        </div>
    </section>
</template>
