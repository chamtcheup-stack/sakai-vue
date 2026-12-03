<script setup>
import Champ from '@/components/Champ.vue';
import ChoixCompte from '@/components/ChoixCompte.vue';
import ListeOperations from '@/components/guichet/ListeOperations.vue';
import NouvelleOperation from '@/components/guichet/NouvelleOperation.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { montant } from '@/service/format';
import { http } from '@/service/http';
import { statutCompte } from '@/service/libelles';
import { peut } from '@/service/session';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Le guichet : choix du compte (aussi par l'adresse, /guichet?compte=12), dépôt ou retrait par les Finances, et les
 * opérations, celles du compte choisi ou de tous les comptes. L'administrateur les lit seulement.
 */
const route = useRoute();
const router = useRouter();

const idCompte = computed(() => {
    const n = Number(route.query.compte);
    return Number.isInteger(n) && n > 0 ? n : null;
});
const compte = ref(null);
const choix = ref(null);
const chargement = ref(false);
const erreurCompte = ref('');
const operations = ref(null);
let numero = 0;

// Un compte bloqué ou fermé refuse toute opération : on le dit au lieu d'offrir un formulaire refusé d'avance
const raison = computed(() => {
    const statut = (compte.value?.statut ?? 'ACTIF').toUpperCase();
    if (!compte.value || statut === 'ACTIF') {
        return '';
    }
    const numeroCompte = compte.value.numeroCompte;
    return statut === 'FERME' ? `Le compte ${numeroCompte} est fermé : il ne fait plus aucune opération.` : `Le compte ${numeroCompte} est bloqué : il refuse toute opération jusqu’à son déblocage.`;
});

async function chargerCompte() {
    const demande = ++numero;
    const id = idCompte.value;
    erreurCompte.value = '';
    if (!id) {
        compte.value = null;
        if (choix.value && typeof choix.value === 'object') {
            choix.value = null;
        }
        return;
    }
    chargement.value = true;
    try {
        const lu = (await http.get(`/comptes/${id}`)).data;
        if (demande === numero) {
            compte.value = lu;
            choix.value = lu;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (demande === numero) {
            compte.value = null;
            erreurCompte.value = e.statut === 404 ? 'Ce compte n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (demande === numero) {
            chargement.value = false;
        }
    }
}

watch(idCompte, chargerCompte, { immediate: true });

// Le compte choisi va dans l'adresse (partageable, et le retour en arrière retrouve le précédent) ; taper un autre
// texte quitte le compte affiché
watch(choix, (valeur) => {
    const id = valeur && typeof valeur === 'object' ? (valeur.idCompte ?? null) : null;
    if (id === idCompte.value) {
        return;
    }
    const query = { ...route.query };
    if (id) {
        query.compte = id;
    } else {
        delete query.compte;
    }
    router.push({ query });
});

function apresOperation({ compte: relu }) {
    if (relu) {
        compte.value = relu;
    }
    operations.value?.recharger();
}
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Guichet</h1>
                <p>{{ peut('FAIRE_OPERATIONS') ? 'Dépôts et retraits, liste des opérations et annulation.' : 'Les opérations des comptes, en lecture.' }}</p>
            </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <section class="card flex flex-col gap-4" aria-labelledby="titre-compte-guichet">
                <h2 id="titre-compte-guichet" class="titre-section">Compte</h2>
                <Champ id="choix-compte" libelle="Numéro de compte ou titulaire">
                    <ChoixCompte v-model="choix" input-id="choix-compte" />
                </Champ>

                <Message v-if="erreurCompte" severity="error" icon="pi pi-exclamation-circle">
                    {{ erreurCompte }}
                    <Button label="Réessayer" link class="ml-2 p-0" @click="chargerCompte" />
                </Message>
                <Skeleton v-else-if="chargement && !compte" height="5rem" />
                <div v-else-if="compte" id="compte-guichet" class="flex flex-col gap-3">
                    <dl class="resume-compte">
                        <div>
                            <dt>Numéro</dt>
                            <dd>{{ compte.numeroCompte }}</dd>
                        </div>
                        <div>
                            <dt>Titulaire</dt>
                            <dd>{{ compte.nomClient || '—' }}</dd>
                        </div>
                        <div>
                            <dt>Solde</dt>
                            <dd class="solde">{{ montant(compte.solde, compte.devise) }}</dd>
                        </div>
                        <div>
                            <dt>Statut</dt>
                            <dd><Statut v-bind="statutCompte(compte.statut)" /></dd>
                        </div>
                    </dl>
                    <router-link v-if="peut('CONSULTER_COMPTES')" :to="{ path: '/comptes', query: { compte: compte.idCompte } }" class="self-start font-medium">Voir le compte et son relevé</router-link>
                </div>
                <p v-else class="text-muted-color">Choisissez un compte pour {{ peut('FAIRE_OPERATIONS') ? 'y faire une opération ou ' : '' }}lire ses opérations.</p>
            </section>

            <section v-if="peut('FAIRE_OPERATIONS') && compte" class="card flex flex-col gap-4" aria-labelledby="titre-operation">
                <h2 id="titre-operation" class="titre-section">Nouvelle opération</h2>
                <Message v-if="raison" severity="warn" icon="pi pi-lock">{{ raison }}</Message>
                <NouvelleOperation v-else :compte="compte" @enregistree="apresOperation" />
            </section>
        </div>

        <ListeOperations ref="operations" :id-compte="idCompte" :devise="compte?.devise ?? null" @annulee="chargerCompte" />
    </div>
</template>

<style scoped>
.resume-compte {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 0.9rem 1.5rem;
    margin: 0;
}

.resume-compte dt {
    font-size: 0.875rem;
    color: var(--sce-encre-secondaire);
}

.resume-compte dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
}

.resume-compte dd.solde {
    font-size: 1.25rem;
    font-weight: 600;
    white-space: nowrap;
}
</style>
