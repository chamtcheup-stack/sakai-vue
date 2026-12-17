<script setup>
import Releve from '@/components/comptes/Releve.vue';
import Statut from '@/components/Statut.vue';
import { entierPositif, estActif } from '@/service/espaceClient';
import { date, montant } from '@/service/format';
import { http } from '@/service/http';
import { statutCompte } from '@/service/libelles';
import { computed, onMounted, reactive } from 'vue';
import { useRoute } from 'vue-router';

/**
 * Les comptes du client, tous statuts, et le relevé du compte choisi (?compte=, ou son seul compte). Le serveur ne rend
 * que les comptes du client connecté.
 */
const route = useRoute();
const comptes = reactive({ lignes: [], chargement: true, erreur: '' });

async function charger() {
    comptes.chargement = true;
    comptes.erreur = '';
    try {
        comptes.lignes = (await http.get('/comptes', { params: { taille: 50, tri: 'idCompte,asc' } })).data ?? [];
    } catch (erreur) {
        comptes.erreur = erreur.message;
    } finally {
        comptes.chargement = false;
    }
}

const demande = computed(() => route.query.compte !== undefined);
const pret = computed(() => !comptes.chargement && !comptes.erreur);

// Le compte choisi : celui de l'adresse, sinon le seul compte du client
const compte = computed(() => {
    if (!pret.value) {
        return null;
    }
    if (demande.value) {
        const id = entierPositif(route.query.compte);
        return comptes.lignes.find((ligne) => ligne.idCompte === id) ?? null;
    }
    return comptes.lignes.length === 1 ? comptes.lignes[0] : null;
});
const introuvable = computed(() => pret.value && demande.value && !compte.value);
const statut = computed(() => (compte.value?.statut || 'ACTIF').toUpperCase());

onMounted(charger);
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Mes comptes</h1>
                <p>Vos comptes, leur relevé et son impression.</p>
            </div>
        </div>

        <section id="liste-mes-comptes" class="card flex flex-col gap-4" aria-labelledby="titre-liste-mes-comptes">
            <h2 id="titre-liste-mes-comptes" class="titre-section">Vos comptes</h2>
            <p v-if="comptes.chargement" class="text-muted-color">Chargement de vos comptes…</p>
            <Message v-else-if="comptes.erreur" severity="error" icon="pi pi-exclamation-circle">{{ comptes.erreur }}</Message>
            <p v-else-if="comptes.lignes.length === 0">Vous n’avez encore aucun compte : adressez-vous à votre agence pour en ouvrir un.</p>
            <template v-else>
                <Message v-if="introuvable" severity="warn" icon="pi pi-exclamation-triangle">Compte introuvable.</Message>
                <ul class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    <li v-for="ligne in comptes.lignes" :key="ligne.idCompte">
                        <router-link :to="{ path: '/mes-comptes', query: { compte: ligne.idCompte } }" class="carte-compte" :aria-current="compte?.idCompte === ligne.idCompte ? 'true' : undefined">
                            <span class="font-medium">{{ ligne.typeCompte }}</span>
                            <span class="text-muted-color">{{ ligne.numeroCompte }}</span>
                            <span class="carte-compte-solde">{{ montant(ligne.solde, ligne.devise) }}</span>
                            <span class="text-muted-color text-sm">Ouvert le {{ date(ligne.dateOuverture) }}</span>
                            <Statut v-bind="statutCompte(ligne.statut)" />
                        </router-link>
                    </li>
                </ul>
                <p v-if="!compte && !introuvable" class="text-muted-color">Choisissez un compte pour voir son relevé.</p>
            </template>
        </section>

        <template v-if="compte">
            <Message v-if="statut === 'BLOQUE'" severity="warn" icon="pi pi-lock">Ce compte est bloqué : aucune opération n’est possible. Adressez-vous à votre agence.</Message>
            <Message v-else-if="statut === 'FERME'" severity="info" icon="pi pi-info-circle">Ce compte est fermé ; son historique reste consultable.</Message>
            <router-link v-else-if="estActif(compte)" :to="{ path: '/virement', query: { compte: compte.idCompte } }" class="self-start font-medium">
                <i class="pi pi-arrow-right-arrow-left" aria-hidden="true" /> Faire un virement depuis ce compte
            </router-link>
            <Releve :compte="compte" />
        </template>
    </div>
</template>

<style scoped>
.carte-compte {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
    height: 100%;
    padding: 1rem 1.25rem;
    color: var(--sce-encre);
    background: var(--surface-card);
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.carte-compte:hover,
.carte-compte[aria-current='true'] {
    border-color: var(--primary-color);
}

.carte-compte[aria-current='true'] {
    box-shadow: inset 0 0 0 1px var(--primary-color);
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
</style>
