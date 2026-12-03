<script setup>
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { http } from '@/service/http';
import { statutCompte } from '@/service/libelles';
import { ref } from 'vue';

/**
 * Choix d'un compte par son numéro ou le nom de son titulaire (GET /api/comptes?recherche=, 10 résultats). Le modèle
 * est le compte choisi ({ idCompte, numeroCompte, nomClient, … }), ou ce qui est en train d'être tapé : le parent ne
 * retient qu'un objet qui a un idCompte.
 */
const compte = defineModel({ type: [Object, String], default: null });
defineProps({
    inputId: { type: String, required: true },
    invalid: { type: Boolean, default: false }
});

const suggestions = ref([]);
const erreur = ref('');
let numero = 0;

async function chercher({ query }) {
    const demande = ++numero;
    try {
        const { data } = await http.get('/comptes', { params: { recherche: query.trim(), taille: 10 } });
        if (demande === numero) {
            suggestions.value = data;
            erreur.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (demande === numero) {
            suggestions.value = [];
            erreur.value = e.message;
        }
    }
}
</script>

<template>
    <div class="flex flex-col gap-1">
        <AutoComplete
            v-model="compte"
            :input-id="inputId"
            :suggestions="suggestions"
            option-label="numeroCompte"
            :min-length="2"
            :delay="250"
            force-selection
            :invalid="invalid"
            placeholder="Numéro de compte ou nom du titulaire"
            fluid
            @complete="chercher"
        >
            <template #option="{ option }">
                <div class="flex w-full items-center justify-between gap-3">
                    <div class="flex flex-col min-w-0">
                        <span class="font-medium">{{ option.numeroCompte }}</span>
                        <small class="text-muted-color">{{ [option.nomClient, option.typeCompte].filter(Boolean).join(' · ') }}</small>
                    </div>
                    <Statut v-bind="statutCompte(option.statut)" />
                </div>
            </template>
            <template #empty>Aucun compte trouvé.</template>
        </AutoComplete>
        <small v-if="erreur" class="champ-erreur" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ erreur }}</small>
    </div>
</template>
