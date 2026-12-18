<script setup>
import Champ from '@/components/Champ.vue';
import { DELAI_LECTURE, EXTENSIONS_ACCEPTEES, TAILLE_MAX_ENVOI, verifierFichiers } from '@/service/documents';
import { ErreurApi } from '@/service/erreurs';
import { TYPES_PIECES_CLIENT } from '@/service/espaceClient';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { reactive, ref, watch } from 'vue';

/**
 * Le dépôt d'une pièce par le client : un seul fichier par envoi (POST /api/documents/upload, champ « file »), son type
 * (obligatoire ici, alors que le serveur l'accepte vide) et, au choix, le prêt qu'elle concerne. Le serveur prend le
 * client connecté, range le fichier et le lit en arrière-plan (2026-12-18) ; le délai de 5 minutes reste pour l'envoi.
 * La lecture n'est pas montrée : c'est la SCE qui vérifie le document. typeInitial préremplit le type : une pièce
 * demandée pour une demande de prêt, depuis « Mes documents ».
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({
    typeInitial: { type: String, default: '' }
});
const emit = defineEmits(['depose']);

const saisie = reactive({ fichier: null, typeDocument: '', idPret: null });
const champFichier = ref(null);
const prets = reactive({ options: [], erreur: '' });

const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { fichier: 'file', typeDocument: 'typeDocument', idPret: 'idPret' });

const accepte = EXTENSIONS_ACCEPTEES.map((e) => `.${e}`).join(',');

// Ses prêts, les plus récents d'abord, pour le choix facultatif du prêt concerné
async function chargerPrets() {
    prets.erreur = '';
    try {
        const { data } = await http.get('/prets', { params: { taille: 50, tri: 'idPret,desc' } });
        prets.options = (data ?? []).map((p) => ({ valeur: p.idPret, libelle: [p.numeroPret, p.nomProduit].filter(Boolean).join(' · ') }));
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        prets.options = [];
        prets.erreur = e.message;
    }
}

// Chaque ouverture repart d'un formulaire vide, avec ses prêts relus
watch(visible, (ouverte) => {
    if (ouverte) {
        vider();
        Object.assign(saisie, { fichier: null, typeDocument: props.typeInitial ?? '', idPret: null });
        if (champFichier.value) {
            champFichier.value.value = '';
        }
        chargerPrets();
    }
});

function choisir(evenement) {
    saisie.fichier = evenement.target.files?.[0] ?? null;
}

// Les refus de verifierFichiers ; pour un fichier seul, la limite de taille se dit au singulier
function refusFichier(fichier) {
    if (!fichier) {
        return 'Choisissez un fichier.';
    }
    const refus = verifierFichiers([fichier]);
    // Sans sa taille, le fichier passerait : c'est elle seule qui est en cause
    if (refus && fichier.size > TAILLE_MAX_ENVOI && !verifierFichiers([{ name: fichier.name, size: 0 }])) {
        return 'Le fichier dépasse 10 Mo : choisissez-en un plus léger.';
    }
    return refus;
}

async function deposer() {
    if (occupe.value) {
        return;
    }
    const refus = refusFichier(saisie.fichier);
    const type = saisie.typeDocument.trim();
    if (refus || !type) {
        vider();
        if (refus) {
            erreurs.file = refus;
        }
        if (!type) {
            erreurs.typeDocument = 'Le type de document est obligatoire.';
        }
        return;
    }

    const corps = new FormData();
    corps.append('file', saisie.fichier);
    corps.append('typeDocument', type);
    if (saisie.idPret) {
        corps.append('idPret', String(saisie.idPret));
    }
    const ok = await envoyer(() => http.post('/documents/upload', corps, { timeout: DELAI_LECTURE }));
    if (ok) {
        visible.value = false;
        emit('depose');
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Déposer un document" class="w-full max-w-xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-depot-client" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="deposer">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>

            <Champ id="fichier-depot-client" libelle="Fichier" :erreur="erreurs.file" aide="Une image PNG, JPEG ou TIFF, ou un PDF ; 10 Mo au plus." obligatoire>
                <input id="fichier-depot-client" ref="champFichier" type="file" :accept="accepte" class="choix-fichier" :disabled="occupe" :aria-invalid="!!erreurs.file" @change="choisir" />
            </Champ>

            <Champ id="type-depot-client" libelle="Type de document" :erreur="erreurs.typeDocument" aide="Choisissez dans la liste ou écrivez-le." obligatoire>
                <InputText id="type-depot-client" v-model="saisie.typeDocument" list="types-depot-client" maxlength="100" autocomplete="off" :disabled="occupe" :invalid="!!erreurs.typeDocument" fluid />
                <datalist id="types-depot-client">
                    <option v-for="t in TYPES_PIECES_CLIENT" :key="t" :value="t"></option>
                </datalist>
            </Champ>

            <Champ id="pret-depot-client" libelle="Prêt concerné" :erreur="erreurs.idPret" aide="Facultatif : le prêt que ce document concerne.">
                <Select
                    v-model="saisie.idPret"
                    label-id="pret-depot-client"
                    aria-labelledby="pret-depot-client-libelle"
                    :options="prets.options"
                    option-label="libelle"
                    option-value="valeur"
                    placeholder="Aucun"
                    show-clear
                    empty-message="Vous n’avez aucun prêt."
                    :disabled="occupe"
                    :invalid="!!erreurs.idPret"
                    fluid
                />
            </Champ>
            <Message v-if="prets.erreur" severity="warn" icon="pi pi-exclamation-triangle">Vos prêts n’ont pas pu être lus : {{ prets.erreur }}</Message>

            <Message v-if="occupe" severity="info" icon="pi pi-spin pi-spinner">Envoi du document…</Message>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-depot-client" label="Envoyer" icon="pi pi-upload" :loading="occupe" />
        </template>
    </Dialog>
</template>

<style scoped>
.choix-fichier {
    max-width: 100%;
}

/* Le bouton du choix de fichier : le style de base de Tailwind l'efface, il reprend l'allure d'un bouton bordé */
.choix-fichier::file-selector-button {
    margin-right: 0.75rem;
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--p-primary-color);
    border-radius: var(--p-content-border-radius);
    background: transparent;
    color: var(--p-primary-color);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
}

.choix-fichier::file-selector-button:hover {
    background: var(--p-primary-50);
}
</style>
