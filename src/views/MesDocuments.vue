<script setup>
import DepotClient from '@/components/client/DepotClient.vue';
import MonDocument from '@/components/client/MonDocument.vue';
import Statut from '@/components/Statut.vue';
import { expiree } from '@/service/documents';
import { ErreurApi } from '@/service/erreurs';
import { chargerPiecesDemandees, documentsARefaire, entierPositif } from '@/service/espaceClient';
import { date } from '@/service/format';
import { http } from '@/service/http';
import { etatPiece, statutDocument } from '@/service/libelles';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Les documents du client, dans l'ordre du serveur (le plus récent d'abord), et leur dépôt. La fiche d'un document
 * s'ouvre par l'adresse (/mes-documents?document=42) ; /mes-documents?deposer=1 ouvre le dépôt. Le serveur ne rend que
 * les documents du client connecté, sans leur lecture automatique. En haut, « À faire » (2026-12-18) : les documents
 * rejetés ou expirés à redéposer, et les pièces demandées pour ses demandes de prêt en attente, avec « Déposer ».
 */
const route = useRoute();
const router = useRouter();

const idDocument = computed(() => entierPositif(route.query.document));
const documents = reactive({ lignes: [], chargement: true, erreur: '' });
let numero = 0;

async function charger() {
    const lecture = ++numero;
    documents.chargement = true;
    documents.erreur = '';
    try {
        const { data } = await http.get('/documents');
        if (lecture === numero) {
            documents.lignes = data ?? [];
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            documents.erreur = e.message;
        }
    } finally {
        if (lecture === numero) {
            documents.chargement = false;
        }
    }
}

// ----- À faire : documents à redéposer, pièces demandées pour les demandes en attente -----
const aRefaire = computed(() => documentsARefaire(documents.lignes));
const piecesDemandees = ref([]);
async function chargerPieces() {
    piecesDemandees.value = await chargerPiecesDemandees();
}

// Un document sans statut enregistré est en attente (règle du serveur)
const statutDe = (document) => document.statutVerification || 'EN_ATTENTE';
// « Déposé le 08/12/2026 · Prêt n° 3 »
const depose = (document) => [`Déposé le ${date(document.dateUpload)}`, document.idPret ? `Prêt n° ${document.idPret}` : ''].filter(Boolean).join(' · ');

// ----- Déposer : après la réussite, le message et la liste relue -----
const depot = ref(false);
const typeADeposer = ref('');
const reussite = ref('');

function deposer(type = '') {
    reussite.value = '';
    typeADeposer.value = typeof type === 'string' ? type : '';
    depot.value = true;
}

function apresDepot() {
    reussite.value = 'Document reçu : la SCE va le vérifier.';
    charger();
    chargerPieces();
}

// /mes-documents?deposer=1 ouvre le dépôt, puis l'adresse est quittée : y revenir ne le rouvre pas
function ouvrirDepuisAdresse() {
    const valeur = route.query.deposer;
    if (valeur === undefined) {
        return;
    }
    const reste = { ...route.query };
    delete reste.deposer;
    router.replace({ query: reste });
    if (valeur === '1') {
        deposer();
    }
}

function sansParametre(nom) {
    const reste = { ...route.query };
    delete reste[nom];
    router.push({ query: reste });
}

watch(() => route.query.deposer, ouvrirDepuisAdresse);

onMounted(() => {
    charger();
    chargerPieces();
    ouvrirDepuisAdresse();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Mes documents</h1>
                <p>Vos pièces : dépôt, suivi de la vérification et aperçu.</p>
            </div>
            <Button label="Déposer un document" icon="pi pi-upload" @click="deposer" />
        </div>

        <Message v-if="reussite" severity="success" icon="pi pi-check-circle" closable @close="reussite = ''">{{ reussite }}</Message>

        <MonDocument v-if="idDocument" :id-document="idDocument" @fermer="sansParametre('document')" />

        <section v-if="!idDocument && (aRefaire.length || piecesDemandees.length)" id="a-faire" class="card flex flex-col gap-4" aria-labelledby="titre-a-faire">
            <h2 id="titre-a-faire" class="titre-section">À faire</h2>
            <ul v-if="aRefaire.length" class="flex flex-col gap-2 m-0 p-0 list-none">
                <li v-for="d in aRefaire" :key="`document-${d.idDocument}`" class="break-words">
                    <strong>{{ d.typeDocument || 'Document' }}</strong> :
                    <template v-if="d.statutVerification === 'REJETE'">rejeté{{ d.motifRejet ? ` (${d.motifRejet})` : '' }}, déposez-le à nouveau.</template>
                    <template v-else>expiré le {{ date(d.dateExpiration) }}, déposez une pièce à jour.</template>
                </li>
            </ul>
            <div v-for="{ demande, pieces } in piecesDemandees" :key="`demande-${demande.idDemande}`" class="flex flex-col gap-2">
                <h3 class="m-0 text-base">Pièces demandées pour votre demande de prêt n° {{ demande.idDemande }}{{ demande.nomProduit ? ` · ${demande.nomProduit}` : '' }}</h3>
                <ul class="flex flex-col gap-2 m-0 p-0 list-none">
                    <li v-for="piece in pieces" :key="piece.typePiece" class="flex flex-wrap items-center justify-between gap-2">
                        <span class="break-words">{{ piece.typePiece }}</span>
                        <span class="flex flex-wrap items-center gap-2">
                            <Statut v-bind="etatPiece(piece.etat)" />
                            <Button v-if="piece.etat !== 'EN_VERIFICATION'" label="Déposer" icon="pi pi-upload" size="small" outlined :aria-label="`Déposer ${piece.typePiece}`" @click="deposer(piece.typePiece)" />
                        </span>
                    </li>
                </ul>
            </div>
        </section>

        <!-- La liste reste en place derrière une fiche (v-show) -->
        <section v-show="!idDocument" id="liste-mes-documents" class="card flex flex-col gap-4" aria-labelledby="titre-mes-documents">
            <h2 id="titre-mes-documents" class="titre-section">Vos documents</h2>
            <Message v-if="documents.erreur" severity="error" icon="pi pi-exclamation-circle">
                {{ documents.erreur }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
            </Message>
            <p v-else-if="documents.chargement && documents.lignes.length === 0" class="text-muted-color">Chargement de vos documents…</p>
            <p v-else-if="documents.lignes.length === 0">Vous n’avez encore déposé aucun document.</p>
            <ul v-else class="flex flex-col gap-3 m-0 p-0 list-none">
                <li v-for="ligne in documents.lignes" :key="ligne.idDocument">
                    <router-link :to="{ query: { ...route.query, document: ligne.idDocument } }" class="carte-lien">
                        <span class="flex flex-wrap items-center justify-between gap-2">
                            <span class="font-semibold break-words">{{ ligne.typeDocument || 'Document' }}</span>
                            <Statut v-bind="statutDocument(ligne.statutVerification)" />
                        </span>
                        <span class="break-all">{{ ligne.nomFichier || '—' }}</span>
                        <span class="text-sm text-muted-color">{{ depose(ligne) }}</span>
                        <span v-if="statutDe(ligne) === 'REJETE' && ligne.motifRejet" class="break-words"><strong>Motif du rejet :</strong> {{ ligne.motifRejet }}</span>
                        <span v-if="expiree(ligne)" class="champ-erreur">Expirée le {{ date(ligne.dateExpiration) }} : déposez une pièce à jour.</span>
                        <span v-if="statutDe(ligne) === 'ECHEC_LECTURE'">Le document n’a pas pu être lu : déposez une image plus nette.</span>
                    </router-link>
                </li>
            </ul>
        </section>

        <DepotClient v-model:visible="depot" :type-initial="typeADeposer" @depose="apresDepot" />
    </div>
</template>
