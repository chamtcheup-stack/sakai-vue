<script setup>
import ComptesPersonnel from '@/components/administration/ComptesPersonnel.vue';
import Statut from '@/components/Statut.vue';
import AlertesTechniques from '@/components/supervision/AlertesTechniques.vue';
import JournalConnexions from '@/components/supervision/JournalConnexions.vue';
import JournalOperations from '@/components/supervision/JournalOperations.vue';
import MigrationCloud from '@/components/supervision/MigrationCloud.vue';
import Tuile from '@/components/Tuile.vue';
import { useDirect } from '@/service/direct';
import { ErreurApi } from '@/service/erreurs';
import { dateHeure, nombre } from '@/service/format';
import { http } from '@/service/http';
import { etatDirect, etatLiaison, typeAlerte } from '@/service/libelles';
import { peut } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Tableau de bord de l'administrateur : chiffres clés en tête, puis un onglet par sujet. Les alertes techniques et l'état
 * de la liaison avec le service d'apprentissage arrivent en direct (WebSocket et STOMP) ; après une coupure, tout est relu.
 */
const route = useRoute();
const router = useRouter();
const toast = useToast();

const migration = ref(null);
const alertes = ref(null);
const liaison = ref(null);
const refus = ref(null); // connexions refusées sur 7 jours : { echecs, bloquees }
const chargement = ref(true);
const erreurs = ref([]);

// ------------------------------------------------------------------ chargement

const lire = async (chemin, params) => (await http.get(chemin, { params })).data;

function ilYASeptJours() {
    const jour = new Date();
    jour.setDate(jour.getDate() - 6);
    return `${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-${String(jour.getDate()).padStart(2, '0')}`;
}

async function lireRefus() {
    const du = ilYASeptJours();
    const [echecs, bloquees] = await Promise.all(['ECHEC', 'BLOQUEE'].map((resultat) => lire('/journal-connexions', { resultat, du, taille: 1 })));
    return { echecs: echecs.totalElements, bloquees: bloquees.totalElements };
}

// Chaque bloc se charge seul : une erreur sur l'un n'empêche pas d'afficher les autres
const BLOCS = [
    { cible: migration, droit: 'CONSULTER_MIGRATION', titre: 'Migration', lire: () => lire('/dashboard/migration') },
    { cible: alertes, droit: 'CONSULTER_ALERTES', titre: 'Alertes techniques', lire: () => lire('/dashboard/alertes') },
    { cible: liaison, droit: 'CONSULTER_FRAUDE', titre: 'Service d’apprentissage', lire: () => lire('/fraude/connexion-ml') },
    { cible: refus, droit: 'CONSULTER_AUDIT', titre: 'Connexions', lire: lireRefus }
];

async function recharger() {
    chargement.value = true;
    const problemes = [];
    await Promise.all(
        BLOCS.filter((bloc) => peut(bloc.droit)).map(async (bloc) => {
            try {
                bloc.cible.value = await bloc.lire();
            } catch (erreur) {
                if (!(erreur instanceof ErreurApi)) {
                    throw erreur;
                }
                problemes.push(`${bloc.titre} : ${erreur.message}`);
            }
        })
    );
    erreurs.value = problemes;
    chargement.value = false;
}

// ------------------------------------------------------------------ direct

const grouper = (liste) => liste.reduce((totaux, alerte) => ({ ...totaux, [alerte.type]: (totaux[alerte.type] ?? 0) + 1 }), {});

function surAlerte({ evenement, alerte }) {
    if (!alertes.value || !alerte) {
        return;
    }
    const sans = (liste) => liste.filter((a) => a.idAlerte !== alerte.idAlerte);
    const { enAttente, envoyees } = alertes.value;
    if (evenement === 'alerte_dashboard') {
        alertes.value.enAttente = [...sans(enAttente), alerte];
        toast.add({ severity: 'warn', summary: `Alerte : ${typeAlerte(alerte.type)}`, detail: alerte.message, life: 8000 });
    } else if (evenement === 'notification_dashboard') {
        alertes.value.enAttente = sans(enAttente);
        alertes.value.envoyees = [alerte, ...sans(envoyees)].slice(0, 200);
    }
    alertes.value.parTypeEnAttente = grouper(alertes.value.enAttente);
    alertes.value.parType = grouper([...alertes.value.enAttente, ...alertes.value.envoyees]);
}

const sujets = {};
if (peut('CONSULTER_ALERTES')) {
    sujets['/topic/dashboard/alertes'] = surAlerte;
}
if (peut('CONSULTER_FRAUDE')) {
    sujets['/topic/fraude/connexion-ml'] = (message) => (liaison.value = message.connexion);
}
const direct = useDirect(sujets, { surReprise: recharger });

// ------------------------------------------------------------------ onglets

const ONGLETS = [
    { valeur: 'migration', titre: 'Migration', icone: 'pi pi-cloud-upload', droit: 'CONSULTER_MIGRATION' },
    { valeur: 'journal', titre: 'Journal des opérations', icone: 'pi pi-history', droit: 'CONSULTER_JOURNAL' },
    { valeur: 'alertes', titre: 'Alertes techniques', icone: 'pi pi-bell', droit: 'CONSULTER_ALERTES' },
    { valeur: 'comptes', titre: 'Comptes du personnel', icone: 'pi pi-id-card', droit: 'GERER_UTILISATEURS' },
    { valeur: 'connexions', titre: 'Connexions', icone: 'pi pi-sign-in', droit: 'CONSULTER_AUDIT' }
];
const onglets = computed(() => ONGLETS.filter((o) => peut(o.droit)));
const permis = (valeur) => onglets.value.some((o) => o.valeur === valeur);
const choisi = onglets.value.find((o) => o.valeur === route.query.onglet);
const onglet = ref(choisi?.valeur ?? onglets.value[0]?.valeur);
// L'onglet ouvert reste dans l'adresse : un rechargement ou un lien y ramène
watch(onglet, (valeur) => router.replace({ query: { ...route.query, onglet: valeur } }));

// ------------------------------------------------------------------ chiffres clés

const tuileMigration = computed(() => {
    const vue = migration.value;
    if (!vue) {
        return null;
    }
    const { total, nbTermine, nbErreur } = vue.statistiques;
    const etat = !vue.cloudConfigure
        ? { niveau: 'info', etat: 'Cloud non configuré' }
        : nbErreur > 0
          ? { niveau: 'critique', etat: `${nbErreur} table(s) en erreur` }
          : total > 0 && nbTermine === total
            ? { niveau: 'bon', etat: 'À jour' }
            : { niveau: 'attention', etat: total === 0 ? 'Jamais vérifiée' : 'En cours' };
    // Aucune table vérifiée : « 0 % » ferait croire à un échec, il n'y a simplement pas encore de chiffre
    const valeur = total === 0 ? '—' : `${Math.round(vue.tauxAvancement)} %`;
    return { valeur, detail: total === 0 ? 'Aucune table vérifiée' : `${nbTermine} table(s) sur ${total} à jour`, ...etat };
});

const tuileAlertes = computed(() => {
    if (!alertes.value) {
        return null;
    }
    const n = alertes.value.enAttente.length;
    return { valeur: nombre(n), niveau: n === 0 ? 'bon' : 'attention', etat: n === 0 ? 'File vide' : 'À traiter', detail: `${alertes.value.envoyees.length} notifiée(s) récemment` };
});

const tuileLiaison = computed(() => {
    const l = liaison.value;
    if (!l) {
        return null;
    }
    const morceaux = [];
    if (l.etat === 'COUPEE' && l.prochainEssai) {
        morceaux.push(`nouvel essai à ${dateHeure(l.prochainEssai).slice(-5)}`);
    }
    if (l.operationsEnAttente > 0) {
        morceaux.push(`${nombre(l.operationsEnAttente)} opération(s) à reprendre`);
    }
    if (l.secoursHttp) {
        morceaux.push('secours par HTTP');
    }
    if (l.motif && l.etat !== 'CONNECTEE') {
        morceaux.push(l.motif);
    }
    const etat = etatLiaison(l.etat);
    return { valeur: etat.libelle, niveau: etat.niveau, etat: l.depuis ? `Depuis le ${dateHeure(l.depuis)}` : '', detail: morceaux.join(' · ') };
});

const tuileRefus = computed(() => {
    if (!refus.value) {
        return null;
    }
    const { echecs, bloquees } = refus.value;
    return {
        valeur: nombre(echecs + bloquees),
        niveau: bloquees > 0 ? 'serieux' : echecs > 0 ? 'attention' : 'bon',
        etat: bloquees > 0 ? `${bloquees} bloquée(s)` : echecs > 0 ? 'Échecs à regarder' : 'Aucun refus',
        detail: 'Mots de passe faux et comptes bloqués, personnel et clients'
    };
});

const statutDirect = computed(() => etatDirect(direct.etat));

onMounted(recharger);
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Supervision</h1>
                <p>Migration vers le cloud, alertes techniques, comptes du personnel et connexions.</p>
            </div>
            <div class="flex items-center gap-3">
                <Statut v-if="statutDirect" v-bind="statutDirect" :title="direct.raison || undefined" />
                <Button icon="pi pi-refresh" text rounded aria-label="Tout relire" :loading="chargement" @click="recharger" />
            </div>
        </div>

        <Message v-for="probleme in erreurs" :key="probleme" severity="error" icon="pi pi-exclamation-circle">{{ probleme }}</Message>

        <section class="tuiles" aria-label="Chiffres clés">
            <Tuile v-if="tuileMigration" libelle="Avancement de la migration" v-bind="tuileMigration" />
            <Tuile v-if="tuileAlertes" libelle="Alertes techniques en attente" v-bind="tuileAlertes" />
            <Tuile v-if="tuileLiaison" libelle="Service d’apprentissage (fraude)" v-bind="tuileLiaison" />
            <Tuile v-if="tuileRefus" libelle="Connexions refusées, 7 derniers jours" v-bind="tuileRefus" />
            <template v-if="chargement && !migration">
                <Skeleton v-for="n in 4" :key="n" height="8rem" />
            </template>
        </section>

        <div class="card">
            <!-- lazy : seul l'onglet ouvert existe, et il relit ses données à chaque ouverture ; un onglet non permis n'existe pas du tout -->
            <Tabs v-model:value="onglet" scrollable lazy>
                <TabList>
                    <Tab v-for="o in onglets" :key="o.valeur" :value="o.valeur">
                        <span class="inline-flex items-center gap-2"><i :class="o.icone" aria-hidden="true"></i>{{ o.titre }}</span>
                    </Tab>
                </TabList>
                <TabPanels>
                    <TabPanel v-if="permis('migration')" value="migration">
                        <MigrationCloud :vue="migration" :chargement="chargement" @actualisee="(vue) => (migration = vue)" />
                    </TabPanel>
                    <TabPanel v-if="permis('journal')" value="journal">
                        <JournalOperations />
                    </TabPanel>
                    <TabPanel v-if="permis('alertes')" value="alertes">
                        <AlertesTechniques :donnees="alertes" :chargement="chargement" @actualiser="recharger" />
                    </TabPanel>
                    <TabPanel v-if="permis('comptes')" value="comptes">
                        <ComptesPersonnel />
                    </TabPanel>
                    <TabPanel v-if="permis('connexions')" value="connexions">
                        <JournalConnexions />
                    </TabPanel>
                </TabPanels>
            </Tabs>
        </div>
    </div>
</template>
