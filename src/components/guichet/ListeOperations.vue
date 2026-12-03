<script setup>
import Champ from '@/components/Champ.vue';
import Statut from '@/components/Statut.vue';
import { dateHeure, montant, nombre } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { statutOperation } from '@/service/libelles';
import { useListeServeur } from '@/service/listes';
import { peut } from '@/service/session';
import { computed, onMounted, reactive, ref, watch } from 'vue';

/**
 * Les opérations (GET /api/transactions), les plus récentes d'abord : celles du compte choisi, ou de tous les comptes.
 * Filtres : type, statut, période. Les Finances annulent une opération avec un motif (POST
 * /api/transactions/{id}/annuler) : elle reste au relevé, marquée « Annulée », et une ligne « Annulation » rétablit le
 * solde. Le serveur explique les refus (déjà annulée, compte bloqué, argent déjà reparti…).
 */
const props = defineProps({
    idCompte: { type: Number, default: null },
    devise: { type: String, default: null }
});
const emit = defineEmits(['annulee']);

const TYPES = ['Dépôt', 'Retrait', 'Versement', 'Virement', 'Remboursement', 'Annulation'];
const STATUTS = ['VALIDEE', 'ANNULEE'].map((valeur) => ({ valeur, libelle: statutOperation(valeur).libelle }));
// Lignes que le serveur n'annule jamais ici : une annulation, le paiement d'une échéance
const JAMAIS_ANNULEES = ['Annulation', 'Remboursement'];

const filtres = reactive({ type: null, statut: null, du: '', au: '' });
const liste = useListeServeur('/transactions', { tri: 'dateTransaction,desc', filtres: () => ({ ...filtres, idCompte: props.idCompte }) });
const reussite = ref('');

const erreurDate = computed(() => liste.erreur?.champs?.du ?? '');
const signe = (ligne) => (ligne.sens === 'DEBIT' ? '− ' : '+ ');
const statutDe = (ligne) => statutOperation(ligne.statut ?? 'VALIDEE');
const annulable = (ligne) => peut('FAIRE_OPERATIONS') && (ligne.statut ?? 'VALIDEE') === 'VALIDEE' && !JAMAIS_ANNULEES.includes(ligne.typeTransaction);

// Un type ou un statut choisi relance la recherche ; les dates attendent « Chercher »
watch(
    () => [filtres.type, filtres.statut],
    () => liste.recommencer()
);
watch(
    () => props.idCompte,
    () => {
        reussite.value = '';
        liste.recommencer();
    }
);
onMounted(() => liste.charger());

// ----- Annulation -----
const annulation = reactive({ visible: false, ligne: null });
const motif = ref('');
const { occupe, erreurs, message, envoyer, vider } = useFormulaire();
watch(motif, () => delete erreurs.motif);

function demanderAnnulation(ligne) {
    annulation.ligne = ligne;
    motif.value = '';
    vider();
    annulation.visible = true;
}

async function annuler() {
    vider();
    if (!motif.value.trim()) {
        erreurs.motif = 'Saisissez le motif de l’annulation : il figure sur le relevé.';
        return;
    }
    const ligne = annulation.ligne;
    let resultat = null;
    const reussi = await envoyer(async () => {
        resultat = (await http.post(`/transactions/${ligne.idTransaction}/annuler`, { motif: motif.value.trim() })).data;
    });
    if (!reussi) {
        return;
    }
    annulation.visible = false;
    const compensations = (resultat?.compensations ?? []).map((c) => `n° ${c.idTransaction}`);
    const virement = (resultat?.annulees ?? []).length > 1 ? ', avec l’autre ligne du virement' : '';
    reussite.value = `Opération n° ${ligne.idTransaction} annulée${virement}` + (compensations.length ? ` : la ligne « Annulation » ${compensations.join(' et ')} rétablit le solde.` : '.');
    await liste.charger();
    emit('annulee');
}

defineExpose({ recharger: () => liste.charger() });
</script>

<template>
    <section class="card flex flex-col gap-4" aria-labelledby="titre-operations">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id="titre-operations" class="titre-section">{{ idCompte ? 'Opérations du compte' : 'Dernières opérations' }}</h2>
            <p class="text-muted-color" aria-live="polite">{{ nombre(liste.total) }} {{ liste.total > 1 ? 'opérations' : 'opération' }}</p>
        </div>

        <form role="search" aria-label="Filtrer les opérations" class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[12rem_12rem_1fr_1fr_auto] gap-3 items-start" novalidate @submit.prevent="liste.recommencer()">
            <div class="flex flex-col gap-2">
                <label id="type-operations-libelle" for="type-operations" class="font-medium">Type</label>
                <Select v-model="filtres.type" label-id="type-operations" aria-labelledby="type-operations-libelle" :options="TYPES" placeholder="Tous" show-clear fluid />
            </div>
            <div class="flex flex-col gap-2">
                <label id="statut-operations-libelle" for="statut-operations" class="font-medium">Statut</label>
                <Select v-model="filtres.statut" label-id="statut-operations" aria-labelledby="statut-operations-libelle" :options="STATUTS" option-label="libelle" option-value="valeur" placeholder="Tous" show-clear fluid />
            </div>
            <Champ id="du-operations" libelle="Du" :erreur="erreurDate">
                <InputText id="du-operations" v-model="filtres.du" type="date" :invalid="!!erreurDate" fluid />
            </Champ>
            <Champ id="au-operations" libelle="Au">
                <InputText id="au-operations" v-model="filtres.au" type="date" fluid />
            </Champ>
            <!-- La marge est sur un cadre : le style du bouton l'emporterait sur elle -->
            <div class="xl:pt-8">
                <Button type="submit" label="Chercher" icon="pi pi-search" :loading="liste.chargement" />
            </div>
        </form>

        <Message v-if="reussite" severity="success" icon="pi pi-check-circle">{{ reussite }}</Message>
        <Message v-if="liste.erreur && !erreurDate" severity="error" icon="pi pi-exclamation-circle">
            {{ liste.erreur.message }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="liste.charger()" />
        </Message>

        <template v-if="!liste.erreur">
            <!-- Grand écran : tableau. « hidden » est sur un cadre : le style de DataTable l'emporterait sur elle -->
            <div class="hidden md:block">
                <DataTable
                    :value="liste.lignes"
                    lazy
                    paginator
                    :rows="liste.taille"
                    :total-records="liste.total"
                    :first="liste.premiere"
                    :loading="liste.chargement"
                    data-key="idTransaction"
                    sort-field="dateTransaction"
                    :sort-order="-1"
                    striped-rows
                    @page="liste.surPage"
                    @sort="liste.surTri"
                >
                    <template #empty>Aucune opération ne correspond à ces filtres.</template>
                    <Column field="dateTransaction" header="Date" sortable>
                        <template #body="{ data }"
                            ><span class="whitespace-nowrap">{{ dateHeure(data.dateTransaction) }}</span></template
                        >
                    </Column>
                    <Column header="Compte">
                        <template #body="{ data }">
                            <router-link v-if="peut('CONSULTER_COMPTES') && data.idCompte" :to="{ path: '/comptes', query: { compte: data.idCompte } }">{{ data.numeroCompte }}</router-link>
                            <template v-else>{{ data.numeroCompte || '—' }}</template>
                        </template>
                    </Column>
                    <Column field="typeTransaction" header="Opération" sortable>
                        <template #body="{ data }">
                            <div class="flex flex-col">
                                <span class="font-medium">{{ data.typeTransaction || '—' }}</span>
                                <small v-if="data.libelle" class="text-muted-color">{{ data.libelle }}</small>
                            </div>
                        </template>
                    </Column>
                    <Column field="montant" header="Montant" sortable>
                        <template #body="{ data }">
                            <span class="whitespace-nowrap">{{ signe(data) }}{{ montant(data.montant, devise) }}</span>
                        </template>
                    </Column>
                    <Column field="statut" header="Statut" sortable>
                        <template #body="{ data }"><Statut v-bind="statutDe(data)" /></template>
                    </Column>
                    <Column v-if="peut('FAIRE_OPERATIONS')" header="Action">
                        <template #body="{ data }">
                            <Button v-if="annulable(data)" label="Annuler" icon="pi pi-undo" text size="small" :aria-label="`Annuler l’opération n° ${data.idTransaction}`" @click="demanderAnnulation(data)" />
                        </template>
                    </Column>
                </DataTable>
            </div>

            <!-- Téléphone : une carte par opération -->
            <div class="md:hidden flex flex-col gap-3">
                <p v-if="liste.chargement && liste.lignes.length === 0" class="text-muted-color">Chargement…</p>
                <p v-else-if="liste.lignes.length === 0" class="text-muted-color">Aucune opération ne correspond à ces filtres.</p>
                <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                    <li v-for="ligne in liste.lignes" :key="ligne.idTransaction" class="carte-operation">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="font-semibold">{{ ligne.typeTransaction || '—' }}</span>
                            <span class="font-semibold whitespace-nowrap">{{ signe(ligne) }}{{ montant(ligne.montant, devise) }}</span>
                        </div>
                        <span class="text-sm text-muted-color">{{ [dateHeure(ligne.dateTransaction), ligne.numeroCompte].filter(Boolean).join(' · ') }}</span>
                        <span v-if="ligne.libelle" class="text-sm">{{ ligne.libelle }}</span>
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <Statut v-bind="statutDe(ligne)" />
                            <Button v-if="annulable(ligne)" label="Annuler" icon="pi pi-undo" text size="small" :aria-label="`Annuler l’opération n° ${ligne.idTransaction}`" @click="demanderAnnulation(ligne)" />
                        </div>
                    </li>
                </ul>
                <Paginator
                    v-if="liste.total > liste.taille"
                    :rows="liste.taille"
                    :total-records="liste.total"
                    :first="liste.premiere"
                    template="PrevPageLink CurrentPageReport NextPageLink"
                    current-page-report-template="Page {currentPage} sur {totalPages}"
                    @page="liste.surPage"
                />
            </div>
        </template>

        <Dialog v-model:visible="annulation.visible" modal header="Annuler une opération" class="w-full max-w-lg mx-4" :closable="!occupe" :close-on-escape="!occupe">
            <form v-if="annulation.ligne" id="formulaire-annulation" class="flex flex-col gap-4 pt-1" novalidate @submit.prevent="annuler">
                <p>
                    {{ annulation.ligne.typeTransaction }} n° {{ annulation.ligne.idTransaction }} de <strong>{{ montant(annulation.ligne.montant, devise) }}</strong
                    >, le {{ dateHeure(annulation.ligne.dateTransaction) }}, sur le compte {{ annulation.ligne.numeroCompte }}.
                </p>
                <p class="text-muted-color">L’opération reste au relevé, marquée « Annulée », et une ligne « Annulation » de sens inverse rétablit le solde. Un virement s’annule avec ses deux lignes.</p>
                <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
                <Champ id="motif-annulation" libelle="Motif" :erreur="erreurs.motif" aide="Il figure sur le relevé du client." obligatoire>
                    <InputText id="motif-annulation" v-model="motif" maxlength="200" autocomplete="off" :invalid="!!erreurs.motif" fluid />
                </Champ>
            </form>
            <template #footer>
                <Button label="Ne pas annuler" text severity="secondary" :disabled="occupe" @click="annulation.visible = false" />
                <Button type="submit" form="formulaire-annulation" label="Confirmer l’annulation" icon="pi pi-undo" severity="danger" :loading="occupe" />
            </template>
        </Dialog>
    </section>
</template>

<style scoped>
.carte-operation {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}
</style>
