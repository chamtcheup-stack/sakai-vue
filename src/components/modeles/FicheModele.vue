<script setup>
import ActivationModele from '@/components/modeles/ActivationModele.vue';
import RetraitModele from '@/components/modeles/RetraitModele.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, dateHeure, nombre } from '@/service/format';
import { http } from '@/service/http';
import { actionJournalModele, algorithmeModele, statutModele, typeModele } from '@/service/libelles';
import { actifDuType, casDeConfusion, mesuresDuModele, nomAuteur, raisonSansActivation, troisDecimales } from '@/service/modeles';
import { computed, ref, watch } from 'vue';

/**
 * La fiche d'un modèle (GET /fraude/ml/modeles/{id}) : en-tête, ce qui bloque son activation, ses avertissements, ses
 * mesures en français, ses caractéristiques, son journal, son activation et son retrait, ses versions repliées. Les
 * actions suivent son statut : « Activer » (candidat ou retiré), « Retirer » (actif), « Rejeter » (candidat) ; un bouton
 * grisé dit pourquoi (aria-describedby). La fiche se relit à chaque annonce du direct (« version »).
 */
const props = defineProps({
    idModele: { type: Number, required: true },
    contexte: { type: Object, required: true }, // { quatreYeux, idUtilisateur, mode, joignable, modeles }
    utilisateurs: { type: Array, default: () => [] },
    version: { type: Number, default: 0 }
});
const emit = defineEmits(['fermer', 'modifie']);

const modele = ref(null);
const chargement = ref(true);
const erreur = ref('');
const activation = ref(false);
const retrait = ref(false); // retirer un actif ou rejeter un candidat : la même fenêtre
let numero = 0;

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    erreur.value = '';
    try {
        const { data } = await http.get(`/fraude/ml/modeles/${props.idModele}`);
        if (lecture === numero) {
            modele.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            modele.value = null;
            erreur.value = e.statut === 404 ? 'Ce modèle n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
}

// Un autre modèle : rien de l'ancien ne reste affiché ; une annonce du direct : relecture sur place
watch(
    () => props.idModele,
    () => {
        modele.value = null;
        activation.value = false;
        retrait.value = false;
        charger();
    },
    { immediate: true }
);
watch(() => props.version, charger);

const auteur = (id) => nomAuteur(id, props.utilisateurs);
const metriques = computed(() => modele.value?.metriques ?? {});
const bloquant = computed(() => metriques.value.bloquant ?? []);
const avertissements = computed(() => metriques.value.avertissements ?? []);
const mesures = computed(() => (modele.value ? mesuresDuModele(modele.value) : []));
const quatreCas = computed(() => (modele.value ? casDeConfusion(modele.value) : null));
const caracteristiques = computed(() => modele.value?.caracteristiques ?? []);
const journal = computed(() => modele.value?.journal ?? []);
const versions = computed(() =>
    Object.entries(modele.value?.versionsLogiciels ?? {})
        .map(([logiciel, numeroVersion]) => `${logiciel} ${numeroVersion}`)
        .join(' · ')
);

const seuil = (valeur) => (valeur === null || valeur === undefined ? 'aucun' : troisDecimales(valeur));

const entete = computed(() => {
    const m = modele.value;
    const exemples = m.typeModele === 'SUPERVISE' ? `${nombre(m.nbExemples)} opérations, ${nombre(m.nbFraudes)} fraudes` : `${nombre(m.nbExemples)} opérations`;
    return [
        { nom: 'Algorithme', valeur: algorithmeModele(m.algorithme) },
        { nom: 'Période d’apprentissage', valeur: m.periodeDebut && m.periodeFin ? `du ${date(m.periodeDebut)} au ${date(m.periodeFin)}` : '—' },
        { nom: 'Exemples', valeur: exemples },
        { nom: 'Seuil moyen', valeur: seuil(m.seuils?.moyen) },
        { nom: 'Seuil élevé', valeur: seuil(m.seuils?.eleve) }
    ];
});

// L'activation, puis le retrait ou le rejet (le serveur garde les deux dans les mêmes champs)
const decisions = computed(() => {
    const m = modele.value;
    const lignes = [];
    if (m.dateActivation) {
        lignes.push({ nom: 'Activé le', valeur: `${dateHeure(m.dateActivation)} par ${auteur(m.approuvePar)}` });
        if (m.commentaireActivation) {
            lignes.push({ nom: 'Commentaire d’activation', valeur: m.commentaireActivation, large: true });
        }
    }
    if (m.dateRetrait) {
        const rejet = m.statut === 'REJETE';
        lignes.push({ nom: rejet ? 'Rejeté le' : 'Retiré le', valeur: `${dateHeure(m.dateRetrait)} par ${auteur(m.retirePar)}` });
        if (m.motifRetrait) {
            lignes.push({ nom: rejet ? 'Motif du rejet' : 'Motif du retrait', valeur: m.motifRetrait, large: true });
        }
    }
    return lignes;
});

// ------------------------------------------------------------------ actions

const peutActiver = computed(() => ['CANDIDAT', 'RETIRE'].includes(modele.value?.statut));
const peutRetirer = computed(() => modele.value?.statut === 'ACTIF');
const peutRejeter = computed(() => modele.value?.statut === 'CANDIDAT');
const raisonService = computed(() => (props.contexte.joignable ? '' : 'Le service d’apprentissage ne répond pas : ces actions attendent son retour.'));
const raisonActivation = computed(() => raisonService.value || raisonSansActivation(modele.value, props.contexte));
// La raison montrée sous les boutons : celle d'« Activer » s'il est là, sinon celle du service
const raison = computed(() => (peutActiver.value ? raisonActivation.value : raisonService.value));
const decrit = (grise) => (grise ? 'raison-actions' : undefined);

// Le modèle actif du même type, que l'activation remplacerait
const actif = computed(() => (modele.value ? actifDuType(props.contexte.modeles, modele.value.typeModele) : null));

// Le service rend la fiche à jour après une activation ou un retrait : elle s'affiche, et la page se relit
function apresAction(fiche) {
    modele.value = fiche;
    emit('modifie');
}
</script>

<template>
    <section id="fiche-modele" class="flex flex-col gap-6" aria-labelledby="titre-fiche-modele">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
                <Button label="Retour à la liste" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
                <h2 id="titre-fiche-modele">Modèle n° {{ idModele }}</h2>
                <p v-if="modele" class="flex flex-wrap items-center gap-2 text-muted-color">
                    <span>{{ typeModele(modele.typeModele) }}</span>
                    <Statut v-bind="statutModele(modele.statut)" />
                </p>
                <p v-if="modele" class="text-muted-color m-0">Entraîné le {{ dateHeure(modele.dateCreation) }} par {{ auteur(modele.entrainePar) }}</p>
            </div>
            <div v-if="modele && (peutActiver || peutRetirer || peutRejeter)" class="flex flex-col gap-2 items-start md:items-end">
                <div class="actions-modele flex flex-wrap gap-2">
                    <Button v-if="peutActiver" label="Activer" icon="pi pi-check" :disabled="Boolean(raisonActivation)" :aria-describedby="decrit(raisonActivation)" @click="activation = true" />
                    <Button v-if="peutRetirer" label="Retirer" icon="pi pi-power-off" outlined severity="danger" :disabled="Boolean(raisonService)" :aria-describedby="decrit(raisonService)" @click="retrait = true" />
                    <Button v-if="peutRejeter" label="Rejeter" icon="pi pi-times" outlined severity="danger" :disabled="Boolean(raisonService)" :aria-describedby="decrit(raisonService)" @click="retrait = true" />
                </div>
                <p v-if="raison" id="raison-actions" class="text-sm text-muted-color m-0 max-w-md">{{ raison }}</p>
            </div>
        </div>

        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !modele" height="12rem" />
        <template v-else-if="modele">
            <div class="card">
                <dl class="fiche">
                    <div v-for="e in entete" :key="e.nom">
                        <dt>{{ e.nom }}</dt>
                        <dd>{{ e.valeur }}</dd>
                    </div>
                </dl>
            </div>

            <section v-if="decisions.length" id="decisions-modele" class="card flex flex-col gap-4" aria-labelledby="titre-decisions">
                <h3 id="titre-decisions" class="titre-section m-0">Activation et retrait</h3>
                <dl class="fiche">
                    <div v-for="d in decisions" :key="d.nom" :class="{ 'pleine-largeur': d.large }">
                        <dt>{{ d.nom }}</dt>
                        <dd>{{ d.valeur }}</dd>
                    </div>
                </dl>
            </section>

            <section v-if="bloquant.length" id="bloquant-modele" class="card flex flex-col gap-3" aria-labelledby="titre-bloquant">
                <h3 id="titre-bloquant" class="titre-section m-0">Ce qui bloque l’activation</h3>
                <ul class="phrases m-0 p-0 list-none">
                    <li v-for="phrase in bloquant" :key="phrase" class="phrase">
                        <i class="pi pi-times-circle phrase-critique" aria-hidden="true"></i><span>{{ phrase }}</span>
                    </li>
                </ul>
            </section>

            <section v-if="avertissements.length" id="avertissements-modele" class="card flex flex-col gap-3" aria-labelledby="titre-avertissements">
                <h3 id="titre-avertissements" class="titre-section m-0">Avertissements</h3>
                <ul class="phrases m-0 p-0 list-none">
                    <li v-for="phrase in avertissements" :key="phrase" class="phrase">
                        <i class="pi pi-exclamation-triangle phrase-attention" aria-hidden="true"></i><span>{{ phrase }}</span>
                    </li>
                </ul>
            </section>

            <section id="mesures-modele" class="card flex flex-col gap-4" aria-labelledby="titre-mesures">
                <h3 id="titre-mesures" class="titre-section m-0">Mesures</h3>
                <p v-if="mesures.length === 0" class="text-muted-color m-0">Aucune mesure transmise.</p>
                <dl v-else class="fiche">
                    <div v-for="m in mesures" :key="m.cle" :class="{ 'pleine-largeur': m.cle === 'methodeValidation' }">
                        <dt>{{ m.libelle }}</dt>
                        <dd>{{ m.valeur }}</dd>
                    </div>
                </dl>
                <div v-if="quatreCas" class="tableau-defilant">
                    <table id="quatre-cas" class="tableau-simple">
                        <caption>
                            Les quatre cas au seuil moyen, sur les exemples de validation
                        </caption>
                        <tbody>
                            <tr v-for="c in quatreCas" :key="c.libelle">
                                <th scope="row">{{ c.libelle }}</th>
                                <td class="nombre">{{ c.valeur }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <section v-if="caracteristiques.length" id="caracteristiques-modele" class="card flex flex-col gap-4" aria-labelledby="titre-caracteristiques">
                <h3 id="titre-caracteristiques" class="titre-section m-0">Caractéristiques</h3>
                <div class="tableau-defilant">
                    <table class="tableau-simple">
                        <thead>
                            <tr>
                                <th scope="col">Caractéristique</th>
                                <th scope="col" class="nombre">Valeur de référence</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="c in caracteristiques" :key="c.nom">
                                <th scope="row">{{ c.libelle || c.nom }}</th>
                                <td class="nombre">{{ troisDecimales(c.valeurReference) }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <section id="journal-modele" class="card flex flex-col gap-4" aria-labelledby="titre-journal">
                <h3 id="titre-journal" class="titre-section m-0">Journal</h3>
                <p v-if="journal.length === 0" class="text-muted-color m-0">Aucune action enregistrée.</p>
                <div v-else class="tableau-defilant">
                    <table class="tableau-simple tableau-journal">
                        <thead>
                            <tr>
                                <th scope="col">Date</th>
                                <th scope="col">Action</th>
                                <th scope="col">Par</th>
                                <th scope="col">Commentaire</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(ligne, rang) in journal" :key="rang">
                                <td class="whitespace-nowrap">{{ dateHeure(ligne.date) }}</td>
                                <td>{{ actionJournalModele(ligne.action) }}</td>
                                <td>{{ auteur(ligne.idUtilisateur) }}</td>
                                <td>{{ ligne.commentaire || '—' }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <details class="card">
                <summary class="font-medium cursor-pointer">Versions des logiciels et empreinte</summary>
                <dl class="fiche mt-4">
                    <div class="pleine-largeur">
                        <dt>Versions des logiciels</dt>
                        <dd>{{ versions || '—' }}</dd>
                    </div>
                    <div class="pleine-largeur">
                        <dt>Empreinte SHA-256 du fichier du modèle</dt>
                        <dd class="empreinte">{{ modele.empreinteSha256 || '—' }}</dd>
                    </div>
                </dl>
            </details>
        </template>

        <template v-if="modele">
            <ActivationModele v-model:visible="activation" :modele="modele" :actif="actif" :mode="contexte.mode" :employe="contexte.employe !== false" @active="apresAction" />
            <RetraitModele v-model:visible="retrait" :modele="modele" @retire="apresAction" />
        </template>
    </section>
</template>

<style scoped>
.fiche {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.9rem 1.5rem;
    margin: 0;
}

.fiche dt {
    font-size: 0.875rem;
    color: var(--sce-encre-secondaire);
}

.fiche dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
    overflow-wrap: anywhere;
}

.fiche .pleine-largeur {
    grid-column: 1 / -1;
}

.phrases {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
}

.phrase {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    line-height: 1.45;
}

.phrase i {
    margin-top: 0.2rem;
}

.phrase-critique {
    color: var(--sce-etat-critique);
}

.phrase-attention {
    color: var(--sce-etat-attention);
}

.tableau-simple {
    width: 100%;
    border-collapse: collapse;
}

.tableau-simple caption {
    padding-bottom: 0.5rem;
    font-size: 0.875rem;
    text-align: left;
    color: var(--sce-encre-secondaire);
}

.tableau-simple th,
.tableau-simple td {
    padding: 0.55rem 0.75rem;
    border-bottom: 1px solid var(--surface-border);
    text-align: left;
    vertical-align: top;
}

.tableau-simple thead th {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--sce-encre-secondaire);
}

.tableau-simple tbody th {
    font-weight: 400;
}

.tableau-simple .nombre {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
}

.tableau-journal {
    min-width: 36rem;
}

.empreinte {
    font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
    font-size: 0.8125rem;
    word-break: break-all;
}
</style>
