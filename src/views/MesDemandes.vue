<script setup>
import MaDemande from '@/components/client/MaDemande.vue';
import NouvelleDemande from '@/components/credit/NouvelleDemande.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { entierPositif } from '@/service/espaceClient';
import { date, duree, fourchette, montant, taux } from '@/service/format';
import { http } from '@/service/http';
import { statutDemande } from '@/service/libelles';
import { useListeServeur } from '@/service/listes';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les demandes de prêt du client, les plus récentes d'abord, le catalogue des produits (« Nos prêts ») et le dépôt d'une
 * demande. La fiche d'une demande s'ouvre par l'adresse (/mes-demandes?demande=12) ; /mes-demandes?nouvelle=1 ouvre le
 * formulaire. Le serveur ne rend que les demandes du client connecté, et c'est lui qu'il prend au dépôt.
 */
const route = useRoute();
const router = useRouter();

const idDemande = computed(() => entierPositif(route.query.demande));
const liste = useListeServeur('/demandes-pret', { tri: 'idDemande,desc' });

// ----- Nos prêts : les produits, par nom -----
const produits = reactive({ lignes: [], chargement: true, erreur: '' });

async function chargerProduits() {
    produits.chargement = true;
    produits.erreur = '';
    try {
        const { data } = await http.get('/produits-pret');
        produits.lignes = [...(data ?? [])].sort((a, b) => (a.nomProduit ?? '').localeCompare(b.nomProduit ?? '', 'fr'));
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        produits.erreur = e.message;
    } finally {
        produits.chargement = false;
    }
}

// ----- Nouvelle demande, avec le produit choisi dans « Nos prêts » ou sans -----
const saisie = ref(false);
const produitChoisi = ref(null);

function nouvelleDemande(idProduit = null) {
    produitChoisi.value = idProduit;
    saisie.value = true;
}

// La demande déposée s'ouvre ; la liste, derrière, se relit
function apresDepot(demande) {
    liste.charger();
    if (demande?.idDemande) {
        router.push({ query: { ...route.query, demande: demande.idDemande } });
    }
}

// /mes-demandes?nouvelle=1 ouvre le formulaire, puis l'adresse est quittée : y revenir ne le rouvre pas
function ouvrirDepuisAdresse() {
    const valeur = route.query.nouvelle;
    if (valeur === undefined) {
        return;
    }
    const reste = { ...route.query };
    delete reste.nouvelle;
    router.replace({ query: reste });
    if (valeur === '1') {
        nouvelleDemande();
    }
}

function sansParametre(nom) {
    const reste = { ...route.query };
    delete reste[nom];
    router.push({ query: reste });
}

watch(() => route.query.nouvelle, ouvrirDepuisAdresse);

onMounted(() => {
    liste.charger();
    chargerProduits();
    // Après le montage : le formulaire se prépare quand il s'ouvre
    ouvrirDepuisAdresse();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Mes demandes de prêt</h1>
                <p>Vos demandes de prêt, nos produits, le dépôt et l’annulation.</p>
            </div>
            <Button label="Nouvelle demande" icon="pi pi-plus" @click="nouvelleDemande()" />
        </div>

        <MaDemande v-if="idDemande" :id-demande="idDemande" @fermer="sansParametre('demande')" @modifie="liste.charger()" />

        <!-- La liste reste en place derrière une fiche (v-show) : le retour la retrouve à sa page -->
        <div v-show="!idDemande" class="flex flex-col gap-6">
            <section id="liste-mes-demandes" class="card flex flex-col gap-4" aria-labelledby="titre-mes-demandes">
                <h2 id="titre-mes-demandes" class="titre-section">Vos demandes</h2>
                <Message v-if="liste.erreur" severity="error" icon="pi pi-exclamation-circle">
                    {{ liste.erreur.message }}
                    <Button label="Réessayer" link class="ml-2 p-0" @click="liste.charger()" />
                </Message>
                <p v-else-if="liste.chargement && liste.lignes.length === 0" class="text-muted-color">Chargement de vos demandes…</p>
                <p v-else-if="liste.lignes.length === 0">Vous n’avez encore déposé aucune demande.</p>
                <template v-else>
                    <ul class="flex flex-col gap-3 m-0 p-0 list-none">
                        <li v-for="ligne in liste.lignes" :key="ligne.idDemande">
                            <router-link :to="{ query: { ...route.query, demande: ligne.idDemande } }" class="carte-lien">
                                <span class="flex flex-wrap items-center justify-between gap-2">
                                    <span class="font-semibold">Demande n° {{ ligne.idDemande }}</span>
                                    <Statut v-bind="statutDemande(ligne.statut)" />
                                </span>
                                <span>{{ ligne.nomProduit || '—' }}</span>
                                <span class="font-medium">{{ montant(ligne.montantSouhaite) }} · {{ ligne.dureeSouhaiteeMois ? `${ligne.dureeSouhaiteeMois} mois` : '—' }}</span>
                                <span class="text-sm text-muted-color">Déposée le {{ date(ligne.dateDemande) }}</span>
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

            <section id="nos-prets" class="card flex flex-col gap-4" aria-labelledby="titre-nos-prets">
                <h2 id="titre-nos-prets" class="titre-section">Nos prêts</h2>
                <Message v-if="produits.erreur" severity="error" icon="pi pi-exclamation-circle">
                    {{ produits.erreur }}
                    <Button label="Réessayer" link class="ml-2 p-0" @click="chargerProduits" />
                </Message>
                <p v-else-if="produits.chargement" class="text-muted-color">Chargement des produits…</p>
                <p v-else-if="produits.lignes.length === 0" class="text-muted-color">Aucun prêt n’est proposé pour le moment.</p>
                <ul v-else class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 m-0 p-0 list-none">
                    <li v-for="produit in produits.lignes" :id="`produit-${produit.idProduit}`" :key="produit.idProduit" class="carte-produit">
                        <h3 class="m-0 text-lg font-semibold">{{ produit.nomProduit }}</h3>
                        <span v-if="produit.typeProduit" class="text-muted-color">{{ produit.typeProduit }}</span>
                        <dl class="carte-produit-conditions">
                            <div>
                                <dt>Taux annuel</dt>
                                <dd>{{ taux(produit.tauxInteret) }}</dd>
                            </div>
                            <div>
                                <dt>Montants</dt>
                                <dd>{{ fourchette(produit.montantMin, produit.montantMax) }}</dd>
                            </div>
                            <div>
                                <dt>Durées</dt>
                                <dd>{{ duree(produit.dureeMinMois, produit.dureeMaxMois) }}</dd>
                            </div>
                        </dl>
                        <Button
                            label="Demander ce prêt"
                            icon="pi pi-arrow-right"
                            icon-pos="right"
                            outlined
                            size="small"
                            class="self-start mt-auto"
                            :aria-label="`Demander ce prêt : ${produit.nomProduit}`"
                            @click="nouvelleDemande(produit.idProduit)"
                        />
                    </li>
                </ul>
            </section>
        </div>

        <NouvelleDemande v-model:visible="saisie" pour-client :id-produit="produitChoisi" @deposee="apresDepot" />
    </div>
</template>

<style scoped>
.carte-produit {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    height: 100%;
    padding: 1rem 1.25rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--content-border-radius);
}

.carte-produit-conditions {
    display: grid;
    gap: 0.35rem;
    margin: 0.25rem 0;
}

.carte-produit-conditions div {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 1rem;
}

.carte-produit-conditions dt {
    color: var(--sce-encre-secondaire);
}

.carte-produit-conditions dd {
    margin: 0;
    font-weight: 500;
}
</style>
