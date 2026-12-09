<script setup>
import EntrainementModele from '@/components/modeles/EntrainementModele.vue';
import FicheModele from '@/components/modeles/FicheModele.vue';
import SurveillanceModeles from '@/components/modeles/SurveillanceModeles.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { useDirect } from '@/service/direct';
import { ErreurApi } from '@/service/erreurs';
import { date, dateHeure, nombre } from '@/service/format';
import { http } from '@/service/http';
import { etatDirect, statutModele, STATUTS_MODELE_PROPOSES, typeModele, TYPES_MODELE_PROPOSES } from '@/service/libelles';
import { resumeLiaison } from '@/service/liaison';
import { emploiModeles, etatService, filtrerModeles, nomAuteur } from '@/service/modeles';
import { peut, session } from '@/service/session';
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Modèles de fraude (administrateur, GERER_MODELES) : le service d'apprentissage et ses réglages, le registre des
 * modèles, leur entraînement, leur activation à quatre yeux, leur retrait et leur surveillance. Le serveur Java relaie
 * le service Python, statut et corps compris : service arrêté, les réglages du serveur restent lisibles, ceux du service
 * ne sont pas lus et les actions sont grisées. Les annonces du service (entraînement, activation, retrait) et l'état de
 * la liaison arrivent en direct ; après une coupure, tout est relu.
 */
const route = useRoute();
const router = useRouter();

const entierPositif = (valeur) => {
    const n = Number(valeur);
    return Number.isInteger(n) && n > 0 ? n : null;
};
// La fiche d'un modèle s'ouvre par l'adresse (/modeles-fraude?modele=7) : un lien qui s'envoie au second administrateur
const idModele = computed(() => entierPositif(route.query.modele));

const configuration = ref(null);
const sante = ref(null);
const modeles = ref([]);
const liaison = ref(null);
const utilisateurs = ref([]);
const actifs = ref(null); // [{ idModele, typeModele }] : de GET /sante, puis de chaque annonce du direct
const erreurs = reactive({}); // par bloc : l'ErreurApi de sa dernière lecture
const chargement = ref(true);
const charge = ref(false); // la première lecture est finie
const enCours = ref({}); // entraînements annoncés par le direct, par type : { ANOMALIE: true }
const version = ref(0); // augmente à chaque annonce du direct et à chaque relecture : la fiche et la surveillance se relisent
const entrainement = ref(false);
const filtres = reactive({ type: 'TOUS', statut: 'TOUS' });

// ------------------------------------------------------------------ chargement

// Chaque bloc se lit seul : un refus sur l'un (service arrêté) n'empêche pas d'afficher les autres
const BLOCS = [
    { nom: 'configuration', droit: 'GERER_MODELES', chemin: '/fraude/ml/configuration', garder: (d) => (configuration.value = d) },
    {
        nom: 'sante',
        droit: 'GERER_MODELES',
        chemin: '/fraude/ml/sante',
        garder: (d) => {
            sante.value = d;
            actifs.value = d?.modelesActifs ?? null;
        }
    },
    { nom: 'modeles', droit: 'GERER_MODELES', chemin: '/fraude/ml/modeles', garder: (d) => (modeles.value = d ?? []) },
    { nom: 'liaison', droit: 'CONSULTER_FRAUDE', chemin: '/fraude/connexion-ml', garder: (d) => (liaison.value = d) },
    { nom: 'utilisateurs', droit: 'GERER_UTILISATEURS', chemin: '/utilisateurs', garder: (d) => (utilisateurs.value = d ?? []) }
];

async function lireBloc(bloc) {
    try {
        bloc.garder((await http.get(bloc.chemin)).data);
        delete erreurs[bloc.nom];
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        // Rien d'ancien ne reste affiché comme s'il venait d'être lu
        bloc.garder(null);
        erreurs[bloc.nom] = erreur;
    }
}

async function recharger() {
    const relecture = charge.value;
    chargement.value = true;
    await Promise.all(BLOCS.filter((bloc) => peut(bloc.droit)).map(lireBloc));
    chargement.value = false;
    charge.value = true;
    // « Réessayer », « Tout relire », une reprise du direct ou une action : la fiche et la surveillance se relisent aussi
    if (relecture) {
        version.value++;
    }
}

const relireRegistre = () => lireBloc(BLOCS.find((bloc) => bloc.nom === 'modeles'));

// Le même refus (service arrêté) vaut pour la santé et le registre : chaque message une seule fois. Sans la liste des
// comptes, les auteurs s'affichent par leur numéro : pas de message pour elle.
const problemes = computed(() => [...new Set(['configuration', 'sante', 'modeles', 'liaison'].map((nom) => erreurs[nom]?.message).filter(Boolean))]);

// Les actions demandent le registre lu et le service joignable (503 : le serveur Java ne l'atteint pas). Une santé
// illisible pour une autre raison grise seulement « Activer » pour son auteur : quatre yeux inconnus, donc exigés.
const joignable = computed(() => !erreurs.modeles && erreurs.sante?.statut !== 503);

// Ce que la fiche et les fenêtres d'action doivent savoir. Quatre yeux inconnus (santé illisible) : comptés comme exigés.
const contexte = computed(() => ({
    quatreYeux: erreurs.sante ? undefined : sante.value?.quatreYeux,
    idUtilisateur: session.profil?.id,
    mode: configuration.value?.mode,
    employe: configuration.value?.active,
    joignable: joignable.value,
    modeles: modeles.value
}));

// ------------------------------------------------------------------ direct

// ETAT arrive quand la liaison du serveur avec le service revient (après un redémarrage du service, par exemple) : ce
// qui s'est passé entre-temps n'a pas été annoncé, et l'état ne dit pas quels entraînements tournent encore
const AVEC_NOUVEAU_REGISTRE = ['ETAT', 'ENTRAINEMENT_TERMINE', 'ACTIVATION', 'RETRAIT'];

function surAnnonce(annonce) {
    version.value++;
    if (Array.isArray(annonce.modelesActifs)) {
        actifs.value = annonce.modelesActifs;
    }
    if (annonce.evenement === 'ETAT') {
        enCours.value = {};
    } else if (annonce.evenement === 'ENTRAINEMENT_DEMARRE') {
        enCours.value = { ...enCours.value, [annonce.typeModele]: true };
    } else if (['ENTRAINEMENT_TERMINE', 'ENTRAINEMENT_ECHOUE'].includes(annonce.evenement)) {
        const reste = { ...enCours.value };
        delete reste[annonce.typeModele];
        enCours.value = reste;
    }
    if (AVEC_NOUVEAU_REGISTRE.includes(annonce.evenement)) {
        relireRegistre();
    }
}

const sujets = {};
if (peut('GERER_MODELES')) {
    sujets['/topic/fraude/modeles'] = surAnnonce;
}
if (peut('CONSULTER_FRAUDE')) {
    sujets['/topic/fraude/connexion-ml'] = (message) => (liaison.value = message.connexion);
}
// Après une coupure du direct, tout est relu ; les annonces perdues ne reviennent pas : un entraînement annoncé avant
// n'est plus montré en cours, sa fin a pu passer pendant la coupure
function reprendre() {
    enCours.value = {};
    return recharger();
}
const direct = useDirect(sujets, { surReprise: reprendre });
const statutDirect = computed(() => etatDirect(direct.etat));

const minuscule = (texte) => texte.charAt(0).toLowerCase() + texte.slice(1);
const annonce = computed(() => {
    const types = Object.keys(enCours.value).map((type) => minuscule(typeModele(type)));
    if (types.length === 0) {
        return '';
    }
    return types.length === 1 ? `Un entraînement est en cours : ${types[0]}.` : `Des entraînements sont en cours : ${types.join(' et ')}.`;
});

// ------------------------------------------------------------------ tuiles

const NON_LU = { valeur: '—', niveau: 'neutre', etat: 'Non lu', detail: 'Service injoignable' };

function tuileActif(type) {
    const libelle = `${typeModele(type)} actif`;
    if (!actifs.value) {
        return { libelle, ...NON_LU };
    }
    const actif = actifs.value.find((m) => m.typeModele === type);
    if (!actif) {
        return { libelle, valeur: 'Aucun', niveau: 'attention', etat: 'Règles seules', detail: 'Les règles décident seules pour ce type.' };
    }
    // Le numéro vient de l'annonce ou de la santé ; la date d'activation, du registre
    const fiche = modeles.value.find((m) => m.idModele === actif.idModele);
    return { libelle, valeur: `Modèle n° ${actif.idModele}`, niveau: 'bon', etat: 'Actif', detail: fiche?.dateActivation ? `actif depuis le ${date(fiche.dateActivation)}` : '' };
}

function tuileCandidats() {
    const libelle = 'À approuver';
    if (erreurs.modeles) {
        return { libelle, ...NON_LU };
    }
    const n = modeles.value.filter((m) => m.statut === 'CANDIDAT').length;
    return n === 0
        ? { libelle, valeur: '0', niveau: 'bon', etat: 'Rien en attente', detail: 'Aucun candidat à décider' }
        : { libelle, valeur: nombre(n), niveau: 'attention', etat: 'À décider', detail: 'Candidat(s) à faire activer par un second administrateur, ou à rejeter' };
}

const tuiles = computed(() => {
    if (!charge.value) {
        return [];
    }
    const liste = [{ libelle: 'Service d’apprentissage', ...etatService(sante.value, erreurs.sante) }];
    if (peut('CONSULTER_FRAUDE')) {
        const resume = resumeLiaison(liaison.value);
        liste.push({ libelle: 'Liaison en direct', ...(resume ?? { ...NON_LU, etat: 'Non lue', detail: '' }) });
    }
    liste.push(tuileActif('ANOMALIE'), tuileActif('SUPERVISE'));
    const emploi = emploiModeles(configuration.value);
    liste.push({ libelle: 'Emploi par la banque', ...(emploi ?? { ...NON_LU, detail: '' }) });
    liste.push(tuileCandidats());
    return liste;
});

// ------------------------------------------------------------------ réglages

const MODES = { OBSERVATION: 'Observation', DECISION: 'Décision' };
const ouiNon = (valeur) => (valeur ? 'Oui' : 'Non');

const reglages = computed(() => {
    const c = configuration.value;
    const s = erreurs.sante ? null : sante.value;
    const versions = s ? Object.entries(s.versions ?? {}).map(([logiciel, numero]) => `${logiciel} ${numero}`) : null;
    return [
        { nom: 'Modèle employé', valeur: c ? ouiNon(c.active) : 'non lu' },
        { nom: 'Mode', valeur: c ? (MODES[c.mode] ?? c.mode ?? '—') : 'non lu' },
        { nom: 'Adresse du service', valeur: c ? c.url || '—' : 'non lue' },
        { nom: 'Niveau d’alerte moyen', valeur: c ? `${nombre(c.niveauMoyen)} sur 100` : 'non lu' },
        { nom: 'Niveau d’alerte élevé', valeur: c ? `${nombre(c.niveauEleve)} sur 100` : 'non lu' },
        { nom: 'Quatre yeux exigés', valeur: s ? ouiNon(s.quatreYeux) : 'non lu' },
        { nom: 'Clé de service exigée', valeur: s ? ouiNon(s.cleExigee) : 'non lu' },
        { nom: 'Versions du service', valeur: versions ? versions.join(' · ') || '—' : 'non lues', large: true }
    ];
});

// ------------------------------------------------------------------ registre

const affiches = computed(() => filtrerModeles(modeles.value, filtres));
const lienFiche = (modele) => ({ query: { ...route.query, modele: modele.idModele } });

// Un candidat vient d'être entraîné ici : sa fiche s'ouvre, et le registre le montre
function ouvrirCandidat(fiche) {
    router.push({ query: { ...route.query, modele: fiche.idModele } });
    relireRegistre();
}

function sansParametre(nom) {
    const reste = { ...route.query };
    delete reste[nom];
    router.push({ query: reste });
}
const auteur = (id) => nomAuteur(id, utilisateurs.value);
const periode = (modele) => (modele.periodeDebut && modele.periodeFin ? `du ${date(modele.periodeDebut)} au ${date(modele.periodeFin)}` : '—');
const exemples = (modele) => (modele.typeModele === 'SUPERVISE' ? `${nombre(modele.nbExemples)} opérations, ${nombre(modele.nbFraudes)} fraudes` : `${nombre(modele.nbExemples)} opérations`);

/** Ce qui se voit d'abord d'un modèle : son activation bloquée, sinon le nombre de ses avertissements. */
function signal(modele) {
    if (modele.metriques?.bloquant?.length) {
        return { niveau: 'critique', libelle: 'Activation bloquée' };
    }
    const n = modele.metriques?.avertissements?.length ?? 0;
    return n === 0 ? null : { niveau: 'attention', libelle: `${n} ${n > 1 ? 'avertissements' : 'avertissement'}` };
}

onMounted(recharger);
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Modèles de fraude</h1>
                <p>L’apprentissage automatique de la fraude : entraînement, activation à quatre yeux, retrait et surveillance.</p>
            </div>
            <div class="flex flex-wrap items-center gap-3">
                <Statut v-if="statutDirect" v-bind="statutDirect" :title="direct.raison || undefined" />
                <Button icon="pi pi-refresh" text rounded aria-label="Tout relire" :loading="chargement" @click="recharger" />
                <Button label="Entraîner un modèle" icon="pi pi-play" :disabled="!joignable" @click="entrainement = true" />
            </div>
        </div>

        <Message v-if="annonce" severity="info" icon="pi pi-spin pi-cog">{{ annonce }}</Message>

        <Message v-if="problemes.length" severity="error" icon="pi pi-exclamation-circle">
            <span v-for="probleme in problemes" :key="probleme" class="block">{{ probleme }}</span>
            <Button label="Réessayer" link class="p-0 mt-1" @click="recharger" />
        </Message>

        <FicheModele v-if="idModele" :id-modele="idModele" :contexte="contexte" :utilisateurs="utilisateurs" :version="version" @fermer="sansParametre('modele')" @modifie="recharger" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve avec ses filtres -->
        <div v-show="!idModele" class="flex flex-col gap-6">
            <section class="tuiles" aria-label="État du service et des modèles">
                <Tuile v-for="t in tuiles" :key="t.libelle" v-bind="t" />
                <template v-if="!charge">
                    <Skeleton v-for="n in 6" :key="n" height="8rem" />
                </template>
            </section>

            <section id="reglages" class="card flex flex-col gap-4" aria-labelledby="titre-reglages">
                <h2 id="titre-reglages" class="titre-section m-0">Réglages</h2>
                <dl id="reglages-modeles" class="fiche">
                    <div v-for="r in reglages" :key="r.nom" :class="{ 'pleine-largeur': r.large }">
                        <dt>{{ r.nom }}</dt>
                        <dd>{{ r.valeur }}</dd>
                    </div>
                </dl>
                <p class="text-sm text-muted-color m-0">Ces réglages se changent dans la configuration du serveur (<code>application.properties</code>) et dans celle du service d’apprentissage (variables d’environnement), puis au redémarrage.</p>
            </section>

            <section id="registre-modeles" class="card flex flex-col gap-4" aria-labelledby="titre-registre">
                <h2 id="titre-registre" class="titre-section m-0">Registre des modèles</h2>

                <form role="search" aria-label="Filtrer les modèles" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[16rem_14rem] gap-3 items-end" @submit.prevent>
                    <div class="flex flex-col gap-2">
                        <label id="type-modeles-libelle" for="type-modeles" class="font-medium">Type</label>
                        <Select v-model="filtres.type" label-id="type-modeles" aria-labelledby="type-modeles-libelle" :options="TYPES_MODELE_PROPOSES" option-label="libelle" option-value="valeur" fluid />
                    </div>
                    <div class="flex flex-col gap-2">
                        <label id="statut-modeles-libelle" for="statut-modeles" class="font-medium">Statut</label>
                        <Select v-model="filtres.statut" label-id="statut-modeles" aria-labelledby="statut-modeles-libelle" :options="STATUTS_MODELE_PROPOSES" option-label="libelle" option-value="valeur" fluid />
                    </div>
                </form>

                <p v-if="erreurs.modeles" class="text-muted-color m-0">Le registre n’a pas pu être lu.</p>

                <template v-else>
                    <p class="text-muted-color m-0" aria-live="polite">{{ nombre(affiches.length) }} {{ affiches.length > 1 ? 'modèles' : 'modèle' }}</p>

                    <!-- Grand écran : tableau. « hidden » est sur un cadre : le style de DataTable l'emporterait sur elle -->
                    <div class="hidden md:block">
                        <DataTable :value="affiches" :loading="chargement && !charge" data-key="idModele" paginator :rows="20" :always-show-paginator="false" striped-rows>
                            <template #empty>Aucun modèle ne correspond à ces filtres.</template>
                            <Column header="N°">
                                <template #body="{ data }">
                                    <router-link :to="lienFiche(data)" class="font-medium">{{ data.idModele }}</router-link>
                                </template>
                            </Column>
                            <Column header="Type">
                                <template #body="{ data }">{{ typeModele(data.typeModele) }}</template>
                            </Column>
                            <Column header="Statut">
                                <template #body="{ data }"><Statut v-bind="statutModele(data.statut)" /></template>
                            </Column>
                            <Column header="Entraîné le">
                                <template #body="{ data }"
                                    ><span class="whitespace-nowrap">{{ dateHeure(data.dateCreation) }}</span></template
                                >
                            </Column>
                            <Column header="Par">
                                <template #body="{ data }">{{ auteur(data.entrainePar) }}</template>
                            </Column>
                            <Column header="Période d’apprentissage">
                                <template #body="{ data }">{{ periode(data) }}</template>
                            </Column>
                            <Column header="Exemples">
                                <template #body="{ data }">{{ exemples(data) }}</template>
                            </Column>
                            <Column header="Signal">
                                <template #body="{ data }">
                                    <Statut v-if="signal(data)" v-bind="signal(data)" />
                                    <template v-else>—</template>
                                </template>
                            </Column>
                        </DataTable>
                    </div>

                    <!-- Téléphone : une carte par modèle -->
                    <div class="md:hidden flex flex-col gap-3">
                        <p v-if="!charge" class="text-muted-color m-0">Chargement…</p>
                        <p v-else-if="affiches.length === 0" class="text-muted-color m-0">Aucun modèle ne correspond à ces filtres.</p>
                        <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                            <li v-for="m in affiches" :key="m.idModele">
                                <router-link :to="lienFiche(m)" class="carte-lien">
                                    <span class="flex flex-wrap items-center justify-between gap-2">
                                        <span class="carte-titre font-semibold">Modèle n° {{ m.idModele }}</span>
                                        <Statut v-bind="statutModele(m.statut)" />
                                    </span>
                                    <span class="text-sm text-muted-color">{{ typeModele(m.typeModele) }} · entraîné le {{ dateHeure(m.dateCreation) }} par {{ auteur(m.entrainePar) }}</span>
                                    <span>{{ exemples(m) }}, {{ periode(m) }}</span>
                                    <span v-if="signal(m)"><Statut v-bind="signal(m)" /></span>
                                </router-link>
                            </li>
                        </ul>
                    </div>
                </template>
            </section>

            <SurveillanceModeles :joignable="joignable" :version="version" />
        </div>

        <EntrainementModele v-model:visible="entrainement" @entraine="ouvrirCandidat" />
    </div>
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
</style>
