<script setup>
import EncaissementEcheance from '@/components/credit/EncaissementEcheance.vue';
import Echeancier from '@/components/credit/Echeancier.vue';
import FormulaireGarantie from '@/components/credit/FormulaireGarantie.vue';
import HistoriqueRelances from '@/components/credit/HistoriqueRelances.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant, nombre, taux } from '@/service/format';
import { http } from '@/service/http';
import { statutPret, TYPES_GARANTIE } from '@/service/libelles';
import { peut } from '@/service/session';
import { joursDeRetard, resteEcheance } from '@/service/recouvrement';
import { computed, reactive, ref, watch } from 'vue';

/**
 * La fiche d'un prêt : ses conditions (client, produit, valideur, compte de déblocage), ses chiffres (mensualité, payé,
 * reste dû, prochaine échéance), son échéancier imprimable, ses garanties et ses relances. Les Finances y encaissent
 * l'échéance due (la plus ancienne non payée) ; le reçu prend alors la place de l'échéancier à l'impression. Les
 * Engagements ajoutent et modifient les garanties d'un prêt en cours ; remboursé, ses garanties ne changent plus.
 */
const props = defineProps({ idPret: { type: Number, required: true } });
const emit = defineEmits(['fermer', 'modifie']);

const pret = ref(null);
const echeances = ref([]);
const garanties = ref([]);
const chargement = ref(true);
const erreur = ref('');
const erreurEcheances = ref('');
const erreurGaranties = ref('');
const encaissement = reactive({ echeance: null, recu: false });
const historique = ref(null);
let numero = 0;

const enCours = computed(() => (pret.value?.statut ?? 'ACTIF').toUpperCase() === 'ACTIF');
const triees = computed(() => [...echeances.value].sort((a, b) => (a.numeroEcheance ?? 0) - (b.numeroEcheance ?? 0)));
const aPayer = computed(() => triees.value.filter((e) => e.statutPaiement !== 'PAYEE'));
const prochaine = computed(() => aPayer.value[0] ?? null);
// Seule la plus ancienne échéance non payée s'encaisse (règle du serveur), et pas pendant un encaissement
const encaissable = computed(() => (peut('ENCAISSER_ECHEANCES') && enCours.value && !encaissement.echeance ? (prochaine.value?.idEcheance ?? null) : null));

// Garanties : les Engagements en ajoutent et en modifient tant que le prêt est en cours (règle du serveur)
const garantiesModifiables = computed(() => peut('GERER_PRETS') && enCours.value);
const rembourse = computed(() => (pret.value?.statut ?? '').toUpperCase() === 'REMBOURSE');
// En suggestion : les types courants, puis ceux déjà présents sur ce prêt, sans doublon
const typesProposes = computed(() => [...new Set([...TYPES_GARANTIE, ...garanties.value.map((g) => g.typeGarantie?.trim()).filter(Boolean)])]);
const fenetreGarantie = reactive({ visible: false, garantie: null });

const pluriel = (n, mot) => `${nombre(n)} ${mot}${n > 1 ? 's' : ''}`;
const tuiles = computed(() => {
    const payees = triees.value.length - aPayer.value.length;
    const retard = prochaine.value ? joursDeRetard(prochaine.value.dateEcheance) : 0;
    return [
        { libelle: 'Mensualité', valeur: montant(triees.value[0]?.montantDu) },
        { libelle: 'Payé', valeur: montant(triees.value.reduce((somme, e) => somme + Number(e.montantPaye ?? 0), 0)), detail: `${pluriel(payees, 'échéance')} sur ${nombre(triees.value.length)}` },
        { libelle: 'Reste dû', valeur: montant(triees.value.reduce((somme, e) => somme + resteEcheance(e), 0)), detail: `${pluriel(aPayer.value.length, 'échéance')} à payer` },
        prochaine.value
            ? {
                  libelle: 'Prochaine échéance',
                  valeur: date(prochaine.value.dateEcheance),
                  detail: `n° ${prochaine.value.numeroEcheance} · ${montant(resteEcheance(prochaine.value))}`,
                  ...(retard > 0 ? { niveau: 'critique', etat: `En retard de ${pluriel(retard, 'jour')}` } : {})
              }
            : { libelle: 'Prochaine échéance', valeur: '—', detail: triees.value.length ? 'Toutes les échéances sont payées.' : '' }
    ];
});

async function lirePret(lecture) {
    try {
        const { data } = await http.get(`/prets/${props.idPret}`);
        if (lecture === numero) {
            pret.value = data;
            erreur.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            pret.value = null;
            erreur.value = e.statut === 404 ? 'Ce prêt n’existe pas, ou plus.' : e.message;
        }
    }
}

async function chargerEcheances(lecture = numero) {
    try {
        const { data } = await http.get(`/echeances/pret/${props.idPret}`);
        if (lecture === numero) {
            echeances.value = data ?? [];
            erreurEcheances.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            erreurEcheances.value = e.message;
        }
    }
}

async function chargerGaranties(lecture = numero) {
    try {
        const { data } = await http.get(`/garanties/pret/${props.idPret}`);
        if (lecture === numero) {
            garanties.value = data ?? [];
            erreurGaranties.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            erreurGaranties.value = e.message;
        }
    }
}

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    await lirePret(lecture);
    if (lecture === numero && pret.value) {
        await Promise.all([chargerEcheances(lecture), chargerGaranties(lecture)]);
    }
    if (lecture === numero) {
        chargement.value = false;
    }
}

watch(
    () => props.idPret,
    () => {
        Object.assign(encaissement, { echeance: null, recu: false });
        Object.assign(fenetreGarantie, { visible: false, garantie: null });
        echeances.value = [];
        garanties.value = [];
        charger();
    },
    { immediate: true }
);

function encaisser(echeance) {
    Object.assign(encaissement, { echeance, recu: false });
}

// L'échéance est payée : l'échéancier, le prêt (remboursé après la dernière) et les relances (une promesse peut devenir
// tenue) se relisent ; le reçu reste à l'écran
async function apresEncaissement() {
    encaissement.recu = true;
    emit('modifie');
    await Promise.all([lirePret(numero), chargerEcheances(numero), historique.value?.charger()]);
}

function fermerEncaissement() {
    Object.assign(encaissement, { echeance: null, recu: false });
}

/** Ouvre la fenêtre d'une garantie : null pour un ajout. */
function ouvrirGarantie(garantie = null) {
    Object.assign(fenetreGarantie, { visible: true, garantie });
}

// Le serveur a refusé à cause du prêt (remboursé entre-temps) : le prêt et ses garanties se relisent
async function apresRefusGarantie() {
    await Promise.all([lirePret(numero), chargerGaranties(numero)]);
}
</script>

<template>
    <section id="fiche-pret" class="flex flex-col gap-6" aria-labelledby="titre-fiche-pret">
        <div class="flex flex-col gap-1 min-w-0 pas-a-imprimer">
            <Button label="Retour à la liste" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
            <h2 id="titre-fiche-pret" class="break-words">{{ pret ? `Prêt ${pret.numeroPret}` : 'Fiche du prêt' }}</h2>
            <p v-if="pret" class="flex flex-wrap items-center gap-2 text-muted-color">
                <span>Accordé le {{ date(pret.dateOctroi) }}</span>
                <Statut v-bind="statutPret(pret.statut)" />
            </p>
        </div>

        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !pret" height="12rem" />
        <template v-else-if="pret">
            <div class="tuiles tuiles-montants pas-a-imprimer">
                <Tuile v-for="t in tuiles" :key="t.libelle" v-bind="t" />
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 pas-a-imprimer">
                <div class="card flex flex-col gap-4">
                    <h3 class="titre-section">Conditions</h3>
                    <dl class="fiche">
                        <div>
                            <dt>Client</dt>
                            <dd>
                                <router-link v-if="peut('CONSULTER_CLIENTS') && pret.idClient" :to="{ path: '/clients', query: { client: pret.idClient } }">{{ pret.nomClient || 'Fiche du client' }}</router-link>
                                <template v-else>{{ pret.nomClient || '—' }}</template>
                            </dd>
                        </div>
                        <div>
                            <dt>Produit</dt>
                            <dd>{{ pret.nomProduit || '—' }}</dd>
                        </div>
                        <div>
                            <dt>Montant accordé</dt>
                            <dd class="whitespace-nowrap">{{ montant(pret.montantAccorde) }}</dd>
                        </div>
                        <div>
                            <dt>Taux appliqué</dt>
                            <dd>{{ taux(pret.tauxApplique) }}</dd>
                        </div>
                        <div>
                            <dt>Durée</dt>
                            <dd>{{ pret.dureeMois ? `${pret.dureeMois} mois` : '—' }}</dd>
                        </div>
                        <div>
                            <dt>Accordé par</dt>
                            <dd>{{ pret.nomValideur || '—' }}</dd>
                        </div>
                        <div class="pleine-largeur">
                            <dt>Compte de déblocage</dt>
                            <dd>
                                <router-link v-if="peut('CONSULTER_COMPTES') && pret.idCompteDeblocage" :to="{ path: '/comptes', query: { compte: pret.idCompteDeblocage } }">{{ pret.numeroCompteDeblocage || 'Relevé du compte' }}</router-link>
                                <template v-else>{{ pret.numeroCompteDeblocage || '—' }}</template>
                            </dd>
                        </div>
                    </dl>
                </div>

                <div class="card flex flex-col gap-4">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h3 class="titre-section">Garanties</h3>
                        <Button v-if="garantiesModifiables" label="Ajouter une garantie" icon="pi pi-plus" size="small" outlined @click="ouvrirGarantie()" />
                    </div>
                    <Message v-if="erreurGaranties" severity="error" icon="pi pi-exclamation-circle">
                        {{ erreurGaranties }}
                        <Button label="Réessayer" link class="ml-2 p-0" @click="chargerGaranties()" />
                    </Message>
                    <p v-else-if="garanties.length === 0" class="text-muted-color m-0">Aucune garantie enregistrée pour ce prêt.</p>
                    <ul v-else class="flex flex-col gap-2 m-0 p-0 list-none">
                        <li v-for="garantie in garanties" :key="garantie.idGarantie" class="ligne-garantie">
                            <span class="flex flex-col min-w-0">
                                <span class="font-medium">{{ garantie.typeGarantie || 'Garantie' }}</span>
                                <small v-if="garantie.description" class="text-muted-color break-words">{{ garantie.description }}</small>
                            </span>
                            <span class="flex flex-col items-end">
                                <span class="font-medium whitespace-nowrap">{{ montant(garantie.valeurEstimee) }}</span>
                                <small v-if="garantie.dateEvaluation" class="text-muted-color whitespace-nowrap">évaluée le {{ date(garantie.dateEvaluation) }}</small>
                                <Button v-if="garantiesModifiables" label="Modifier" icon="pi pi-pencil" text size="small" class="mt-1" :aria-label="`Modifier la garantie ${garantie.typeGarantie || ''}`.trim()" @click="ouvrirGarantie(garantie)" />
                            </span>
                        </li>
                    </ul>
                    <p v-if="rembourse && peut('GERER_PRETS')" class="text-muted-color m-0">Prêt remboursé : ses garanties ne changent plus.</p>
                </div>
            </div>

            <HistoriqueRelances ref="historique" :id-pret="idPret" />

            <section v-if="encaissement.echeance" class="card flex flex-col gap-4" aria-labelledby="titre-encaissement">
                <h3 id="titre-encaissement" class="titre-section pas-a-imprimer">Encaisser une échéance</h3>
                <EncaissementEcheance :pret="pret" :echeance="encaissement.echeance" @encaissee="apresEncaissement" @fermer="fermerEncaissement" />
            </section>

            <Message v-if="erreurEcheances" severity="error" icon="pi pi-exclamation-circle">
                Échéancier : {{ erreurEcheances }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="chargerEcheances()" />
            </Message>
            <Echeancier v-else :pret="pret" :echeances="echeances" :imprimable="!encaissement.recu" :encaissable="encaissable" @encaisser="encaisser" />
        </template>

        <FormulaireGarantie v-if="peut('GERER_PRETS')" v-model:visible="fenetreGarantie.visible" :id-pret="idPret" :garantie="fenetreGarantie.garantie" :types="typesProposes" @enregistree="chargerGaranties()" @perimee="apresRefusGarantie" />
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
}

.fiche .pleine-largeur {
    grid-column: 1 / -1;
}

.ligne-garantie {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--surface-border);
}

.ligne-garantie:last-child {
    border-bottom: none;
}
</style>
