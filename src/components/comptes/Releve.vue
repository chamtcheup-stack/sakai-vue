<script setup>
import Champ from '@/components/Champ.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, dateHeure, montant, nombre } from '@/service/format';
import { http } from '@/service/http';
import { statutOperation } from '@/service/libelles';
import { computed, nextTick, reactive, ref, watch } from 'vue';

/**
 * Le relevé d'un compte sur une période (GET /api/comptes/{id}/releve?du=&au=) : solde au début et à la fin, total des
 * débits et des crédits, et chaque opération avec le solde qui la suit. Une opération annulée garde sa place, suivie de
 * la ligne qui la compense. « Imprimer » n'imprime que le relevé (feuille d'impression de sce.css).
 */
const props = defineProps({ compte: { type: Object, required: true } });

const PERIODES = [
    { valeur: 'mois', libelle: 'Ce mois-ci' },
    { valeur: 'trimestre', libelle: '3 derniers mois' },
    { valeur: 'annee', libelle: 'Cette année' },
    { valeur: 'tout', libelle: 'Tout l’historique' },
    { valeur: 'autre', libelle: 'Autre période' }
];

// Une date du jour local en AAAA-MM-JJ (toISOString passerait en heure universelle)
const iso = (jour) => `${jour.getFullYear()}-${String(jour.getMonth() + 1).padStart(2, '0')}-${String(jour.getDate()).padStart(2, '0')}`;

// Le même jour, n mois plus tôt (le 31 mai donne le 28 ou le 29 février)
function moisAvant(jour, n) {
    const cible = new Date(jour.getFullYear(), jour.getMonth() - n, 1);
    const dernier = new Date(cible.getFullYear(), cible.getMonth() + 1, 0).getDate();
    cible.setDate(Math.min(jour.getDate(), dernier));
    return cible;
}

function bornes(periode) {
    const aujourdhui = new Date();
    const au = iso(aujourdhui);
    switch (periode) {
        case 'mois':
            return { du: iso(new Date(aujourdhui.getFullYear(), aujourdhui.getMonth(), 1)), au };
        case 'trimestre':
            return { du: iso(moisAvant(aujourdhui, 3)), au };
        case 'annee':
            return { du: iso(new Date(aujourdhui.getFullYear(), 0, 1)), au };
        default:
            return {};
    }
}

const periode = ref('trimestre');
const dates = reactive({ du: '', au: '' });
const releve = ref(null);
const chargement = ref(false);
const erreurs = reactive({});
const message = ref('');
let numero = 0;

const devise = computed(() => props.compte.devise);
const periodeLue = computed(() => {
    const r = releve.value;
    if (r?.du && r?.au) {
        return `Du ${date(r.du)} au ${date(r.au)}`;
    }
    if (r?.du) {
        return `Depuis le ${date(r.du)}`;
    }
    return r?.au ? `Jusqu’au ${date(r.au)}` : 'Tout l’historique';
});
const imprimeLe = ref('');

async function charger() {
    const demande = ++numero;
    chargement.value = true;
    Object.keys(erreurs).forEach((champ) => delete erreurs[champ]);
    message.value = '';
    const params = periode.value === 'autre' ? { du: dates.du || undefined, au: dates.au || undefined } : bornes(periode.value);
    try {
        const lu = (await http.get(`/comptes/${props.compte.idCompte}/releve`, { params })).data;
        if (demande === numero) {
            releve.value = lu;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (demande === numero) {
            releve.value = null;
            Object.assign(erreurs, e.champs);
            // Une erreur de date s'affiche sous son champ, quand les dates sont à l'écran
            message.value = periode.value === 'autre' && Object.keys(e.champs).length > 0 ? '' : e.message;
        }
    } finally {
        if (demande === numero) {
            chargement.value = false;
        }
    }
}

// « Autre période » part des dates de la période affichée, et attend « Afficher »
watch(periode, (nouvelle, ancienne) => {
    if (nouvelle === 'autre') {
        Object.assign(dates, bornes(ancienne === 'tout' ? 'trimestre' : ancienne));
        return;
    }
    charger();
});
watch(
    () => dates.du,
    () => delete erreurs.du
);
watch(
    () => dates.au,
    () => delete erreurs.au
);
watch(() => props.compte.idCompte, charger, { immediate: true });

// La date d'impression s'écrit dans la page avant que le navigateur ne la fige pour l'imprimer
async function imprimer() {
    imprimeLe.value = dateHeure(new Date());
    await nextTick();
    window.print();
}
</script>

<template>
    <section class="card flex flex-col gap-5 zone-impression" aria-labelledby="titre-releve">
        <div class="flex flex-wrap items-end justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
                <p class="seulement-impression font-semibold">SCE · relevé imprimé le {{ imprimeLe }}</p>
                <h3 id="titre-releve" class="titre-section">Relevé du compte {{ compte.numeroCompte }}</h3>
                <p class="text-muted-color">{{ [compte.nomClient, compte.typeCompte, releve ? periodeLue : ''].filter(Boolean).join(' · ') }}</p>
            </div>
            <div class="flex flex-wrap items-end gap-3 pas-a-imprimer">
                <div class="flex flex-col gap-2">
                    <label id="periode-releve-libelle" for="periode-releve" class="font-medium">Période</label>
                    <Select v-model="periode" label-id="periode-releve" aria-labelledby="periode-releve-libelle" :options="PERIODES" option-label="libelle" option-value="valeur" class="w-56" />
                </div>
                <Button label="Imprimer" icon="pi pi-print" outlined :disabled="!releve" @click="imprimer" />
            </div>
        </div>

        <form v-if="periode === 'autre'" id="formulaire-releve" class="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-start pas-a-imprimer" novalidate @submit.prevent="charger">
            <Champ id="releve-du" libelle="Du" :erreur="erreurs.du">
                <InputText id="releve-du" v-model="dates.du" type="date" :invalid="!!erreurs.du" fluid />
            </Champ>
            <Champ id="releve-au" libelle="Au" :erreur="erreurs.au">
                <InputText id="releve-au" v-model="dates.au" type="date" :invalid="!!erreurs.au" fluid />
            </Champ>
            <!-- La marge est sur un cadre : le style du bouton l'emporterait sur elle -->
            <div class="sm:pt-8">
                <Button type="submit" label="Afficher" icon="pi pi-search" :loading="chargement" />
            </div>
        </form>

        <Message v-if="message" severity="error" icon="pi pi-exclamation-circle" class="pas-a-imprimer">
            {{ message }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !releve" height="8rem" />
        <template v-else-if="releve">
            <div class="tuiles tuiles-montants">
                <Tuile libelle="Solde au début" :valeur="montant(releve.soldeDebut, devise)" />
                <Tuile libelle="Total des crédits" :valeur="montant(releve.totalCredits, devise)" />
                <Tuile libelle="Total des débits" :valeur="montant(releve.totalDebits, devise)" />
                <Tuile libelle="Solde à la fin" :valeur="montant(releve.soldeFin, devise)" />
            </div>

            <p class="text-muted-color">{{ nombre(releve.nombreOperations) }} {{ releve.nombreOperations > 1 ? 'opérations' : 'opération' }}</p>

            <p v-if="!releve.operations?.length" class="text-muted-color">Aucune opération sur cette période.</p>
            <div v-else class="tableau-defilant">
                <table class="table-releve">
                    <thead>
                        <tr>
                            <th scope="col">Date</th>
                            <th scope="col">Opération</th>
                            <th scope="col" class="nombre">Débit</th>
                            <th scope="col" class="nombre">Crédit</th>
                            <th scope="col" class="nombre">Solde</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="ligne in releve.operations" :key="ligne.idTransaction" :class="{ annulee: ligne.statut === 'ANNULEE' }">
                            <td class="whitespace-nowrap">{{ dateHeure(ligne.date) }}</td>
                            <td>
                                <div class="flex flex-col gap-1">
                                    <span class="flex flex-wrap items-center gap-2">
                                        <span class="font-medium">{{ ligne.typeTransaction || '—' }}</span>
                                        <Statut v-if="ligne.statut && ligne.statut !== 'VALIDEE'" v-bind="statutOperation(ligne.statut)" />
                                    </span>
                                    <small v-if="ligne.libelle" class="text-muted-color">{{ ligne.libelle }}</small>
                                </div>
                            </td>
                            <td class="nombre">{{ ligne.debit === null || ligne.debit === undefined ? '' : montant(ligne.debit, devise) }}</td>
                            <td class="nombre">{{ ligne.credit === null || ligne.credit === undefined ? '' : montant(ligne.credit, devise) }}</td>
                            <td class="nombre">{{ montant(ligne.soldeApres, devise) }}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </template>
    </section>
</template>

<style scoped>
.table-releve {
    width: 100%;
    min-width: 40rem;
    border-collapse: collapse;
}

.table-releve th,
.table-releve td {
    padding: 0.6rem 0.75rem;
    border-bottom: 1px solid var(--surface-border);
    text-align: left;
    vertical-align: top;
}

.table-releve th {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--sce-encre-secondaire);
}

.table-releve .nombre {
    text-align: right;
    white-space: nowrap;
}

.table-releve tr.annulee td {
    color: var(--sce-encre-secondaire);
}
</style>
