<script setup>
import ApercuFichier from '@/components/documents/ApercuFichier.vue';
import Statut from '@/components/Statut.vue';
import { aVerifier, expiree } from '@/service/documents';
import { ErreurApi } from '@/service/erreurs';
import { date } from '@/service/format';
import { http } from '@/service/http';
import { statutDocument } from '@/service/libelles';
import { computed, ref, watch } from 'vue';

/**
 * La fiche d'un document du client : ce qu'il a déposé, où en est la vérification de la SCE (le motif d'un rejet, le
 * conseil pour un document illisible) et l'aperçu du fichier. La lecture automatique reste au personnel : le serveur ne
 * la rend pas au client (DocumentDTO.pourClient), et le document d'un autre client lui répond 404.
 */
const props = defineProps({ idDocument: { type: Number, required: true } });
const emit = defineEmits(['fermer']);

const document = ref(null);
const chargement = ref(true);
const erreur = ref('');
const introuvable = ref(false);
let numero = 0;

// Un document sans statut enregistré est en attente (règle du serveur)
const statut = computed(() => document.value?.statutVerification || 'EN_ATTENTE');

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    erreur.value = '';
    introuvable.value = false;
    try {
        const { data } = await http.get(`/documents/${props.idDocument}`);
        if (lecture === numero) {
            document.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            document.value = null;
            introuvable.value = e.statut === 404;
            erreur.value = introuvable.value ? 'Ce document n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
}

watch(
    () => props.idDocument,
    () => {
        document.value = null;
        charger();
    },
    { immediate: true }
);
</script>

<template>
    <section id="mon-document" class="flex flex-col gap-6" aria-labelledby="titre-mon-document">
        <div class="flex flex-col gap-1 min-w-0">
            <Button label="Retour à mes documents" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
            <h2 id="titre-mon-document" class="break-words">{{ document?.typeDocument || `Document n° ${idDocument}` }}</h2>
            <p v-if="document" class="flex flex-wrap items-center gap-2 text-muted-color">
                <span>Déposé le {{ date(document.dateUpload) }}</span>
                <Statut v-bind="statutDocument(statut)" />
            </p>
        </div>

        <Message v-if="erreur" :severity="introuvable ? 'warn' : 'error'" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button v-if="!introuvable" label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !document" height="10rem" />
        <template v-else-if="document">
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div class="card flex flex-col gap-4">
                    <h3 class="titre-section">Votre document</h3>
                    <dl class="fiche">
                        <div>
                            <dt>Fichier</dt>
                            <dd class="break-all">{{ document.nomFichier || '—' }}</dd>
                        </div>
                        <div v-if="document.dateExpiration">
                            <dt>Expire le</dt>
                            <dd>{{ date(document.dateExpiration) }}<template v-if="expiree(document)"> : la pièce a expiré, déposez une pièce à jour.</template></dd>
                        </div>
                        <div>
                            <dt>Prêt concerné</dt>
                            <dd>
                                <router-link v-if="document.idPret" :to="{ path: '/mes-prets', query: { pret: document.idPret } }">Prêt n° {{ document.idPret }}</router-link>
                                <template v-else>—</template>
                            </dd>
                        </div>
                    </dl>
                </div>

                <div class="card flex flex-col gap-4">
                    <h3 class="titre-section">Vérification</h3>
                    <template v-if="aVerifier(document)">
                        <p class="m-0">Votre document attend la vérification de la SCE.</p>
                        <p v-if="statut === 'ECHEC_LECTURE'" class="m-0">Le document n’a pas pu être lu : déposez une image plus nette.</p>
                    </template>
                    <template v-else>
                        <p class="m-0 font-medium">
                            {{ statutDocument(statut).libelle }}<template v-if="document.dateVerification"> le {{ date(document.dateVerification) }}</template>
                        </p>
                        <p v-if="statut === 'REJETE' && document.motifRejet" class="m-0 break-words"><strong>Motif du rejet :</strong> {{ document.motifRejet }}</p>
                    </template>
                </div>
            </div>

            <div class="card flex flex-col gap-4">
                <h3 class="titre-section">Fichier déposé</h3>
                <ApercuFichier :id-document="idDocument" :nom-fichier="document.nomFichier || ''" />
            </div>
        </template>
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
</style>
