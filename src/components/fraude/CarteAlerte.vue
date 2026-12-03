<script setup>
import Statut from '@/components/Statut.vue';
import { dateHeure, montant } from '@/service/format';
import { niveauRisque, origineDetection, statutAlerte, typeModele } from '@/service/libelles';
import { peut, session } from '@/service/session';
import { computed } from 'vue';

/**
 * Une alerte de fraude ouverte : son niveau et son score, l'opération en cause, le client, les motifs des règles et
 * l'avis du modèle. Le Secrétariat la prend en charge, puis la classe (la décision se confirme dans la console). Le
 * client et le compte mènent à leur fiche, pour qui a le droit de les lire.
 */
const props = defineProps({
    alerte: { type: Object, required: true },
    occupee: { type: Boolean, default: false }
});
const emit = defineEmits(['prendre', 'decider']);

const enRevue = computed(() => props.alerte.statut === 'En revue');
const parMoi = computed(() => props.alerte.idUtilisateurTraitant != null && props.alerte.idUtilisateurTraitant === session.profil?.id);
const analyste = computed(() => {
    if (parMoi.value) {
        return 'vous';
    }
    return props.alerte.nomAnalyste || (props.alerte.idUtilisateurTraitant ? `l’utilisateur n° ${props.alerte.idUtilisateurTraitant}` : 'un analyste');
});

// Les motifs et les raisons arrivent en une phrase, séparés par « ; » (AlerteFraudeService, DecisionHybride)
const enListe = (texte) =>
    (texte ?? '')
        .split(' ; ')
        .map((morceau) => morceau.trim())
        .filter(Boolean);
const motifs = computed(() => enListe(props.alerte.motifs));
const raisonsMl = computed(() => enListe(props.alerte.raisonsMl));
const operation = computed(() => props.alerte.operation);
const risque = computed(() => {
    const niveau = niveauRisque(props.alerte.niveauRisque);
    return { ...niveau, libelle: `Risque ${niveau.libelle.toLowerCase()}` };
});
</script>

<template>
    <article :id="`alerte-${alerte.idAlerte}`" class="carte-alerte" :aria-labelledby="`titre-alerte-${alerte.idAlerte}`">
        <header class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex flex-col gap-1 min-w-0">
                <h3 :id="`titre-alerte-${alerte.idAlerte}`" class="titre-section">Alerte n° {{ alerte.idAlerte }}</h3>
                <p class="text-sm text-muted-color">Créée le {{ dateHeure(alerte.dateCreation) }}</p>
            </div>
            <div class="flex flex-wrap items-center gap-3">
                <Statut v-bind="risque" />
                <span class="score" :aria-label="`Score de risque : ${alerte.scoreRisque} sur 100`">{{ alerte.scoreRisque }}/100</span>
                <Statut v-bind="statutAlerte(alerte.statut)" />
            </div>
        </header>

        <dl class="details">
            <div>
                <dt>Client</dt>
                <dd>
                    <router-link v-if="alerte.idClient && alerte.nomClient && peut('CONSULTER_CLIENTS')" :to="{ path: '/clients', query: { client: alerte.idClient } }">{{ alerte.nomClient }}</router-link>
                    <template v-else>{{ alerte.nomClient || '—' }}</template>
                </dd>
            </div>
            <div>
                <dt>Opération n° {{ alerte.idTransaction }}</dt>
                <dd v-if="operation">
                    <span class="font-semibold">{{ operation.type || 'Opération' }} de {{ montant(operation.montant) }}</span>
                    <small class="block text-muted-color">{{ [dateHeure(operation.date), operation.libelle].filter(Boolean).join(' · ') }}</small>
                </dd>
                <dd v-else>—</dd>
            </div>
            <div>
                <dt>Compte</dt>
                <dd>
                    <router-link v-if="operation?.idCompte && peut('CONSULTER_COMPTES')" :to="{ path: '/comptes', query: { compte: operation.idCompte } }">{{ operation.numeroCompte || `n° ${operation.idCompte}` }}</router-link>
                    <template v-else>{{ operation?.numeroCompte || '—' }}</template>
                </dd>
            </div>
        </dl>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="flex flex-col gap-2">
                <h4 class="sous-titre">Règles{{ alerte.scoreRegles != null ? ` : ${alerte.scoreRegles}/100` : '' }}</h4>
                <ul v-if="motifs.length" class="motifs">
                    <li v-for="motif in motifs" :key="motif">{{ motif }}</li>
                </ul>
                <p v-else class="text-muted-color">Aucun motif.</p>
            </div>
            <div class="flex flex-col gap-2">
                <h4 class="sous-titre">{{ alerte.typeModeleMl ? typeModele(alerte.typeModeleMl) : 'Modèle' }}{{ alerte.scoreMl != null ? ` : ${alerte.scoreMl}/100` : '' }}</h4>
                <ul v-if="raisonsMl.length" class="motifs">
                    <li v-for="raison in raisonsMl" :key="raison">{{ raison }}</li>
                </ul>
                <p v-else class="text-muted-color">{{ alerte.scoreMl != null ? 'Sans explication.' : 'Pas d’avis du modèle pour l’instant.' }}</p>
            </div>
        </div>

        <footer class="flex flex-wrap items-center justify-between gap-3">
            <p class="text-sm text-muted-color">
                Détectée par : {{ origineDetection(alerte.origineDetection) }}<template v-if="enRevue"> · En revue par {{ analyste }}</template>
            </p>
            <div v-if="peut('TRAITER_FRAUDE')" class="flex flex-wrap gap-2">
                <Button v-if="alerte.statut === 'Nouvelle'" label="Prendre en charge" icon="pi pi-user" size="small" :loading="occupee" @click="emit('prendre', alerte)" />
                <template v-else-if="enRevue">
                    <Button label="Fraude confirmée" icon="pi pi-exclamation-triangle" severity="danger" outlined size="small" :disabled="occupee" @click="emit('decider', alerte, 'Confirmée')" />
                    <Button label="Faux positif" icon="pi pi-check" severity="secondary" outlined size="small" :disabled="occupee" @click="emit('decider', alerte, 'Faux positif')" />
                </template>
            </div>
        </footer>
    </article>
</template>

<style scoped>
.carte-alerte {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 1.1rem 1.25rem;
    background: var(--surface-card);
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.score {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.details {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.9rem 1.5rem;
    margin: 0;
}

.details dt,
.sous-titre {
    font-size: 0.875rem;
    font-weight: 400;
    color: var(--sce-encre-secondaire);
    margin: 0;
}

.details dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
}

.motifs {
    margin: 0;
    padding-left: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
}
</style>
