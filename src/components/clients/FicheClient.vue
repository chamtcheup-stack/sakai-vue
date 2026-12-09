<script setup>
import FormulaireClient from '@/components/clients/FormulaireClient.vue';
import MotDePasseClient from '@/components/clients/MotDePasseClient.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant } from '@/service/format';
import { http, total } from '@/service/http';
import { statutCompte } from '@/service/libelles';
import { peut } from '@/service/session';
import { computed, ref, watch } from 'vue';

/**
 * La fiche d'un client : son identité, son agence et son conseiller, ses revenus (pour qui a CONSULTER_REVENUS) et ses
 * comptes (pour qui a CONSULTER_COMPTES), chacun menant à son relevé. Le Secrétariat la modifie ; l'administrateur
 * donne un nouveau mot de passe au client qui a oublié le sien.
 */
const props = defineProps({ idClient: { type: Number, required: true } });
const emit = defineEmits(['fermer', 'modifie']);

const client = ref(null);
const comptes = ref([]);
const nombreComptes = ref(0);
const chargement = ref(true);
const erreur = ref('');
const erreurComptes = ref('');
const reussite = ref('');
const modification = ref(false);
const nouveauMotDePasse = ref(false);
let numero = 0;

const entreprise = computed(() => (client.value?.typeClient ?? '').toLowerCase() === 'entreprise');

async function charger() {
    const demande = ++numero;
    chargement.value = true;
    erreur.value = '';
    try {
        const lu = (await http.get(`/clients/${props.idClient}`)).data;
        if (demande !== numero) {
            return;
        }
        client.value = lu;
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (demande === numero) {
            client.value = null;
            erreur.value = e.statut === 404 ? 'Ce client n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (demande === numero) {
            chargement.value = false;
        }
    }
    if (demande === numero && client.value && peut('CONSULTER_COMPTES')) {
        await chargerComptes(demande);
    }
}

async function chargerComptes(demande = numero) {
    erreurComptes.value = '';
    try {
        const reponse = await http.get('/comptes', { params: { idClient: props.idClient, taille: 50, tri: 'idCompte,asc' } });
        if (demande === numero) {
            comptes.value = reponse.data;
            nombreComptes.value = total(reponse);
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (demande === numero) {
            comptes.value = [];
            erreurComptes.value = e.message;
        }
    }
}

watch(
    () => props.idClient,
    () => {
        reussite.value = '';
        charger();
    },
    { immediate: true }
);

function apresModification(modifie) {
    if (modifie) {
        client.value = modifie;
    }
    reussite.value = 'Fiche enregistrée.';
    emit('modifie');
}

function apresMotDePasse() {
    reussite.value = `Nouveau mot de passe enregistré pour ${client.value.nomComplet} : communiquez-le-lui de vive voix.`;
}
</script>

<template>
    <section id="fiche-client" class="flex flex-col gap-6" aria-labelledby="titre-fiche-client">
        <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="flex flex-col gap-1 min-w-0">
                <Button label="Retour à la liste" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
                <h2 id="titre-fiche-client" class="break-words">{{ client?.nomComplet || 'Fiche du client' }}</h2>
                <p v-if="client" class="text-muted-color">{{ client.typeClient || 'Client' }} · inscrit le {{ date(client.dateInscription) }}</p>
                <p v-if="client && (peut('CONSULTER_DEMANDES') || peut('CONSULTER_PRETS') || peut('CONSULTER_DOCUMENTS'))" class="flex flex-wrap gap-x-4 gap-y-1">
                    <router-link v-if="peut('CONSULTER_DEMANDES')" :to="{ path: '/demandes-pret', query: { client: client.idClient } }">Ses demandes de prêt</router-link>
                    <router-link v-if="peut('CONSULTER_PRETS')" :to="{ path: '/prets', query: { client: client.idClient } }">Ses prêts</router-link>
                    <router-link v-if="peut('CONSULTER_DOCUMENTS')" :to="{ path: '/documents', query: { client: client.idClient } }">Ses documents</router-link>
                </p>
            </div>
            <div v-if="client" class="flex flex-wrap gap-2">
                <Button v-if="peut('GERER_CLIENTS')" label="Modifier la fiche" icon="pi pi-pencil" outlined @click="modification = true" />
                <Button v-if="peut('REINITIALISER_MOT_DE_PASSE_CLIENT')" label="Nouveau mot de passe" icon="pi pi-key" outlined @click="nouveauMotDePasse = true" />
            </div>
        </div>

        <Message v-if="reussite" severity="success" icon="pi pi-check-circle">{{ reussite }}</Message>
        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !client" height="12rem" />
        <div v-else-if="client" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="card flex flex-col gap-4">
                <h3 class="titre-section">Identité et contact</h3>
                <dl class="fiche">
                    <div>
                        <dt>{{ entreprise ? 'Date de création' : 'Date de naissance' }}</dt>
                        <dd>{{ date(client.dateNaissanceCreation) }}</dd>
                    </div>
                    <div>
                        <dt>Adresse e-mail</dt>
                        <dd class="break-all">{{ client.email || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Téléphone</dt>
                        <dd>{{ client.telephone || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Adresse</dt>
                        <dd>{{ [client.adresse, client.ville].filter(Boolean).join(', ') || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Agence</dt>
                        <dd>{{ client.nomAgence || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Conseiller</dt>
                        <dd>{{ client.nomConseiller || '—' }}</dd>
                    </div>
                    <template v-if="peut('CONSULTER_REVENUS')">
                        <div>
                            <dt>{{ entreprise ? 'Chiffre d’affaires mensuel' : 'Revenu mensuel' }}</dt>
                            <dd>{{ montant(client.revenuMensuel) }}</dd>
                        </div>
                        <div>
                            <dt>Charges mensuelles</dt>
                            <dd>{{ montant(client.chargesMensuelles) }}</dd>
                        </div>
                    </template>
                </dl>
            </div>

            <div v-if="peut('CONSULTER_COMPTES')" class="card flex flex-col gap-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="titre-section">
                        Comptes <span v-if="nombreComptes" class="text-muted-color font-normal">({{ nombreComptes }})</span>
                    </h3>
                    <router-link :to="{ path: '/comptes', query: { client: client.idClient } }">Voir dans Comptes et relevés</router-link>
                </div>
                <Message v-if="erreurComptes" severity="error" icon="pi pi-exclamation-circle">
                    {{ erreurComptes }}
                    <Button label="Réessayer" link class="ml-2 p-0" @click="chargerComptes()" />
                </Message>
                <p v-else-if="comptes.length === 0" class="text-muted-color">
                    Aucun compte.
                    {{ peut('GERER_COMPTES') ? 'Ouvrez-en un depuis Comptes et relevés.' : 'Les Finances l’ouvrent depuis Comptes et relevés.' }}
                </p>
                <ul v-else class="flex flex-col gap-2 m-0 p-0 list-none">
                    <li v-for="compte in comptes" :key="compte.idCompte" class="ligne-compte">
                        <router-link :to="{ path: '/comptes', query: { compte: compte.idCompte } }" class="font-medium">{{ compte.numeroCompte }}</router-link>
                        <span class="text-muted-color">{{ compte.typeCompte || '—' }}</span>
                        <span class="font-medium whitespace-nowrap">{{ montant(compte.solde) }}</span>
                        <Statut v-bind="statutCompte(compte.statut)" />
                    </li>
                </ul>
            </div>
        </div>

        <FormulaireClient v-if="client" v-model:visible="modification" :client="client" @enregistre="apresModification" />
        <MotDePasseClient v-if="client" v-model:visible="nouveauMotDePasse" :client="client" @enregistre="apresMotDePasse" />
    </section>
</template>

<style scoped>
.fiche {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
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

.ligne-compte {
    display: grid;
    grid-template-columns: minmax(9rem, 1fr) auto;
    gap: 0.25rem 1rem;
    align-items: center;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--surface-border);
}

.ligne-compte:last-child {
    border-bottom: none;
}

@media (min-width: 576px) {
    .ligne-compte {
        grid-template-columns: minmax(9rem, 1.2fr) 1fr auto auto;
    }
}
</style>
