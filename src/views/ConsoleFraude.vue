<script setup>
import CarteAlerte from '@/components/fraude/CarteAlerte.vue';
import OutilsFraude from '@/components/fraude/OutilsFraude.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { useDirect } from '@/service/direct';
import { ErreurApi } from '@/service/erreurs';
import { montant, nombre, pourcent } from '@/service/format';
import { http } from '@/service/http';
import { resumeLiaison } from '@/service/liaison';
import { etatDirect } from '@/service/libelles';
import { peut, session } from '@/service/session';
import { computed, onMounted, reactive, ref } from 'vue';

/**
 * La console du Fraud Watcher : les alertes ouvertes, les plus urgentes d'abord, reçues en direct (WebSocket et STOMP),
 * les chiffres des 30 derniers jours et l'état de la liaison avec le service d'apprentissage. Le Secrétariat prend une
 * alerte en charge, puis la classe : fraude confirmée ou faux positif, une décision définitive qui sert aussi d'exemple
 * au modèle supervisé. L'administrateur lit seulement.
 */
const OUVERTES = ['Nouvelle', 'En revue'];

const alertes = ref([]);
const statistiques = ref(null);
const liaison = ref(null);
const erreurs = reactive({ alertes: '', statistiques: '', liaison: '' });
const chargement = ref(false);
const reussite = ref('');
const refus = ref('');
const enCours = ref(null);

// Les plus urgentes d'abord : le score, puis celle qui attend depuis le plus longtemps (comme le serveur)
const parUrgence = (a, b) => b.scoreRisque - a.scoreRisque || String(a.dateCreation).localeCompare(String(b.dateCreation));

// Un message sans détail (lecture en échec au serveur) garde celui déjà affiché
function avec(liste, alerte) {
    const ancienne = liste.find((a) => a.idAlerte === alerte.idAlerte);
    const reste = liste.filter((a) => a.idAlerte !== alerte.idAlerte);
    if (!OUVERTES.includes(alerte.statut)) {
        return reste;
    }
    const complete = { ...alerte, operation: alerte.operation ?? ancienne?.operation ?? null, nomClient: alerte.nomClient ?? ancienne?.nomClient ?? null };
    return [...reste, complete].sort(parUrgence);
}

// Les alertes reçues pendant une lecture de la liste sont plus récentes qu'elle : elles sont rejouées par-dessus
let recuesPendantLecture = null;

function placer(alerte) {
    recuesPendantLecture?.set(alerte.idAlerte, alerte);
    alertes.value = avec(alertes.value, alerte);
}

async function lire(chemin, cible, cle) {
    try {
        cible.value = (await http.get(chemin)).data;
        erreurs[cle] = '';
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        erreurs[cle] = e.message;
    }
}

async function chargerAlertes() {
    const recues = new Map();
    recuesPendantLecture = recues;
    try {
        let liste = (await http.get('/fraude/alertes')).data ?? [];
        for (const alerte of recues.values()) {
            liste = avec(liste, alerte);
        }
        alertes.value = [...liste].sort(parUrgence);
        erreurs.alertes = '';
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        erreurs.alertes = e.message;
    } finally {
        if (recuesPendantLecture === recues) {
            recuesPendantLecture = null;
        }
    }
}

const chargerStatistiques = () => lire('/fraude/statistiques', statistiques, 'statistiques');
const chargerLiaison = () => lire('/fraude/connexion-ml', liaison, 'liaison');

async function recharger() {
    chargement.value = true;
    try {
        await Promise.all([chargerAlertes(), chargerStatistiques(), chargerLiaison()]);
    } finally {
        chargement.value = false;
    }
}

// ----- Le direct -----
function surAlerte(message) {
    if (message?.alerte?.idAlerte) {
        placer(message.alerte);
        chargerStatistiques();
    }
}

const direct = useDirect(
    {
        '/topic/fraude/alertes': surAlerte,
        '/topic/fraude/connexion-ml': (message) => (liaison.value = message?.connexion ?? liaison.value)
    },
    { surReprise: recharger }
);
const statutDirect = computed(() => etatDirect(direct.etat));

// ----- Prise en charge et décision -----
function annoncer(texteReussite = '', texteRefus = '') {
    reussite.value = texteReussite;
    refus.value = texteRefus;
}

async function prendre(alerte) {
    annoncer();
    enCours.value = alerte.idAlerte;
    try {
        placer((await http.post(`/fraude/alertes/${alerte.idAlerte}/prendre-en-charge`)).data);
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        // Prise ou traitée entre-temps par un autre analyste : la liste relue montre où elle en est
        annoncer('', `Alerte n° ${alerte.idAlerte} : ${e.message}`);
        await chargerAlertes();
    } finally {
        enCours.value = null;
    }
}

const DECISIONS = {
    Confirmée: { titre: 'Confirmer la fraude', bouton: 'Confirmer la fraude', icone: 'pi pi-exclamation-triangle', danger: true, classee: 'fraude confirmée' },
    'Faux positif': { titre: 'Classer en faux positif', bouton: 'Confirmer le faux positif', icone: 'pi pi-check', danger: false, classee: 'faux positif' }
};
const decision = reactive({ visible: false, alerte: null, valeur: 'Confirmée' });
const occupeDecision = ref(false);
// L'alerte est en revue chez un autre analyste : la boîte de dialogue le rappelle
const priseParUnAutre = computed(() => {
    const a = decision.alerte;
    if (!a || a.statut !== 'En revue' || a.idUtilisateurTraitant == null || a.idUtilisateurTraitant === session.profil?.id) {
        return '';
    }
    return a.nomAnalyste || `l’utilisateur n° ${a.idUtilisateurTraitant}`;
});

function demanderDecision(alerte, valeur) {
    annoncer();
    Object.assign(decision, { visible: true, alerte, valeur });
}

async function decider() {
    const { alerte, valeur } = decision;
    occupeDecision.value = true;
    try {
        const traitee = (await http.post(`/fraude/alertes/${alerte.idAlerte}/traiter`, { decision: valeur })).data;
        decision.visible = false;
        placer(traitee?.idAlerte ? traitee : { ...alerte, statut: valeur });
        annoncer(`Alerte n° ${alerte.idAlerte} classée : ${DECISIONS[valeur].classee}.`);
        chargerStatistiques();
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        decision.visible = false;
        annoncer('', `Alerte n° ${alerte.idAlerte} : ${e.message}`);
        await chargerAlertes();
    } finally {
        occupeDecision.value = false;
    }
}

// ----- Chiffres -----
const tuiles = computed(() => {
    const s = statistiques.value;
    const liste = [{ libelle: 'Alertes ouvertes', valeur: nombre(alertes.value.length), detail: `${nombre(alertes.value.filter((a) => a.statut === 'Nouvelle').length)} à prendre en charge` }];
    if (s) {
        const parNiveau = s.parNiveau ?? {};
        const parOrigine = s.parOrigine ?? {};
        const traitees = (s.confirmees ?? 0) + (s.fauxPositifs ?? 0);
        liste.push(
            {
                libelle: 'Alertes sur 30 jours',
                valeur: nombre((parNiveau.ELEVE ?? 0) + (parNiveau.MOYEN ?? 0)),
                detail: `${nombre(parNiveau.ELEVE ?? 0)} élevées, ${nombre(parNiveau.MOYEN ?? 0)} moyennes · règles ${nombre(parOrigine.REGLES ?? 0)}, modèle ${nombre(parOrigine.ML ?? 0)}, les deux ${nombre(parOrigine['REGLES+ML'] ?? 0)}`
            },
            { libelle: 'Fraudes confirmées', valeur: nombre(s.confirmees), detail: 'Sur 30 jours' },
            { libelle: 'Faux positifs', valeur: nombre(s.fauxPositifs), detail: traitees > 0 ? `${pourcent((s.tauxFauxPositifs ?? 0) / 100)} des alertes traitées` : 'Aucune alerte traitée' }
        );
    }
    const l = resumeLiaison(liaison.value);
    if (l) {
        liste.push({ libelle: 'Service d’apprentissage', ...l });
    }
    return liste;
});

onMounted(recharger);
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Console de fraude</h1>
                <p>{{ peut('TRAITER_FRAUDE') ? 'Les alertes du Fraud Watcher en direct : prise en charge et décision.' : 'Les alertes du Fraud Watcher en direct, en lecture.' }}</p>
            </div>
            <div class="flex items-center gap-3">
                <Statut v-if="statutDirect" v-bind="statutDirect" :title="direct.raison || undefined" />
                <Button icon="pi pi-refresh" text rounded aria-label="Tout relire" :loading="chargement" @click="recharger" />
            </div>
        </div>

        <div class="tuiles">
            <Tuile v-for="t in tuiles" :key="t.libelle" v-bind="t" />
        </div>
        <Message v-if="erreurs.statistiques" severity="warn" icon="pi pi-exclamation-triangle">Chiffres : {{ erreurs.statistiques }}</Message>
        <Message v-if="erreurs.liaison" severity="warn" icon="pi pi-exclamation-triangle">Service d’apprentissage : {{ erreurs.liaison }}</Message>

        <section class="flex flex-col gap-4" aria-labelledby="titre-alertes-fraude">
            <h2 id="titre-alertes-fraude" class="titre-section">Alertes ouvertes</h2>
            <Message v-if="reussite" severity="success" icon="pi pi-check-circle">{{ reussite }}</Message>
            <Message v-if="refus" severity="error" icon="pi pi-exclamation-circle">{{ refus }}</Message>
            <Message v-if="erreurs.alertes" severity="error" icon="pi pi-exclamation-circle">
                {{ erreurs.alertes }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="chargerAlertes" />
            </Message>
            <p v-else-if="alertes.length === 0 && !chargement" class="card text-muted-color">Aucune alerte ouverte. Une nouvelle alerte s’affiche ici dès sa création.</p>
            <CarteAlerte v-for="alerte in alertes" :key="alerte.idAlerte" :alerte="alerte" :occupee="enCours === alerte.idAlerte" @prendre="prendre" @decider="demanderDecision" />
        </section>

        <OutilsFraude v-if="peut('TRAITER_FRAUDE')" @alerte="placer" @rattrapage="recharger" />

        <Dialog v-model:visible="decision.visible" modal :header="DECISIONS[decision.valeur].titre" class="w-full max-w-lg mx-4" :closable="!occupeDecision" :close-on-escape="!occupeDecision">
            <div v-if="decision.alerte" class="flex flex-col gap-4">
                <p>
                    Alerte n° {{ decision.alerte.idAlerte }}<template v-if="decision.alerte.nomClient"> · {{ decision.alerte.nomClient }}</template
                    ><template v-if="decision.alerte.operation"> · {{ decision.alerte.operation.type }} de {{ montant(decision.alerte.operation.montant) }}</template
                    >.
                </p>
                <p v-if="priseParUnAutre">Cette alerte est en revue par {{ priseParUnAutre }} : votre décision la classe à sa place.</p>
                <p>La décision est définitive : l’alerte quitte la liste des alertes ouvertes. Elle sert aussi d’exemple au modèle supervisé pour ses prochains apprentissages.</p>
            </div>
            <template #footer>
                <Button label="Revenir" text severity="secondary" :disabled="occupeDecision" @click="decision.visible = false" />
                <Button :label="DECISIONS[decision.valeur].bouton" :icon="DECISIONS[decision.valeur].icone" :severity="DECISIONS[decision.valeur].danger ? 'danger' : undefined" :loading="occupeDecision" @click="decider" />
            </template>
        </Dialog>
    </div>
</template>
