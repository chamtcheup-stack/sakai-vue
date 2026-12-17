<script setup>
import ResumeCredit from '@/components/client/ResumeCredit.vue';
import ResumeDocuments from '@/components/client/ResumeDocuments.vue';
import Statut from '@/components/Statut.vue';
import { estActif, montantSigne, totalDesComptes } from '@/service/espaceClient';
import { dateHeure, montant } from '@/service/format';
import { http } from '@/service/http';
import { statutCompte, statutOperation } from '@/service/libelles';
import { session } from '@/service/session';
import { computed, onMounted, reactive } from 'vue';

// Chaque cadre se charge seul : une erreur dans l'un s'affiche dans ce cadre, et les autres restent visibles
const comptes = reactive({ lignes: [], chargement: true, erreur: '' });
const operations = reactive({ lignes: [], chargement: true, erreur: '' });

async function charger(cadre, chemin, params) {
    cadre.chargement = true;
    cadre.erreur = '';
    try {
        const { data } = await http.get(chemin, { params });
        cadre.lignes = data ?? [];
    } catch (erreur) {
        cadre.erreur = erreur.message;
    } finally {
        cadre.chargement = false;
    }
}

const total = computed(() => totalDesComptes(comptes.lignes));
const avecCompteActif = computed(() => comptes.lignes.some(estActif));

// Une opération est dans la devise de son compte (le franc CFA si le compte n'est pas connu)
const deviseDe = (idCompte) => comptes.lignes.find((compte) => compte.idCompte === idCompte)?.devise || 'XAF';
const annulee = (operation) => (operation.statut || '').toUpperCase() === 'ANNULEE';

onMounted(() => {
    charger(comptes, '/comptes', { taille: 50, tri: 'idCompte,asc' });
    charger(operations, '/transactions', { taille: 5, tri: 'dateTransaction,desc' });
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Bonjour, {{ session.profil?.nomAffiche }}</h1>
                <p>Vos comptes, leurs soldes et vos dernières opérations.</p>
            </div>
            <div class="flex flex-wrap gap-4">
                <router-link v-if="avecCompteActif" to="/virement" class="font-medium"><i class="pi pi-arrow-right-arrow-left" aria-hidden="true" /> Faire un virement</router-link>
                <router-link to="/mes-demandes?nouvelle=1" class="font-medium"><i class="pi pi-inbox" aria-hidden="true" /> Demander un prêt</router-link>
                <router-link to="/mes-documents?deposer=1" class="font-medium"><i class="pi pi-upload" aria-hidden="true" /> Déposer un document</router-link>
            </div>
        </div>

        <section id="comptes-accueil" class="card flex flex-col gap-4" aria-labelledby="titre-comptes-accueil">
            <h2 id="titre-comptes-accueil" class="titre-section">Mes comptes</h2>
            <p v-if="comptes.chargement" class="text-muted-color">Chargement de vos comptes…</p>
            <Message v-else-if="comptes.erreur" severity="error" icon="pi pi-exclamation-circle">{{ comptes.erreur }}</Message>
            <p v-else-if="comptes.lignes.length === 0">Vous n’avez encore aucun compte : adressez-vous à votre agence pour en ouvrir un.</p>
            <template v-else>
                <ul class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    <li v-for="compte in comptes.lignes" :key="compte.idCompte">
                        <router-link :to="{ path: '/mes-comptes', query: { compte: compte.idCompte } }" class="carte-compte">
                            <span class="font-medium">{{ compte.typeCompte }}</span>
                            <span class="text-muted-color">{{ compte.numeroCompte }}</span>
                            <span class="carte-compte-solde">{{ montant(compte.solde, compte.devise) }}</span>
                            <Statut v-if="!estActif(compte)" v-bind="statutCompte(compte.statut)" />
                        </router-link>
                    </li>
                </ul>
                <p v-if="total" class="font-medium">Total de vos comptes : {{ montant(total.montant, total.devise) }}</p>
            </template>
        </section>

        <section id="operations-accueil" class="card flex flex-col gap-4" aria-labelledby="titre-operations-accueil">
            <h2 id="titre-operations-accueil" class="titre-section">Dernières opérations</h2>
            <p v-if="operations.chargement" class="text-muted-color">Chargement de vos opérations…</p>
            <Message v-else-if="operations.erreur" severity="error" icon="pi pi-exclamation-circle">{{ operations.erreur }}</Message>
            <p v-else-if="operations.lignes.length === 0">Aucune opération pour l’instant.</p>
            <ul v-else class="flex flex-col">
                <li v-for="operation in operations.lignes" :key="operation.idTransaction" class="ligne-operation">
                    <div class="flex flex-col min-w-0">
                        <span class="font-medium">{{ operation.libelle || operation.typeTransaction }}</span>
                        <span class="text-muted-color text-sm">{{ dateHeure(operation.dateTransaction) }} · {{ operation.numeroCompte }}</span>
                    </div>
                    <div class="flex flex-col items-end gap-1">
                        <span class="font-medium whitespace-nowrap">{{ montantSigne(operation, deviseDe(operation.idCompte)) }}</span>
                        <Statut v-if="annulee(operation)" v-bind="statutOperation('ANNULEE')" />
                    </div>
                </li>
            </ul>
            <router-link to="/mes-comptes" class="self-start font-medium">Voir mes comptes</router-link>
        </section>

        <!-- Chacun se charge seul : une erreur reste dans son cadre -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ResumeCredit />
            <ResumeDocuments />
        </div>
    </div>
</template>

<style scoped>
.carte-compte {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    height: 100%;
    padding: 1rem 1.25rem;
    color: var(--sce-encre);
    background: var(--surface-card);
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.carte-compte:hover {
    border-color: var(--primary-color);
}

.carte-compte:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
}

.carte-compte-solde {
    font-size: 1.5rem;
    font-weight: 600;
    line-height: 1.3;
}

.ligne-operation {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--surface-border);
}

.ligne-operation:last-child {
    border-bottom: none;
}
</style>
