<script setup>
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, nombre, pourcent } from '@/service/format';
import { http } from '@/service/http';
import { typeModele } from '@/service/libelles';
import { niveauDerive, PERIODES_SURVEILLANCE, troisDecimales } from '@/service/modeles';
import { onMounted, ref, watch } from 'vue';

/**
 * La surveillance des modèles actifs (GET /fraude/ml/surveillance?jours=) : pour chacun, les opérations notées sur la
 * période, l'indice de stabilité (PSI) et la lecture qu'en fait le service, la part d'alertes observée et attendue, et
 * ce que les décisions des analystes disent de ses alertes. Relue à chaque annonce du direct et à chaque relecture de
 * la page (« version »).
 */
const props = defineProps({
    joignable: { type: Boolean, default: true },
    version: { type: Number, default: 0 }
});

const PERIODES = PERIODES_SURVEILLANCE.map((jours) => ({ valeur: jours, libelle: `${jours} jours` }));
const jours = ref(30);
const rapport = ref(null);
const erreur = ref(null);
let numero = 0;

async function lire() {
    if (!props.joignable) {
        return;
    }
    const lecture = ++numero;
    try {
        const { data } = await http.get('/fraude/ml/surveillance', { params: { jours: jours.value } });
        if (lecture === numero) {
            rapport.value = data;
            erreur.value = null;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            rapport.value = null;
            erreur.value = e;
        }
    }
}

watch(jours, lire);
watch(() => props.version, lire);
onMounted(lire);

const absente = (valeur) => valeur === null || valeur === undefined;
const part = (valeur) => (absente(valeur) ? '—' : pourcent(valeur));

function periode(m) {
    return [
        { nom: 'Opérations notées', valeur: nombre(m.nbOperationsNotees) },
        { nom: 'Indice de stabilité', valeur: absente(m.indiceStabilite) ? '—' : troisDecimales(m.indiceStabilite) },
        { nom: 'Part d’alertes observée', valeur: part(m.tauxAlerteObserve) },
        { nom: 'Part d’alertes attendue', valeur: part(m.tauxAlerteAttendu) }
    ];
}

function production(m) {
    const p = m.performanceProduction;
    return [
        { nom: 'Fraudes confirmées', valeur: p ? nombre(p.confirmees) : '—' },
        { nom: 'Fausses alertes', valeur: p ? nombre(p.fauxPositifs) : '—' },
        { nom: 'Part d’alertes justes', valeur: part(p?.precisionObservee) }
    ];
}
</script>

<template>
    <section id="surveillance-modeles" class="card flex flex-col gap-4" aria-labelledby="titre-surveillance">
        <div class="flex flex-wrap items-end justify-between gap-3">
            <div class="flex flex-col gap-1 min-w-0">
                <h2 id="titre-surveillance" class="titre-section m-0">Surveillance des modèles actifs</h2>
                <p class="text-sm text-muted-color m-0">L’indice de stabilité compare les notes récentes à celles de l’entraînement : sous 0,10, stable ; de 0,10 à 0,25, dérive modérée ; au-delà, il faut réentraîner.</p>
            </div>
            <div class="flex flex-col gap-2">
                <span id="periode-surveillance-libelle" class="font-medium">Période</span>
                <SelectButton v-model="jours" :options="PERIODES" option-label="libelle" option-value="valeur" :allow-empty="false" aria-labelledby="periode-surveillance-libelle" :disabled="!joignable" />
            </div>
        </div>

        <p v-if="!joignable" class="text-muted-color m-0">Service injoignable : la surveillance reviendra avec lui.</p>
        <Message v-else-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur.message }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="lire" />
        </Message>
        <Skeleton v-else-if="!rapport" height="8rem" />
        <p v-else-if="rapport.modeles.length === 0" class="text-muted-color m-0">Aucun modèle actif : rien à surveiller.</p>
        <div v-else class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <article v-for="m in rapport.modeles" :key="m.idModele" class="carte-surveillance flex flex-col gap-4">
                <div class="flex flex-col gap-1">
                    <h3 class="text-base font-semibold m-0">{{ typeModele(m.typeModele) }} · modèle n° {{ m.idModele }}</h3>
                    <p v-if="m.dateActivation" class="text-sm text-muted-color m-0">actif depuis le {{ date(m.dateActivation) }}</p>
                </div>
                <!-- La lecture du service : un niveau quand l'indice existe, sinon sa phrase (trop peu d'opérations notées) -->
                <Statut v-if="!absente(m.indiceStabilite)" :niveau="niveauDerive(m.indiceStabilite)" :libelle="m.interpretation" class="self-start" />
                <p v-else class="text-sm m-0">{{ m.interpretation }}</p>
                <div class="flex flex-col gap-2">
                    <h4 class="sous-titre m-0">Sur {{ rapport.periodeJours ?? jours }} jours</h4>
                    <dl class="fiche">
                        <div v-for="l in periode(m)" :key="l.nom">
                            <dt>{{ l.nom }}</dt>
                            <dd>{{ l.valeur }}</dd>
                        </div>
                    </dl>
                </div>
                <div class="flex flex-col gap-2">
                    <h4 class="sous-titre m-0">En production : ses alertes décidées par les analystes</h4>
                    <dl class="fiche">
                        <div v-for="l in production(m)" :key="l.nom">
                            <dt>{{ l.nom }}</dt>
                            <dd>{{ l.valeur }}</dd>
                        </div>
                    </dl>
                </div>
            </article>
        </div>
    </section>
</template>

<style scoped>
.carte-surveillance {
    min-width: 0;
    padding: 1rem 1.25rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.sous-titre {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--sce-encre-secondaire);
}

.fiche {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: 0.75rem 1.25rem;
    margin: 0;
}

.fiche dt {
    font-size: 0.875rem;
    color: var(--sce-encre-secondaire);
}

.fiche dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
}
</style>
