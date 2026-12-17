<script setup>
import MonPret from '@/components/client/MonPret.vue';
import Statut from '@/components/Statut.vue';
import { entierPositif } from '@/service/espaceClient';
import { date, montant, taux } from '@/service/format';
import { statutPret } from '@/service/libelles';
import { useListeServeur } from '@/service/listes';
import { computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les prêts du client, les plus récents d'abord. La fiche d'un prêt s'ouvre par l'adresse (/mes-prets?pret=9) : ce qui
 * est payé, ce qui reste dû, la prochaine échéance et l'échéancier. Le serveur ne rend que les prêts du client connecté.
 */
const route = useRoute();
const router = useRouter();

const idPret = computed(() => entierPositif(route.query.pret));
const liste = useListeServeur('/prets', { tri: 'idPret,desc' });

function fermerPret() {
    const reste = { ...route.query };
    delete reste.pret;
    router.push({ query: reste });
}

onMounted(() => liste.charger());
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Mes prêts</h1>
                <p>Vos prêts, leur échéancier et ce qui reste à payer.</p>
            </div>
        </div>

        <MonPret v-if="idPret" :id-pret="idPret" @fermer="fermerPret" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve à sa page -->
        <section v-show="!idPret" id="liste-mes-prets" class="card flex flex-col gap-4" aria-labelledby="titre-mes-prets">
            <h2 id="titre-mes-prets" class="titre-section">Vos prêts</h2>
            <Message v-if="liste.erreur" severity="error" icon="pi pi-exclamation-circle">
                {{ liste.erreur.message }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="liste.charger()" />
            </Message>
            <p v-else-if="liste.chargement && liste.lignes.length === 0" class="text-muted-color">Chargement de vos prêts…</p>
            <p v-else-if="liste.lignes.length === 0">Vous n’avez aucun prêt.</p>
            <template v-else>
                <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                    <li v-for="ligne in liste.lignes" :key="ligne.idPret">
                        <router-link :to="{ query: { ...route.query, pret: ligne.idPret } }" class="carte-lien">
                            <span class="flex flex-wrap items-center justify-between gap-2">
                                <span class="font-semibold break-words">Prêt {{ ligne.numeroPret }}</span>
                                <Statut v-bind="statutPret(ligne.statut)" />
                            </span>
                            <span>{{ ligne.nomProduit || '—' }}</span>
                            <span class="font-medium">{{ montant(ligne.montantAccorde) }} · {{ taux(ligne.tauxApplique) }} · {{ ligne.dureeMois ? `${ligne.dureeMois} mois` : '—' }}</span>
                            <span class="text-sm text-muted-color">Accordé le {{ date(ligne.dateOctroi) }}</span>
                        </router-link>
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
            </template>
        </section>
    </div>
</template>
