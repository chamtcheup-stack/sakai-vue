<script setup>
import ChoixClient from '@/components/ChoixClient.vue';
import Champ from '@/components/Champ.vue';
import { ErreurApi } from '@/service/erreurs';
import { duree, fourchette, taux } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { computed, reactive, ref, watch } from 'vue';

/**
 * Une demande de prêt saisie par le Secrétariat au nom d'un client (POST /api/demandes-pret, droit SAISIR_DEMANDES,
 * choix « A » de l'utilisateur du 2026-12-08) : le client (prérempli quand la page montre ses demandes), le produit
 * (ses limites en aide), le montant, la durée et l'objet, facultatif. Hors des limites du produit, une remarque prévient
 * sans bloquer : les Engagements étudient la demande et décident. La date de la demande est celle du serveur.
 *
 * Mode client (« Mes demandes de prêt », conception du 2026-12-10) : ni champ ni contrôle du client, le corps part sans
 * client et le serveur prend le client connecté ; les textes s'adressent à lui.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({
    /** Le client de la page ({ idClient, nomComplet }), ou null. */
    client: { type: Object, default: null },
    /** Le client dépose lui-même sa demande. */
    pourClient: { type: Boolean, default: false },
    /** Le produit choisi à l'ouverture (« Demander ce prêt »), ou null. */
    idProduit: { type: Number, default: null }
});
const emit = defineEmits(['deposee']);

const DUREE_MAX_MOIS = 360;
const saisie = reactive({ client: null, idProduit: null, montant: null, duree: null, objet: '' });
const produits = ref([]);
const erreurProduits = ref('');
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { client: 'client', idProduit: 'produitPret', montant: 'montantSouhaite', duree: 'dureeSouhaiteeMois', objet: 'motif' });

// Le client n'est retenu qu'une fois choisi dans la liste (un objet avec son numéro), pas pendant la frappe
const clientRetenu = computed(() => (saisie.client && typeof saisie.client === 'object' && saisie.client.idClient ? saisie.client : null));
const produit = computed(() => produits.value.find((p) => p.idProduit === saisie.idProduit) ?? null);
const aideProduit = computed(() => (produit.value ? `${fourchette(produit.value.montantMin, produit.value.montantMax)}, ${duree(produit.value.dureeMinMois, produit.value.dureeMaxMois)}, taux de ${taux(produit.value.tauxInteret)}.` : ''));

// Hors des limites du produit : une remarque seulement, la demande part quand même
const dehors = (valeur, min, max) => valeur > 0 && ((min != null && valeur < min) || (max != null && valeur > max));
const horsLimites = computed(() => !!produit.value && (dehors(saisie.montant, produit.value.montantMin, produit.value.montantMax) || dehors(saisie.duree, produit.value.dureeMinMois, produit.value.dureeMaxMois)));

// Le client n'a pas de champ « client » : l'erreur que le serveur range sous ce nom (son adresse e-mail) passe en haut
const messageGeneral = computed(() => message.value || (props.pourClient ? (erreurs.client ?? '') : ''));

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
        Object.assign(saisie, { client: props.client?.idClient ? { ...props.client } : null, idProduit: props.idProduit ?? null, montant: null, duree: null, objet: '' });
        vider();
        if (produits.value.length === 0) {
            chargerProduits();
        }
    }
});

function verifier() {
    vider();
    if (!props.pourClient && !clientRetenu.value) {
        erreurs.client = 'Choisissez le client.';
    }
    if (!saisie.idProduit) {
        erreurs.produitPret = 'Choisissez le produit de prêt.';
    }
    if (!(saisie.montant > 0)) {
        erreurs.montantSouhaite = 'Le montant doit être plus grand que zéro.';
    }
    if (!(Number.isInteger(saisie.duree) && saisie.duree >= 1 && saisie.duree <= DUREE_MAX_MOIS)) {
        erreurs.dureeSouhaiteeMois = 'Entre 1 et 360 mois, en nombre entier.';
    }
    return Object.keys(erreurs).length === 0;
}

async function deposer() {
    if (!verifier()) {
        return;
    }
    const objet = (saisie.objet ?? '').trim();
    const corps = {
        // Le client déposant n'est jamais envoyé : le serveur prend le client connecté
        ...(props.pourClient ? {} : { client: { idClient: clientRetenu.value.idClient } }),
        produitPret: { idProduit: saisie.idProduit },
        montantSouhaite: saisie.montant,
        dureeSouhaiteeMois: saisie.duree,
        // Objet vide : absent du corps
        ...(objet ? { motif: objet } : {})
    };
    let demande = null;
    const reussi = await envoyer(async () => {
        demande = (await http.post('/demandes-pret', corps)).data;
    });
    if (reussi) {
        visible.value = false;
        emit('deposee', demande);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Nouvelle demande de prêt" class="w-full max-w-xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-nouvelle-demande" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="deposer">
            <p v-if="pourClient" class="m-0 text-muted-color">Votre demande est étudiée par la banque ; la date est celle du jour.</p>
            <p v-else class="m-0 text-muted-color">Au nom d’un client, à sa demande. Les Engagements l’étudient et décident ; la date est celle du jour.</p>
            <Message v-if="messageGeneral" severity="error" icon="pi pi-exclamation-circle">{{ messageGeneral }}</Message>
            <Message v-if="erreurProduits" severity="error" icon="pi pi-exclamation-circle">
                Produits de prêt : {{ erreurProduits }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="chargerProduits" />
            </Message>
            <Champ v-if="!pourClient" id="client-nouvelle-demande" libelle="Client" :erreur="erreurs.client" obligatoire>
                <ChoixClient v-model="saisie.client" input-id="client-nouvelle-demande" :invalid="!!erreurs.client" />
            </Champ>
            <Champ id="produit-nouvelle-demande" libelle="Produit de prêt" :erreur="erreurs.produitPret" :aide="aideProduit" obligatoire>
                <Select
                    v-model="saisie.idProduit"
                    label-id="produit-nouvelle-demande"
                    aria-labelledby="produit-nouvelle-demande-libelle"
                    :options="produits"
                    option-label="nomProduit"
                    option-value="idProduit"
                    placeholder="Choisir un produit"
                    :invalid="!!erreurs.produitPret"
                    fluid
                />
            </Champ>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Champ id="montant-nouvelle-demande" libelle="Montant souhaité" :erreur="erreurs.montantSouhaite" obligatoire>
                    <InputNumber v-model="saisie.montant" input-id="montant-nouvelle-demande" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.montantSouhaite" fluid />
                </Champ>
                <Champ id="duree-nouvelle-demande" libelle="Durée souhaitée" :erreur="erreurs.dureeSouhaiteeMois" obligatoire>
                    <InputNumber v-model="saisie.duree" input-id="duree-nouvelle-demande" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" mois" :invalid="!!erreurs.dureeSouhaiteeMois" fluid />
                </Champ>
            </div>
            <Message v-if="horsLimites" severity="warn" icon="pi pi-info-circle">{{
                pourClient ? 'En dehors des limites de ce produit : la banque pourra refuser la demande.' : 'En dehors des limites de ce produit : les Engagements en tiendront compte.'
            }}</Message>
            <Champ
                id="objet-nouvelle-demande"
                libelle="Objet du prêt"
                :erreur="erreurs.motif"
                :aide="pourClient ? 'Facultatif : ce que vous voulez financer (255 caractères au plus).' : 'Facultatif : ce que le client veut financer (255 caractères au plus).'"
            >
                <InputText id="objet-nouvelle-demande" v-model="saisie.objet" maxlength="255" :invalid="!!erreurs.motif" fluid />
            </Champ>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-nouvelle-demande" label="Enregistrer la demande" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
