<script setup>
import AnnulationDemande from '@/components/credit/AnnulationDemande.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant } from '@/service/format';
import { http } from '@/service/http';
import { statutDemande } from '@/service/libelles';
import { computed, ref, watch } from 'vue';

/**
 * La fiche d'une demande de prêt du client : ce qu'il a demandé, où en est la décision et, accordée, le lien vers son
 * prêt. L'éligibilité chiffrée reste au personnel : la fiche ne lit que GET /demandes-pret/{id}, que le serveur ne rend
 * qu'au client de la demande. Tant qu'elle attend la décision, le client peut l'annuler (motif facultatif).
 */
const props = defineProps({ idDemande: { type: Number, required: true } });
const emit = defineEmits(['fermer', 'modifie']);

const demande = ref(null);
const chargement = ref(true);
const erreur = ref('');
const introuvable = ref(false);
let numero = 0;

// Une ancienne demande sans statut enregistré est en attente (règle du serveur)
const statut = computed(() => demande.value?.statut || 'EN_ATTENTE');

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    erreur.value = '';
    introuvable.value = false;
    try {
        const { data } = await http.get(`/demandes-pret/${props.idDemande}`);
        if (lecture === numero) {
            demande.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            demande.value = null;
            introuvable.value = e.statut === 404;
            erreur.value = introuvable.value ? 'Cette demande n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
}

watch(() => props.idDemande, charger, { immediate: true });

// ----- Annuler : la fiche se relit, et la liste derrière elle -----
const annulation = ref(false);

async function apresAnnulation() {
    emit('modifie');
    await charger();
}
</script>

<template>
    <section id="ma-demande" class="flex flex-col gap-6" aria-labelledby="titre-ma-demande">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
                <Button label="Retour à mes demandes" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
                <h2 id="titre-ma-demande">Demande n° {{ idDemande }}</h2>
                <p v-if="demande" class="flex flex-wrap items-center gap-2 text-muted-color">
                    <span>Déposée le {{ date(demande.dateDemande) }}</span>
                    <Statut v-bind="statutDemande(demande.statut)" />
                </p>
            </div>
            <Button v-if="demande && statut === 'EN_ATTENTE'" label="Annuler la demande" icon="pi pi-ban" outlined severity="danger" @click="annulation = true" />
        </div>

        <Message v-if="erreur" :severity="introuvable ? 'warn' : 'error'" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button v-if="!introuvable" label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !demande" height="10rem" />
        <div v-else-if="demande" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="card flex flex-col gap-4">
                <h3 class="titre-section">Votre demande</h3>
                <dl class="fiche">
                    <div>
                        <dt>Produit</dt>
                        <dd>{{ demande.nomProduit || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Montant demandé</dt>
                        <dd class="whitespace-nowrap">{{ montant(demande.montantSouhaite) }}</dd>
                    </div>
                    <div>
                        <dt>Durée</dt>
                        <dd>{{ demande.dureeSouhaiteeMois ? `${demande.dureeSouhaiteeMois} mois` : '—' }}</dd>
                    </div>
                    <div class="pleine-largeur">
                        <dt>Objet</dt>
                        <dd class="break-words">{{ demande.motif || '—' }}</dd>
                    </div>
                </dl>
            </div>

            <div class="card flex flex-col gap-4">
                <h3 class="titre-section">Décision</h3>
                <p v-if="statut === 'EN_ATTENTE'" class="m-0">Votre demande est enregistrée : elle attend la décision de la banque.</p>
                <template v-else>
                    <p class="m-0 font-medium">
                        {{ statutDemande(statut).libelle }}<template v-if="demande.dateDecision"> le {{ date(demande.dateDecision) }}</template>
                    </p>
                    <p v-if="statut === 'REFUSEE' && demande.motifDecision" class="m-0 break-words"><strong>Motif du refus :</strong> {{ demande.motifDecision }}</p>
                    <p v-if="statut === 'ANNULEE' && demande.motifDecision" class="m-0 break-words"><strong>Motif de l’annulation :</strong> {{ demande.motifDecision }}</p>
                    <router-link v-if="statut === 'VALIDE' && demande.idPret" :to="{ path: '/mes-prets', query: { pret: demande.idPret } }" class="self-start font-medium"> <i class="pi pi-briefcase" aria-hidden="true" /> Voir le prêt </router-link>
                </template>
            </div>
        </div>

        <AnnulationDemande v-if="demande" v-model:visible="annulation" pour-client :demande="demande" @annulee="apresAnnulation" @perimee="charger" />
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
</style>
