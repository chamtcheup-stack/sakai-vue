<script setup>
import GraphiqueActivite from '@/components/sce/GraphiqueActivite.vue';
import Tuile from '@/components/Tuile.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, dateHeure, montant, valeurIndicateur } from '@/service/format';
import { http } from '@/service/http';
import { etatIndicateur } from '@/service/libelles';
import { computed, onMounted, ref, watch } from 'vue';

/**
 * La SCE : la banque (agences, produits de prêt) pour tout le personnel, puis les chiffres de l'activité sur une période
 * choisie. Les chiffres sont ceux du classeur d'analyses, et chaque rôle ne reçoit que les familles qui le concernent.
 */

// ------------------------------------------------------------------ présentation

const presentation = ref(null);
const erreurPresentation = ref('');

async function chargerPresentation() {
    erreurPresentation.value = '';
    try {
        presentation.value = (await http.get('/sce/presentation')).data;
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        erreurPresentation.value = erreur.message;
    }
}

const villes = computed(() => new Set((presentation.value?.agences ?? []).map((a) => a.ville).filter(Boolean)).size);
const duree = (min, max) => (min && max ? (min === max ? `${min} mois` : `${min} à ${max} mois`) : min ? `dès ${min} mois` : max ? `jusqu’à ${max} mois` : '—');
const fourchette = (min, max) => (min && max ? `${montant(min)} à ${montant(max)}` : min ? `dès ${montant(min)}` : max ? `jusqu’à ${montant(max)}` : '—');
const taux = (valeur) => (valeur === null || valeur === undefined ? '—' : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(valeur)}\u00a0%`);

// ------------------------------------------------------------------ activité

const PERIODES = [
    { libelle: '12 derniers mois', valeur: 'annee' },
    { libelle: 'Depuis le 1er janvier', valeur: 'exercice' },
    { libelle: '30 derniers jours', valeur: 'mois' },
    { libelle: 'Période choisie', valeur: 'choisie' }
];
const periode = ref('annee');
const plage = ref(null); // [début, fin] du calendrier, pour « Période choisie »
const aujourdhui = new Date();

const iso = (jour) => `${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-${String(jour.getDate()).padStart(2, '0')}`;

function bornes() {
    const fin = new Date();
    const debut = new Date();
    if (periode.value === 'choisie') {
        return plage.value?.[0] && plage.value?.[1] ? { du: iso(plage.value[0]), au: iso(plage.value[1]) } : null;
    }
    if (periode.value === 'exercice') {
        debut.setMonth(0, 1);
    } else if (periode.value === 'mois') {
        debut.setDate(debut.getDate() - 29);
    } else {
        debut.setFullYear(debut.getFullYear() - 1);
        debut.setDate(debut.getDate() + 1);
    }
    return { du: iso(debut), au: iso(fin) };
}

const activite = ref(null);
const chargement = ref(false);
const erreurActivite = ref('');
const sansDroit = ref(false);
const famille = ref(null);

async function chargerActivite() {
    const params = bornes();
    if (!params) {
        return; // période choisie pas encore complète
    }
    chargement.value = true;
    erreurActivite.value = '';
    try {
        activite.value = (await http.get('/analyses/indicateurs', { params })).data;
        const codes = activite.value.familles.map((f) => f.code);
        famille.value = codes.includes(famille.value) ? famille.value : codes[0];
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        sansDroit.value = erreur.statut === 403;
        erreurActivite.value = erreur.message;
    } finally {
        chargement.value = false;
    }
}

watch(periode, chargerActivite);
watch(plage, () => periode.value === 'choisie' && chargerActivite());

// Les indicateurs clés d'abord, dans l'ordre du serveur
const indicateurs = (f) => [...f.indicateurs.filter((i) => i.cle), ...f.indicateurs.filter((i) => !i.cle)];
const tuile = (indicateur) => {
    const etat = etatIndicateur(indicateur.etat);
    return {
        libelle: indicateur.nom,
        valeur: valeurIndicateur(indicateur.valeur, indicateur.format),
        detail: indicateur.commentaire ?? '',
        definition: indicateur.definition ?? '',
        etat: etat?.libelle ?? '',
        niveau: etat?.niveau ?? ''
    };
};

onMounted(() => Promise.all([chargerPresentation(), chargerActivite()]));
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>La SCE</h1>
                <p>Le réseau d’agences, les crédits proposés et les chiffres de l’activité.</p>
            </div>
        </div>

        <!-- ----- La banque ----- -->
        <Message v-if="erreurPresentation" severity="error" icon="pi pi-exclamation-circle">
            {{ erreurPresentation }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="chargerPresentation" />
        </Message>

        <div v-else class="grid grid-cols-1 gap-6 xl:grid-cols-5 items-start">
            <section class="card flex flex-col gap-4 xl:col-span-2" aria-labelledby="titre-agences">
                <div class="flex flex-col gap-1">
                    <h2 id="titre-agences">Nos agences</h2>
                    <p v-if="presentation" class="text-muted-color">{{ presentation.agences.length }} agence(s) dans {{ villes }} ville(s).</p>
                </div>
                <Skeleton v-if="!presentation" height="10rem" />
                <p v-else-if="presentation.agences.length === 0" class="text-muted-color">Aucune agence enregistrée.</p>
                <ul v-else class="agences">
                    <li v-for="agence in presentation.agences" :key="`${agence.ville}-${agence.nom}`" class="agence">
                        <span class="agence-icone" aria-hidden="true"><i class="pi pi-building"></i></span>
                        <div class="min-w-0 flex flex-col gap-0.5">
                            <span class="font-semibold">{{ agence.nom }}</span>
                            <span class="text-sm">{{ [agence.adresse, agence.ville].filter(Boolean).join(', ') || '—' }}</span>
                            <span class="text-sm text-muted-color">
                                <template v-if="agence.telephone">
                                    <i class="pi pi-phone text-xs" aria-hidden="true"></i> <a :href="`tel:${agence.telephone.replace(/\s/g, '')}`">{{ agence.telephone }}</a>
                                </template>
                                <template v-if="agence.telephone && agence.ouverture"> · </template>
                                <template v-if="agence.ouverture">ouverte le {{ date(agence.ouverture) }}</template>
                            </span>
                        </div>
                    </li>
                </ul>
            </section>

            <section class="card flex flex-col gap-4 xl:col-span-3" aria-labelledby="titre-produits">
                <div class="flex flex-col gap-1">
                    <h2 id="titre-produits">Nos produits de prêt</h2>
                    <p class="text-muted-color">Taux annuel, durées et montants proposés aux clients.</p>
                </div>
                <Skeleton v-if="!presentation" height="10rem" />
                <div v-else class="tableau-defilant">
                    <DataTable :value="presentation.produits" data-key="nom" size="small" striped-rows>
                        <template #empty>Aucun produit de prêt enregistré.</template>
                        <Column header="Produit">
                            <template #body="{ data }"
                                ><span class="font-medium">{{ data.nom }}</span> <span v-if="data.type" class="block text-sm text-muted-color">{{ data.type }}</span></template
                            >
                        </Column>
                        <Column header="Taux" class="text-right whitespace-nowrap">
                            <template #body="{ data }">{{ taux(data.tauxInteret) }}</template>
                        </Column>
                        <Column header="Durée" class="whitespace-nowrap">
                            <template #body="{ data }">{{ duree(data.dureeMinMois, data.dureeMaxMois) }}</template>
                        </Column>
                        <Column header="Montant">
                            <template #body="{ data }">{{ fourchette(data.montantMin, data.montantMax) }}</template>
                        </Column>
                    </DataTable>
                </div>
            </section>
        </div>

        <!-- ----- L'activité ----- -->
        <section class="card flex flex-col gap-5" aria-labelledby="titre-activite">
            <div class="flex flex-wrap items-end justify-between gap-4">
                <div class="flex flex-col gap-1">
                    <h2 id="titre-activite">L’activité en chiffres</h2>
                    <p v-if="activite" class="text-muted-color">Du {{ date(activite.du) }} au {{ date(activite.au) }} · calculés le {{ dateHeure(activite.genereLe) }}</p>
                </div>
                <div v-if="!sansDroit" class="flex flex-wrap items-center gap-3">
                    <Select v-model="periode" :options="PERIODES" option-label="libelle" option-value="valeur" aria-label="Période" />
                    <DatePicker
                        v-if="periode === 'choisie'"
                        v-model="plage"
                        selection-mode="range"
                        :manual-input="false"
                        :max-date="aujourdhui"
                        date-format="dd/mm/yy"
                        placeholder="Du … au …"
                        show-icon
                        icon-display="input"
                        aria-label="Période choisie"
                    />
                    <Button icon="pi pi-refresh" text rounded aria-label="Recalculer" :loading="chargement" @click="chargerActivite" />
                </div>
            </div>

            <Message v-if="sansDroit" severity="info" icon="pi pi-info-circle">Votre rôle ne donne accès à aucun chiffre de l’activité. Si vous en avez besoin, adressez-vous à l’administrateur.</Message>
            <Message v-else-if="erreurActivite" severity="error" icon="pi pi-exclamation-circle">{{ erreurActivite }}</Message>

            <Skeleton v-if="chargement && !activite" height="16rem" />

            <Tabs v-if="activite && activite.familles.length" v-model:value="famille" scrollable lazy>
                <TabList>
                    <Tab v-for="f in activite.familles" :key="f.code" :value="f.code">{{ f.titre }}</Tab>
                </TabList>
                <TabPanels>
                    <TabPanel v-for="f in activite.familles" :key="f.code" :value="f.code">
                        <div class="flex flex-col gap-5" :aria-busy="chargement">
                            <p v-if="f.objectif" class="text-muted-color">{{ f.objectif }}</p>
                            <div class="tuiles">
                                <Tuile v-for="indicateur in indicateurs(f)" :key="indicateur.nom" v-bind="tuile(indicateur)" />
                            </div>
                            <div v-if="f.graphiques.length" class="grid grid-cols-1 gap-4 xl:grid-cols-2 items-start">
                                <GraphiqueActivite v-for="g in f.graphiques" :key="g.titre" :graphique="g" />
                            </div>
                            <p v-else class="text-muted-color">Pas de graphique pour cette période.</p>
                        </div>
                    </TabPanel>
                </TabPanels>
            </Tabs>
        </section>
    </div>
</template>

<style scoped>
.agences {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
}

/* Grand écran : la liste défile dans sa carte, à côté des produits. Téléphone : c'est la page qui défile */
@media (min-width: 1280px) {
    .agences {
        max-height: 28rem;
        overflow-y: auto;
    }
}

.agence {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
    padding: 0.75rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.agence-icone {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 0.6rem;
    background: var(--p-primary-50);
    color: var(--p-primary-600);
}

.agence a {
    color: inherit;
}
</style>
