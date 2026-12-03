<script setup>
import { ErreurApi } from '@/service/erreurs';
import { montant } from '@/service/format';
import { http } from '@/service/http';
import { computed, ref, watch } from 'vue';

/**
 * Le choix d'un compte actif d'un client (GET /api/comptes?idClient=&statut=ACTIF) : celui qui reçoit les fonds d'un
 * prêt, ou celui que l'on prélève pour une échéance. Le modèle est le numéro du compte choisi (idCompte), ou null.
 * Un compte déjà choisi et toujours actif reste choisi (retour à la saisie après un refus du serveur) ; sinon le compte
 * « parDefaut » est choisi d'office s'il est dans la liste, sinon le premier. Sans compte actif, le composant le dit et
 * émet « vide ».
 */
const idCompte = defineModel({ type: Number, default: null });
const props = defineProps({
    idClient: { type: Number, required: true },
    inputId: { type: String, required: true },
    invalid: { type: Boolean, default: false },
    parDefaut: { type: Number, default: null }
});
const emit = defineEmits(['vide']);

const comptes = ref([]);
const chargement = ref(true);
const erreur = ref('');
let numero = 0;

const options = computed(() => comptes.value.map((c) => ({ valeur: c.idCompte, libelle: `${c.numeroCompte} · ${c.typeCompte || 'Compte'} · ${montant(c.solde, c.devise)}` })));

async function charger() {
    const demande = ++numero;
    chargement.value = true;
    erreur.value = '';
    try {
        const { data } = await http.get('/comptes', { params: { idClient: props.idClient, statut: 'ACTIF', taille: 50, tri: 'idCompte,asc' } });
        if (demande !== numero) {
            return;
        }
        comptes.value = data ?? [];
        if (comptes.value.length === 0) {
            idCompte.value = null;
            emit('vide');
        } else {
            const choisi = comptes.value.find((c) => c.idCompte === idCompte.value) ?? comptes.value.find((c) => c.idCompte === props.parDefaut) ?? comptes.value[0];
            idCompte.value = choisi.idCompte;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (demande === numero) {
            comptes.value = [];
            idCompte.value = null;
            erreur.value = e.message;
        }
    } finally {
        if (demande === numero) {
            chargement.value = false;
        }
    }
}

watch(() => props.idClient, charger, { immediate: true });
</script>

<template>
    <Skeleton v-if="chargement" height="2.6rem" />
    <Message v-else-if="erreur" severity="error" icon="pi pi-exclamation-circle">
        {{ erreur }}
        <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
    </Message>
    <Message v-else-if="comptes.length === 0" severity="warn" icon="pi pi-exclamation-triangle">Ce client n’a aucun compte actif : demandez aux Finances de lui en ouvrir un.</Message>
    <Select v-else v-model="idCompte" :label-id="inputId" :aria-labelledby="`${inputId}-libelle`" :options="options" option-label="libelle" option-value="valeur" :invalid="invalid" fluid />
</template>
