<script setup>
import { ErreurApi } from '@/service/erreurs';
import { http } from '@/service/http';
import { computed, onBeforeUnmount, ref, watch } from 'vue';

/**
 * Le fichier d'origine d'un document (GET /api/documents/{id}/fichier), lu en blob : une image s'affiche, un PDF s'ouvre
 * dans un cadre, un autre type (TIFF compris, que les navigateurs n'affichent pas) n'a que le téléchargement. Un fichier
 * introuvable donne un message ; la fiche reste lisible. L'adresse du blob est libérée en quittant.
 */
const props = defineProps({
    idDocument: { type: Number, required: true },
    nomFichier: { type: String, default: '' }
});

const adresse = ref('');
const type = ref('');
const chargement = ref(false);
const erreur = ref('');
let numero = 0;

const IMAGES_AFFICHABLES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp'];
const image = computed(() => IMAGES_AFFICHABLES.includes(type.value));
const pdf = computed(() => type.value === 'application/pdf');
const nom = computed(() => props.nomFichier || `document-${props.idDocument}`);

function liberer() {
    if (adresse.value) {
        URL.revokeObjectURL(adresse.value);
        adresse.value = '';
    }
}

async function charger() {
    const lecture = ++numero;
    liberer();
    type.value = '';
    erreur.value = '';
    chargement.value = true;
    try {
        const { data } = await http.get(`/documents/${props.idDocument}/fichier`, { responseType: 'blob' });
        if (lecture === numero) {
            type.value = (data.type || '').split(';')[0].trim().toLowerCase();
            adresse.value = URL.createObjectURL(data);
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            erreur.value = e.statut === 404 ? 'Le fichier n’a pas pu être lu : il est introuvable sur le serveur.' : `Le fichier n’a pas pu être lu : ${e.message}`;
        }
    } finally {
        if (lecture === numero) {
            chargement.value = false;
        }
    }
}

watch(() => props.idDocument, charger, { immediate: true });
onBeforeUnmount(liberer);
</script>

<template>
    <div class="flex flex-col gap-3">
        <Skeleton v-if="chargement" height="16rem" />
        <Message v-else-if="erreur" severity="warn" icon="pi pi-exclamation-triangle">{{ erreur }}</Message>
        <template v-else-if="adresse">
            <img v-if="image" :src="adresse" :alt="`Fichier du document : ${nom}`" class="apercu" />
            <iframe v-else-if="pdf" :src="adresse" :title="`Fichier du document : ${nom}`" class="apercu apercu-pdf"></iframe>
            <p v-else class="text-muted-color">Ce type de fichier ne s’affiche pas ici : téléchargez-le pour le voir.</p>
            <a :href="adresse" :download="nom" class="p-button p-button-outlined self-start telecharger"><i class="pi pi-download" aria-hidden="true"></i> Télécharger</a>
        </template>
    </div>
</template>

<style scoped>
.apercu {
    width: 100%;
    max-height: 40rem;
    object-fit: contain;
    border: 1px solid var(--p-content-border-color);
    border-radius: var(--p-content-border-radius);
    background: #fff;
}

.apercu-pdf {
    height: 40rem;
}

.telecharger {
    gap: 0.5rem;
    text-decoration: none;
}
</style>
