<script setup>
import ChoixClient from '@/components/ChoixClient.vue';
import Champ from '@/components/Champ.vue';
import ComptesDuClient from '@/components/credit/ComptesDuClient.vue';
import { ErreurApi } from '@/service/erreurs';
import { duree, fourchette, taux } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { computed, reactive, ref, watch } from 'vue';

/**
 * Un prêt accordé sans demande, pour un client venu à l'agence (POST /api/prets, Engagements) : le client, le produit
 * (ses bornes s'affichent), le montant, la durée et le compte qui reçoit les fonds. Le serveur suit le même chemin
 * qu'un octroi : bornes du produit, endettement d'au plus 33 %, échéancier, versement. Son refus s'affiche en haut du
 * formulaire, ou sous le champ en cause.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['accorde']);

const saisie = reactive({ client: null, idProduit: null, montant: null, duree: null, idCompte: null });
const sansCompte = ref(false);
const produits = ref([]);
const erreurProduits = ref('');
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { client: 'client', idProduit: 'produitPret', montant: 'montantAccorde', duree: 'dureeMois', idCompte: 'compteDeblocage' });

// Le client n'est retenu qu'une fois choisi dans la liste (un objet avec son numéro), pas pendant la frappe
const client = computed(() => (saisie.client && typeof saisie.client === 'object' && saisie.client.idClient ? saisie.client : null));
const produit = computed(() => produits.value.find((p) => p.idProduit === saisie.idProduit) ?? null);
const aideProduit = computed(() => (produit.value ? `${fourchette(produit.value.montantMin, produit.value.montantMax)}, ${duree(produit.value.dureeMinMois, produit.value.dureeMaxMois)}, taux de ${taux(produit.value.tauxInteret)}.` : ''));

async function chargerProduits() {
    erreurProduits.value = '';
    try {
        const { data } = await http.get('/produits-pret');
        produits.value = [...(data ?? [])].sort((a, b) => (a.nomProduit ?? '').localeCompare(b.nomProduit ?? '', 'fr'));
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        erreurProduits.value = e.message;
    }
}

watch(visible, (ouvert) => {
    if (ouvert) {
        Object.assign(saisie, { client: null, idProduit: null, montant: null, duree: null, idCompte: null });
        sansCompte.value = false;
        vider();
        if (produits.value.length === 0) {
            chargerProduits();
        }
    }
});
watch(
    () => client.value?.idClient,
    () => {
        saisie.idCompte = null;
        sansCompte.value = false;
    }
);

function verifier() {
    vider();
    if (!client.value) {
        erreurs.client = 'Choisissez le client.';
    }
    if (!saisie.idProduit) {
        erreurs.produitPret = 'Choisissez le produit de prêt.';
    }
    if (!(saisie.montant > 0)) {
        erreurs.montantAccorde = 'Saisissez un montant supérieur à 0.';
    }
    if (!(saisie.duree > 0)) {
        erreurs.dureeMois = 'Saisissez une durée d’au moins 1 mois.';
    }
    if (client.value && !saisie.idCompte && !sansCompte.value) {
        erreurs.compteDeblocage = 'Choisissez le compte qui recevra les fonds.';
    }
    return Object.keys(erreurs).length === 0 && !sansCompte.value;
}

async function accorder() {
    if (!verifier()) {
        return;
    }
    const corps = {
        client: { idClient: client.value.idClient },
        produitPret: { idProduit: saisie.idProduit },
        montantAccorde: saisie.montant,
        dureeMois: saisie.duree,
        compteDeblocage: { idCompte: saisie.idCompte }
    };
    let pret = null;
    const reussi = await envoyer(async () => {
        pret = (await http.post('/prets', corps)).data;
    });
    if (reussi) {
        visible.value = false;
        emit('accorde', pret);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Accorder un prêt sans demande" class="w-full max-w-xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-pret-sans-demande" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="accorder">
            <p class="m-0 text-muted-color">Pour un client venu à l’agence. Le serveur vérifie les bornes du produit et l’endettement du client, comme pour une demande.</p>
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Message v-if="erreurProduits" severity="error" icon="pi pi-exclamation-circle">
                Produits de prêt : {{ erreurProduits }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="chargerProduits" />
            </Message>
            <Champ id="client-pret-sans-demande" libelle="Client" :erreur="erreurs.client" obligatoire>
                <ChoixClient v-model="saisie.client" input-id="client-pret-sans-demande" :invalid="!!erreurs.client" />
            </Champ>
            <Champ id="produit-pret-sans-demande" libelle="Produit de prêt" :erreur="erreurs.produitPret" :aide="aideProduit" obligatoire>
                <Select
                    v-model="saisie.idProduit"
                    label-id="produit-pret-sans-demande"
                    aria-labelledby="produit-pret-sans-demande-libelle"
                    :options="produits"
                    option-label="nomProduit"
                    option-value="idProduit"
                    placeholder="Choisir un produit"
                    :invalid="!!erreurs.produitPret"
                    fluid
                />
            </Champ>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Champ id="montant-pret-sans-demande" libelle="Montant accordé" :erreur="erreurs.montantAccorde" obligatoire>
                    <InputNumber v-model="saisie.montant" input-id="montant-pret-sans-demande" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.montantAccorde" fluid />
                </Champ>
                <Champ id="duree-pret-sans-demande" libelle="Durée" :erreur="erreurs.dureeMois" obligatoire>
                    <InputNumber v-model="saisie.duree" input-id="duree-pret-sans-demande" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" mois" :invalid="!!erreurs.dureeMois" fluid />
                </Champ>
            </div>
            <Champ v-if="client" id="compte-pret-sans-demande" libelle="Compte qui recevra les fonds" :erreur="erreurs.compteDeblocage" aide="Un compte actif du client : le montant du prêt y est versé dès l’accord." obligatoire>
                <ComptesDuClient v-model="saisie.idCompte" :id-client="client.idClient" input-id="compte-pret-sans-demande" :invalid="!!erreurs.compteDeblocage" @vide="sansCompte = true" />
            </Champ>
            <p class="m-0">L’accord crée le prêt et son échéancier, et verse les fonds sur ce compte.</p>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-pret-sans-demande" label="Accorder le prêt" icon="pi pi-check" :loading="occupe" :disabled="sansCompte" />
        </template>
    </Dialog>
</template>
