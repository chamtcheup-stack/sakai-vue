<script setup>
import EncaissementEcheance from '@/components/credit/EncaissementEcheance.vue';
import FormulaireRelance from '@/components/credit/FormulaireRelance.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant, nombre } from '@/service/format';
import { http } from '@/service/http';
import { canalRelance, etatPromesse, resultatRelance } from '@/service/libelles';
import { bilan, regrouperParPret, TRANCHES } from '@/service/recouvrement';
import { peut } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';

/**
 * Les impayés, un dossier par prêt : ses échéances échues et non payées (GET /api/echeances/en-retard, en une fois,
 * sans pagination), le montant en retard (acompte déduit), le retard de la plus ancienne et sa tranche. Les chiffres du
 * haut portent sur tous les impayés ; les filtres (tranche, client, dernière relance) ne trient que la liste, sans
 * nouvel appel. Les Finances encaissent depuis la ligne l'échéance la plus ancienne du prêt (règle du serveur) ; la
 * liste se relit ensuite, le reçu reste à l'écran jusqu'à « Fermer le reçu ». Chaque ligne montre la dernière relance du
 * prêt et l'état de sa promesse (GET /api/relances/dernieres) ; les Engagements notent une relance depuis la ligne.
 */
const TAILLE = 20;
// Plus le retard est long, plus l'état est grave (une icône et un libellé : jamais la couleur seule)
const NIVEAUX = { '1 à 30 jours': 'attention', '31 à 60 jours': 'serieux', '61 à 90 jours': 'serieux', '91 à 180 jours': 'critique', 'Plus de 180 jours': 'critique' };
// Le filtre « Dernière relance » : un prêt jamais relancé, ou l'état de la promesse de sa dernière relance
const SUIVIS = [
    { valeur: 'JAMAIS', libelle: 'Jamais relancé' },
    { valeur: 'NON_TENUE', libelle: 'Promesse non tenue' },
    { valeur: 'A_VENIR', libelle: 'Promesse à venir' }
];

const toast = useToast();

const echeances = ref([]);
const aujourdhui = ref(new Date());
const chargement = ref(true);
const charge = ref(false);
const erreur = ref('');
const filtres = reactive({ tranche: null, idClient: null, relance: null });
// La dernière relance de chaque prêt en retard, par numéro de prêt ; « relancesLues » : lue au moins une fois (sans
// elle, « Jamais relancé » serait une affirmation gratuite)
const dernieres = ref(new Map());
const relancesLues = ref(false);
const erreurRelances = ref('');
const fenetreRelance = reactive({ visible: false, pret: null });
const premiere = ref(0);
const encaissement = reactive({ dossier: null, echeance: null, pret: null, lecture: false, erreur: '', recu: false });
const titreEncaissement = ref(null);
let numero = 0;
let numeroRelances = 0;

const pluriel = (n, mot) => `${nombre(n)} ${mot}${n > 1 ? 's' : ''}`;

const dossiers = computed(() => regrouperParPret(echeances.value, aujourdhui.value));
const chiffres = computed(() => bilan(dossiers.value));
const filtre = computed(() => !!(filtres.tranche || filtres.idClient || filtres.relance));
// Chaque dossier avec sa dernière relance (null : jamais relancé)
const avecRelance = computed(() => dossiers.value.map((d) => ({ ...d, relance: dernieres.value.get(d.idPret) ?? null })));
const suivi = (dossier) => (dossier.relance ? dossier.relance.etatPromesse : 'JAMAIS');
const affiches = computed(() => avecRelance.value.filter((d) => (!filtres.tranche || d.tranche === filtres.tranche) && (!filtres.idClient || d.idClient === filtres.idClient) && (!filtres.relance || suivi(d) === filtres.relance)));
const cartes = computed(() => affiches.value.slice(premiere.value, premiere.value + TAILLE));
// Un encaissement en cours (saisie ou vérification) : les autres lignes attendent ; après le reçu, elles reprennent
const occupe = computed(() => !!encaissement.echeance && !encaissement.recu);

const tuiles = computed(() => {
    const nombreEcheances = dossiers.value.reduce((somme, d) => somme + d.nombre, 0);
    return [
        { libelle: 'Montant en retard', valeur: montant(chiffres.value.montant), detail: `${pluriel(nombreEcheances, 'échéance')} en retard` },
        { libelle: 'Prêts en retard', valeur: nombre(chiffres.value.prets), detail: dossiers.value.length ? `Le plus ancien : ${pluriel(dossiers.value[0].jours, 'jour')} de retard` : '' },
        { libelle: 'Clients concernés', valeur: nombre(chiffres.value.clients) }
    ];
});
const consigne = computed(() => {
    if (peut('ENCAISSER_ECHEANCES')) {
        return ' : la plus ancienne de chaque prêt s’encaisse depuis sa ligne.';
    }
    return peut('RELANCER_IMPAYES') ? ' : chaque relance d’un client se note depuis la ligne de son prêt.' : '.';
});
const tuilesTranches = computed(() => chiffres.value.parTranche.map((t) => ({ libelle: t.tranche, valeur: montant(t.montant), detail: t.prets ? pluriel(t.prets, 'prêt') : 'Aucun prêt' })));

const resume = computed(() => {
    const n = affiches.value.length;
    if (!filtre.value) {
        return `${pluriel(n, 'prêt')} en retard`;
    }
    const total = affiches.value.reduce((somme, d) => somme + d.montant, 0);
    return `${nombre(n)} ${n > 1 ? 'prêts' : 'prêt'} sur ${nombre(dossiers.value.length)} · ${montant(total)} en retard`;
});

// Les noms des clients vus sur la page : un client filtré garde son nom après l'encaissement de son dernier impayé
const nomsVus = new Map();
watch(dossiers, (liste) => liste.forEach((d) => nomsVus.set(d.idClient, d.nomClient)), { immediate: true });
const clients = computed(() => {
    const prets = new Map();
    for (const d of dossiers.value) {
        prets.set(d.idClient, (prets.get(d.idClient) ?? 0) + 1);
    }
    if (filtres.idClient && !prets.has(filtres.idClient)) {
        prets.set(filtres.idClient, 0);
    }
    return [...prets.entries()]
        .map(([idClient, n]) => ({ valeur: idClient, nom: nomsVus.get(idClient) || `Client n° ${idClient}`, n }))
        .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
        .map(({ valeur, nom, n }) => ({ valeur, libelle: `${nom} (${n ? pluriel(n, 'prêt') : 'aucun prêt en retard'})` }));
});

/** Les numéros des échéances en retard d'un prêt : « n° 4 », « n° 2 et 3 », « n° 1 à 5 » (elles se suivent : elles se paient dans l'ordre). */
function numeros(dossier) {
    const liste = dossier.echeances
        .map((e) => e.numeroEcheance)
        .filter((n) => n != null)
        .sort((a, b) => a - b);
    if (liste.length <= 1) {
        return liste.length ? `n° ${liste[0]}` : '';
    }
    if (liste.length === 2) {
        return `n° ${liste[0]} et ${liste[1]}`;
    }
    const suivies = liste.every((n, i) => i === 0 || n === liste[i - 1] + 1);
    return suivies ? `n° ${liste[0]} à ${liste.at(-1)}` : `n° ${liste.join(', ')}`;
}

const lienPret = (dossier) => ({ path: '/prets', query: { pret: dossier.idPret } });
const lienClient = (dossier) => ({ path: '/clients', query: { client: dossier.idClient } });

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    chargerRelances();
    try {
        const { data } = await http.get('/echeances/en-retard');
        if (lecture === numero) {
            echeances.value = data ?? [];
            aujourdhui.value = new Date();
            erreur.value = '';
            charge.value = true;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            erreur.value = e.message;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
}

// Une lecture des relances qui échoue garde les précédentes et le dit ; la liste des impayés reste utilisable
async function chargerRelances() {
    const lecture = ++numeroRelances;
    try {
        const { data } = await http.get('/relances/dernieres');
        if (lecture === numeroRelances) {
            dernieres.value = new Map((data ?? []).map((r) => [r.idPret, r]));
            relancesLues.value = true;
            erreurRelances.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numeroRelances) {
            erreurRelances.value = e.message;
        }
    }
}

// Les filtres ramènent à la première page ; une liste qui rétrécit (après un encaissement) garde une page qui existe
watch(
    () => [filtres.tranche, filtres.idClient, filtres.relance],
    () => (premiere.value = 0)
);
watch(
    () => affiches.value.length,
    (n) => {
        if (premiere.value >= n) {
            premiere.value = Math.max(0, Math.floor((n - 1) / TAILLE) * TAILLE);
        }
    }
);

// L'échéance à encaisser est la plus ancienne du prêt (la première du dossier) ; le prêt donne le client et son compte
async function encaisser(dossier) {
    const echeance = dossier.echeances[0];
    Object.assign(encaissement, { dossier, echeance, pret: null, lecture: true, erreur: '', recu: false });
    await nextTick();
    titreEncaissement.value?.focus();
    const courante = () => encaissement.echeance === echeance;
    try {
        const { data } = await http.get(`/prets/${dossier.idPret}`);
        if (courante()) {
            encaissement.pret = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (courante()) {
            encaissement.erreur = e.message;
        }
    } finally {
        if (courante()) {
            encaissement.lecture = false;
        }
    }
}

function apresEncaissement() {
    encaissement.recu = true;
    charger();
}

function fermerEncaissement() {
    Object.assign(encaissement, { dossier: null, echeance: null, pret: null, lecture: false, erreur: '', recu: false });
}

function relancer(dossier) {
    Object.assign(fenetreRelance, { visible: true, pret: { idPret: dossier.idPret, numeroPret: dossier.numeroPret, nomClient: dossier.nomClient } });
}

// La relance est notée : les dernières relances se relisent (l'état de la promesse est calculé par le serveur)
function apresRelance(relance) {
    const promise = relance?.datePromesse ? ` pour le ${date(relance.datePromesse)}` : '';
    toast.add({ severity: 'success', summary: 'Relance notée', detail: `${fenetreRelance.pret.numeroPret || `Prêt n° ${fenetreRelance.pret.idPret}`} : ${resultatRelance(relance?.resultat)}${promise}.`, life: 6000 });
    chargerRelances();
}

onMounted(charger);
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete pas-a-imprimer">
            <div class="flex flex-col gap-1">
                <h1>Recouvrement</h1>
                <p>Les échéances échues et non payées au {{ date(aujourdhui) }}, regroupées par prêt{{ consigne }}</p>
            </div>
        </div>

        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle" class="pas-a-imprimer">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>
        <Message v-if="erreurRelances" severity="warn" icon="pi pi-exclamation-triangle" class="pas-a-imprimer">
            Les relances n’ont pas pu être lues : {{ erreurRelances }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="chargerRelances" />
        </Message>

        <Skeleton v-if="!charge && chargement" height="12rem" />
        <template v-else-if="charge">
            <section class="tuiles pas-a-imprimer" aria-label="Chiffres du recouvrement">
                <Tuile v-for="t in tuiles" :key="t.libelle" v-bind="t" />
            </section>

            <section class="flex flex-col gap-3 pas-a-imprimer" aria-labelledby="titre-tranches">
                <h2 id="titre-tranches" class="titre-section">Par tranche de retard</h2>
                <div class="tuiles tuiles-montants">
                    <Tuile v-for="t in tuilesTranches" :key="t.libelle" v-bind="t" />
                </div>
            </section>

            <!-- L'encaissement s'ouvre ici, au-dessus de la liste ; son reçu est la seule zone à imprimer de la page -->
            <section v-if="encaissement.echeance" id="encaissement-recouvrement" class="card flex flex-col gap-4" aria-labelledby="titre-encaissement-recouvrement">
                <h2 id="titre-encaissement-recouvrement" ref="titreEncaissement" tabindex="-1" class="titre-section pas-a-imprimer">Encaisser une échéance du prêt {{ encaissement.dossier.numeroPret || `n° ${encaissement.dossier.idPret}` }}</h2>
                <Skeleton v-if="encaissement.lecture" height="6rem" />
                <Message v-else-if="encaissement.erreur" severity="error" icon="pi pi-exclamation-circle">
                    {{ encaissement.erreur }}
                    <Button label="Fermer" link class="ml-2 p-0" @click="fermerEncaissement" />
                </Message>
                <EncaissementEcheance v-else-if="encaissement.pret" :key="encaissement.echeance.idEcheance" :pret="encaissement.pret" :echeance="encaissement.echeance" @encaissee="apresEncaissement" @fermer="fermerEncaissement" />
            </section>

            <div id="liste-recouvrement" class="card flex flex-col gap-4 pas-a-imprimer">
                <p v-if="dossiers.length === 0" class="m-0">Aucune échéance en retard : toutes les échéances échues sont payées.</p>
                <template v-else>
                    <form role="search" aria-label="Filtrer les impayés" class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end" @submit.prevent>
                        <div class="flex flex-col gap-2">
                            <label id="tranche-recouvrement-libelle" for="tranche-recouvrement" class="font-medium">Tranche de retard</label>
                            <Select v-model="filtres.tranche" label-id="tranche-recouvrement" aria-labelledby="tranche-recouvrement-libelle" :options="TRANCHES" placeholder="Toutes" show-clear fluid />
                        </div>
                        <div class="flex flex-col gap-2">
                            <label id="client-recouvrement-libelle" for="client-recouvrement" class="font-medium">Client</label>
                            <Select
                                v-model="filtres.idClient"
                                label-id="client-recouvrement"
                                aria-labelledby="client-recouvrement-libelle"
                                :options="clients"
                                option-label="libelle"
                                option-value="valeur"
                                placeholder="Tous"
                                show-clear
                                filter
                                filter-placeholder="Rechercher un client"
                                empty-filter-message="Aucun client"
                                fluid
                            />
                        </div>
                        <div class="flex flex-col gap-2">
                            <label id="relance-recouvrement-libelle" for="relance-recouvrement" class="font-medium">Dernière relance</label>
                            <Select
                                v-model="filtres.relance"
                                label-id="relance-recouvrement"
                                aria-labelledby="relance-recouvrement-libelle"
                                :options="SUIVIS"
                                option-label="libelle"
                                option-value="valeur"
                                placeholder="Toutes"
                                show-clear
                                :disabled="!relancesLues"
                                fluid
                            />
                        </div>
                    </form>

                    <p class="text-muted-color m-0" aria-live="polite">{{ resume }}</p>

                    <!-- Grand écran : tableau. « hidden » est sur un cadre : le style de DataTable l'emporterait sur elle -->
                    <div class="hidden md:block">
                        <DataTable v-model:first="premiere" :value="affiches" paginator :rows="TAILLE" :loading="chargement" data-key="idPret" sort-field="jours" :sort-order="-1" striped-rows>
                            <template #empty>Aucun prêt en retard ne correspond à ces filtres.</template>
                            <Column field="numeroPret" header="Prêt" sortable>
                                <template #body="{ data }">
                                    <router-link :to="lienPret(data)" class="font-medium whitespace-nowrap">{{ data.numeroPret || `n° ${data.idPret}` }}</router-link>
                                </template>
                            </Column>
                            <Column field="nomClient" header="Client" sortable>
                                <template #body="{ data }">
                                    <router-link v-if="peut('CONSULTER_CLIENTS') && data.idClient" :to="lienClient(data)">{{ data.nomClient || 'Fiche du client' }}</router-link>
                                    <template v-else>{{ data.nomClient || '—' }}</template>
                                </template>
                            </Column>
                            <Column field="nombre" header="Échéances en retard" sortable>
                                <template #body="{ data }">
                                    <span class="flex flex-col">
                                        <span>{{ nombre(data.nombre) }}</span>
                                        <small class="text-muted-color whitespace-nowrap">{{ numeros(data) }}</small>
                                    </span>
                                </template>
                            </Column>
                            <Column field="montant" header="Montant en retard" sortable>
                                <template #body="{ data }">
                                    <span class="whitespace-nowrap">{{ montant(data.montant) }}</span>
                                </template>
                            </Column>
                            <!-- Le retard, la date de la plus ancienne échéance et la tranche en une colonne : le tableau tient à 1280 px avec ses actions -->
                            <Column field="jours" header="Retard" sortable>
                                <template #body="{ data }">
                                    <span class="flex flex-col items-start gap-1">
                                        <span class="whitespace-nowrap">{{ pluriel(data.jours, 'jour') }}</span>
                                        <small class="text-muted-color whitespace-nowrap">depuis le {{ date(data.plusAncienne) }}</small>
                                        <Statut :niveau="NIVEAUX[data.tranche]" :libelle="data.tranche" />
                                    </span>
                                </template>
                            </Column>
                            <Column header="Dernière relance">
                                <template #body="{ data }">
                                    <span v-if="!relancesLues" class="text-muted-color">—</span>
                                    <span v-else-if="data.relance" class="flex flex-col items-start gap-1">
                                        <span class="whitespace-nowrap">{{ date(data.relance.dateRelance) }} · {{ canalRelance(data.relance.canal) }}</span>
                                        <small class="text-muted-color"
                                            >{{ resultatRelance(data.relance.resultat) }}<template v-if="data.relance.datePromesse"> pour le {{ date(data.relance.datePromesse) }}</template></small
                                        >
                                        <Statut v-if="data.relance.etatPromesse" v-bind="etatPromesse(data.relance.etatPromesse)" />
                                    </span>
                                    <span v-else class="text-muted-color whitespace-nowrap">Jamais relancé</span>
                                </template>
                            </Column>
                            <Column v-if="peut('ENCAISSER_ECHEANCES') || peut('RELANCER_IMPAYES')">
                                <template #header><span class="sr-only">Actions</span></template>
                                <template #body="{ data }">
                                    <span class="flex flex-wrap gap-2">
                                        <Button v-if="peut('ENCAISSER_ECHEANCES')" label="Encaisser" icon="pi pi-wallet" size="small" :disabled="occupe" @click="encaisser(data)" />
                                        <Button v-if="peut('RELANCER_IMPAYES')" label="Relancer" icon="pi pi-megaphone" size="small" @click="relancer(data)" />
                                    </span>
                                </template>
                            </Column>
                        </DataTable>
                    </div>

                    <!-- Téléphone : une carte par prêt -->
                    <div class="md:hidden flex flex-col gap-3">
                        <p v-if="affiches.length === 0" class="text-muted-color m-0">Aucun prêt en retard ne correspond à ces filtres.</p>
                        <ul v-else class="flex flex-col gap-3 m-0 p-0 list-none">
                            <li v-for="dossier in cartes" :key="dossier.idPret" class="carte-dossier">
                                <span class="flex flex-wrap items-center justify-between gap-2">
                                    <router-link :to="lienPret(dossier)" class="font-semibold">{{ dossier.numeroPret || `Prêt n° ${dossier.idPret}` }}</router-link>
                                    <Statut :niveau="NIVEAUX[dossier.tranche]" :libelle="dossier.tranche" />
                                </span>
                                <router-link v-if="peut('CONSULTER_CLIENTS') && dossier.idClient" :to="lienClient(dossier)" class="text-sm">{{ dossier.nomClient || 'Fiche du client' }}</router-link>
                                <span v-else class="text-sm text-muted-color">{{ dossier.nomClient || '—' }}</span>
                                <span class="font-medium">{{ montant(dossier.montant) }} · {{ pluriel(dossier.nombre, 'échéance') }} ({{ numeros(dossier) }})</span>
                                <span class="text-sm text-muted-color">La plus ancienne du {{ date(dossier.plusAncienne) }} : {{ pluriel(dossier.jours, 'jour') }} de retard</span>
                                <template v-if="relancesLues">
                                    <span v-if="dossier.relance" class="flex flex-wrap items-center gap-2 text-sm">
                                        <span
                                            >Relancé le {{ date(dossier.relance.dateRelance) }} ({{ canalRelance(dossier.relance.canal) }}) : {{ resultatRelance(dossier.relance.resultat)
                                            }}<template v-if="dossier.relance.datePromesse"> pour le {{ date(dossier.relance.datePromesse) }}</template></span
                                        >
                                        <Statut v-if="dossier.relance.etatPromesse" v-bind="etatPromesse(dossier.relance.etatPromesse)" />
                                    </span>
                                    <span v-else class="text-sm text-muted-color">Jamais relancé</span>
                                </template>
                                <span v-if="peut('ENCAISSER_ECHEANCES') || peut('RELANCER_IMPAYES')" class="flex flex-wrap gap-2 mt-1">
                                    <Button v-if="peut('ENCAISSER_ECHEANCES')" label="Encaisser" icon="pi pi-wallet" size="small" :disabled="occupe" @click="encaisser(dossier)" />
                                    <Button v-if="peut('RELANCER_IMPAYES')" label="Relancer" icon="pi pi-megaphone" size="small" @click="relancer(dossier)" />
                                </span>
                            </li>
                        </ul>
                        <Paginator
                            v-if="affiches.length > TAILLE"
                            :rows="TAILLE"
                            :total-records="affiches.length"
                            :first="premiere"
                            template="PrevPageLink CurrentPageReport NextPageLink"
                            current-page-report-template="Page {currentPage} sur {totalPages}"
                            @page="(e) => (premiere = e.first)"
                        />
                    </div>
                </template>
            </div>
        </template>

        <FormulaireRelance v-if="peut('RELANCER_IMPAYES')" v-model:visible="fenetreRelance.visible" :pret="fenetreRelance.pret" @enregistree="apresRelance" />
    </div>
</template>

<style scoped>
.carte-dossier {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}
</style>
