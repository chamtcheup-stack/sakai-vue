<script setup>
import ChampsLus from '@/components/documents/ChampsLus.vue';
import Champ from '@/components/Champ.vue';
import { DELAI_LECTURE, EXTENSIONS_ACCEPTEES, verifierFichiers } from '@/service/documents';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { CHAMPS_A_TROUVER } from '@/service/libelles';
import { reactive, ref, watch } from 'vue';

/**
 * Essai de lecture d'un fichier, sans rien enregistrer (POST /api/documents/extraire, champ « fichier »). Le serveur
 * prend « nom, montant, date » quand « requis » est vide : ces trois cases sont cochées au départ, et au moins une doit
 * l'être. Un fichier abîmé fait échouer la lecture côté serveur (500) : le message l'explique.
 */
const visible = defineModel('visible', { type: Boolean, default: false });

const REQUIS_DU_SERVEUR = ['nom', 'montant', 'date'];
const saisie = reactive({ fichier: null, requis: [...REQUIS_DU_SERVEUR] });
const champFichier = ref(null);
const resultat = ref(null);

const { occupe, erreurs, message, statut, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { fichier: 'fichier', requis: 'requis' });

const accepte = EXTENSIONS_ACCEPTEES.map((e) => `.${e}`).join(',');

watch(visible, (ouverte) => {
    if (ouverte) {
        vider();
        saisie.fichier = null;
        saisie.requis = [...REQUIS_DU_SERVEUR];
        if (champFichier.value) {
            champFichier.value.value = '';
        }
        resultat.value = null;
    }
});

function choisir(evenement) {
    saisie.fichier = evenement.target.files?.[0] ?? null;
}

async function lire() {
    const refusFichier = verifierFichiers(saisie.fichier ? [saisie.fichier] : []);
    if (refusFichier || saisie.requis.length === 0) {
        vider();
        if (refusFichier) {
            erreurs.fichier = refusFichier;
        }
        if (saisie.requis.length === 0) {
            erreurs.requis = 'Cochez au moins un champ à trouver.';
        }
        return;
    }

    const corps = new FormData();
    corps.append('fichier', saisie.fichier);
    corps.append('requis', saisie.requis.join(','));
    let lu = null;
    resultat.value = null;
    const ok = await envoyer(async () => {
        lu = (await http.post('/documents/extraire', corps, { timeout: DELAI_LECTURE })).data;
    });
    if (ok) {
        resultat.value = lu;
    } else if (statut.value === 500) {
        // Le serveur n'a pas su ouvrir le fichier : il le dit en termes généraux
        message.value = 'La lecture de ce fichier a échoué : il est peut-être abîmé, ou d’un format que le serveur ne lit pas.';
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Essayer une lecture" class="w-full max-w-2xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-essai" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="lire">
            <p class="text-muted-color">Le serveur lit le fichier et montre ce qu’il en tire, sans rien enregistrer.</p>
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>

            <Champ id="fichier-essai" libelle="Fichier" :erreur="erreurs.fichier" aide="PNG, JPEG, TIFF ou PDF ; 10 Mo au plus." obligatoire>
                <input id="fichier-essai" ref="champFichier" type="file" :accept="accepte" class="choix-fichier" :aria-invalid="!!erreurs.fichier" @change="choisir" />
            </Champ>

            <fieldset class="flex flex-col gap-2 border-0 p-0 m-0">
                <legend class="font-medium mb-2">Champs à trouver</legend>
                <div class="flex flex-wrap gap-x-5 gap-y-2">
                    <div v-for="c in CHAMPS_A_TROUVER" :key="c.valeur" class="flex items-center gap-2">
                        <Checkbox v-model="saisie.requis" :input-id="`requis-essai-${c.valeur}`" :value="c.valeur" :invalid="!!erreurs.requis" />
                        <label :for="`requis-essai-${c.valeur}`">{{ c.libelle }}</label>
                    </div>
                </div>
                <small v-if="erreurs.requis" id="requis-essai-erreur" class="champ-erreur" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ erreurs.requis }}</small>
            </fieldset>

            <section v-if="resultat" id="resultat-essai" class="flex flex-col gap-4 border-t border-surface pt-4" aria-live="polite">
                <Message severity="info" icon="pi pi-info-circle">Rien n’a été enregistré. Pour garder la pièce, déposez-la avec « Déposer des documents ».</Message>
                <ChampsLus :score-confiance="resultat.scoreConfiance" :champs-connus="resultat.extraction?.champsConnus" :champs-inconnus="resultat.extraction?.champsInconnus" :erreurs="resultat.erreurs ?? []" :texte="resultat.extraction?.texte" />
            </section>
        </form>
        <template #footer>
            <Button label="Fermer" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-essai" :label="occupe ? 'Lecture en cours…' : 'Lire'" icon="pi pi-eye" :loading="occupe" />
        </template>
    </Dialog>
</template>

<style scoped>
.choix-fichier {
    max-width: 100%;
}

/* Le bouton du choix de fichiers : le style de base de Tailwind l'efface, il reprend l'allure d'un bouton bordé */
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
