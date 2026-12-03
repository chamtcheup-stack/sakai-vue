<script setup>
import { ErreurApi } from '@/service/erreurs';
import { http } from '@/service/http';
import { ref } from 'vue';

/**
 * Choix d'un client par son nom, son prénom, son e-mail ou son téléphone (GET /api/clients?recherche=, 10 résultats).
 * Le modèle est le client choisi ({ idClient, nomComplet, … }), ou ce qui est en train d'être tapé : le parent ne
 * retient qu'un objet qui a un idClient.
 */
const client = defineModel({ type: [Object, String], default: null });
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
        const { data } = await http.get('/clients', { params: { recherche: query.trim(), taille: 10 } });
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

const detail = (c) => [c.email, c.telephone, c.ville].filter(Boolean).join(' · ');
</script>

<template>
    <div class="flex flex-col gap-1">
        <AutoComplete v-model="client" :input-id="inputId" :suggestions="suggestions" option-label="nomComplet" :min-length="2" :delay="250" force-selection :invalid="invalid" placeholder="Nom, prénom, e-mail ou téléphone" fluid @complete="chercher">
            <template #option="{ option }">
                <div class="flex flex-col">
                    <span class="font-medium">{{ option.nomComplet }}</span>
                    <small v-if="detail(option)" class="text-muted-color">{{ detail(option) }}</small>
                </div>
            </template>
            <template #empty>Aucun client trouvé.</template>
        </AutoComplete>
        <small v-if="erreur" class="champ-erreur" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ erreur }}</small>
    </div>
</template>
