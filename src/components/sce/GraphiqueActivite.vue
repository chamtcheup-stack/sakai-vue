<script setup>
import { montant, nombre } from '@/service/format';
import { computed, ref } from 'vue';

/**
 * Un graphique du classeur d'analyses (GET /api/analyses/indicateurs), dessiné avec Chart.js.
 * Règles suivies : barres fines (24 px au plus, coin arrondi côté valeur), lignes de 2 px, une seule échelle, grille
 * discrète, légende dès deux séries, couleurs des séries dans un ordre fixe (jamais une couleur d'état), infobulle au
 * survol, et une vue en tableau pour qui ne lit pas le dessin. Les « secteurs » du classeur deviennent des barres
 * horizontales triées : des parts proches se comparent mal sur un camembert.
 */
const props = defineProps({
    graphique: { type: Object, required: true } // { titre, type: BARRES | LIGNES | SECTEURS, categories, series: [{ nom, valeurs }] }
});

const SERIES = ['#257de0', '#f47230']; // --sce-serie-1, --sce-serie-2 (sce.css) ; le serveur ne donne jamais plus de 2 séries
const ENCRE = '#191919';
const ENCRE_SECONDAIRE = '#666666';
const GRILLE = '#e7e7e7';
const AXE = '#c2c2c2';
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });

const tableau = ref(false);

const enMontant = computed(() => /FCFA|montant/i.test([props.graphique.titre, ...props.graphique.series.map((s) => s.nom)].join(' ')));
const ecrire = (valeur) => (enMontant.value ? montant(valeur) : nombre(valeur));

// Secteurs : barres horizontales, de la plus grande à la plus petite ; sinon l'ordre du serveur (mois, tranches, heures)
const lignes = computed(() => {
    const { categories, series } = props.graphique;
    const liste = categories.map((categorie, i) => ({ categorie, valeurs: series.map((s) => s.valeurs[i]) }));
    return props.graphique.type === 'SECTEURS' ? [...liste].sort((a, b) => (b.valeurs[0] ?? 0) - (a.valeurs[0] ?? 0)) : liste;
});

const ligne = computed(() => props.graphique.type === 'LIGNES');
const horizontal = computed(() => props.graphique.type === 'SECTEURS' || Math.max(0, ...props.graphique.categories.map((c) => String(c).length)) > 14);
const hauteur = computed(() => (horizontal.value ? Math.max(12, lignes.value.length * 2.25 + 4) : 18));

const donnees = computed(() => ({
    labels: lignes.value.map((l) => l.categorie),
    datasets: props.graphique.series.map((serie, i) => ({
        label: serie.nom,
        data: lignes.value.map((l) => l.valeurs[i]),
        backgroundColor: SERIES[i],
        borderColor: SERIES[i],
        ...(ligne.value
            ? { type: 'line', borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, pointHitRadius: 12, tension: 0, fill: false, spanGaps: false }
            : { borderWidth: 0, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 24, barPercentage: 0.9, categoryPercentage: 0.7 })
    }))
}));

const options = computed(() => {
    const axeValeurs = {
        beginAtZero: true,
        grid: { color: GRILLE, borderColor: AXE, drawTicks: false },
        ticks: { color: ENCRE_SECONDAIRE, padding: 8, callback: (valeur) => compact.format(valeur) }
    };
    const axeCategories = { grid: { display: false, borderColor: AXE }, ticks: { color: ENCRE_SECONDAIRE, autoSkip: true, maxRotation: 0 } };
    return {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: horizontal.value ? 'y' : 'x',
        animation: false,
        interaction: { mode: 'index', intersect: false, axis: horizontal.value ? 'y' : 'x' },
        scales: horizontal.value ? { x: axeValeurs, y: axeCategories } : { x: axeCategories, y: axeValeurs },
        plugins: {
            legend: {
                display: props.graphique.series.length > 1,
                position: 'top',
                align: 'start',
                labels: { color: ENCRE, boxWidth: 12, boxHeight: 12, usePointStyle: false }
            },
            tooltip: {
                backgroundColor: '#ffffff',
                titleColor: ENCRE,
                bodyColor: ENCRE,
                borderColor: AXE,
                borderWidth: 1,
                padding: 10,
                callbacks: { label: (contexte) => ` ${contexte.dataset.label} : ${ecrire(contexte.raw)}` }
            }
        }
    };
});
</script>

<template>
    <figure class="graphique">
        <figcaption class="graphique-entete">
            <h4>{{ graphique.titre }}</h4>
            <Button :label="tableau ? 'Voir le graphique' : 'Voir le tableau'" :icon="tableau ? 'pi pi-chart-bar' : 'pi pi-table'" text size="small" @click="tableau = !tableau" />
        </figcaption>

        <div v-if="!tableau" :style="{ height: `${hauteur}rem` }">
            <Chart :type="ligne ? 'line' : 'bar'" :data="donnees" :options="options" :canvas-props="{ role: 'img', 'aria-label': `${graphique.titre} (vue en tableau disponible)` }" class="h-full" />
        </div>

        <div v-else class="tableau-defilant">
            <table class="graphique-tableau">
                <thead>
                    <tr>
                        <th scope="col"></th>
                        <th v-for="serie in graphique.series" :key="serie.nom" scope="col">{{ serie.nom }}</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="l in lignes" :key="l.categorie">
                        <th scope="row">{{ l.categorie }}</th>
                        <td v-for="(valeur, i) in l.valeurs" :key="i">{{ ecrire(valeur) }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </figure>
</template>

<style scoped>
.graphique {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
    margin: 0;
    padding: 1rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.graphique-entete {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
}

.graphique-entete h4 {
    margin: 0;
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--sce-encre);
}

.graphique-tableau {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
}

.graphique-tableau th,
.graphique-tableau td {
    padding: 0.35rem 0.5rem;
    border-bottom: 1px solid var(--sce-grille);
    text-align: left;
    font-weight: 400;
}

.graphique-tableau thead th {
    color: var(--sce-encre-secondaire);
    font-weight: 500;
}

.graphique-tableau td,
.graphique-tableau thead th:not(:first-child) {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}
</style>
