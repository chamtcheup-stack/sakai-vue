<script setup>
import Champ from '@/components/Champ.vue';
import { ErreurApi } from '@/service/erreurs';
import { dateHeure, montant, unite } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { computed, nextTick, reactive, ref, watch } from 'vue';

/**
 * Un dépôt ou un retrait au guichet (POST /api/transactions), en trois temps : la saisie, la vérification avec le
 * client, puis le reçu avec le nouveau solde (relu sur le compte : l'opération ne le donne pas). Un refus du serveur
 * (fonds insuffisants, compte bloqué entre-temps) ramène à la saisie, sous le champ en cause. Le caissier ne voit rien
 * de l'analyse de fraude : qui saisit les opérations ne classe pas leurs alertes.
 */
const props = defineProps({ compte: { type: Object, required: true } });
const emit = defineEmits(['enregistree']);

const TYPES = ['Dépôt', 'Retrait'];
const etape = ref('saisie'); // saisie, verification, recu
const saisie = reactive({ typeTransaction: 'Dépôt', montant: null, libelle: '' });
const recu = ref(null);
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { typeTransaction: 'typeTransaction', montant: 'montant', libelle: 'libelle' });

const depot = computed(() => saisie.typeTransaction === 'Dépôt');
const devise = computed(() => props.compte.devise);
const libelle = computed(() => saisie.libelle.trim());

function recommencer() {
    Object.assign(saisie, { typeTransaction: 'Dépôt', montant: null, libelle: '' });
    recu.value = null;
    vider();
    etape.value = 'saisie';
}

// Un autre compte choisi : on repart d'une saisie vide
watch(() => props.compte.idCompte, recommencer);

function verifier() {
    vider();
    if (!(saisie.montant > 0)) {
        erreurs.montant = 'Saisissez un montant supérieur à 0.';
        return;
    }
    etape.value = 'verification';
}

async function confirmer() {
    const corps = { compte: { idCompte: props.compte.idCompte }, typeTransaction: saisie.typeTransaction, montant: saisie.montant, ...(libelle.value ? { libelle: libelle.value } : {}) };
    let operation = null;
    const reussi = await envoyer(async () => {
        operation = (await http.post('/transactions', corps)).data;
    });
    if (!reussi) {
        etape.value = 'saisie';
        return;
    }
    let compte = null;
    try {
        compte = (await http.get(`/comptes/${props.compte.idCompte}`)).data;
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
    }
    recu.value = { operation, compte };
    etape.value = 'recu';
    emit('enregistree', { operation, compte });
}

async function imprimer() {
    await nextTick();
    window.print();
}
</script>

<template>
    <form v-if="etape === 'saisie'" id="formulaire-operation" class="flex flex-col gap-5" novalidate @submit.prevent="verifier">
        <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
        <Champ id="type-operation" libelle="Opération" :erreur="erreurs.typeTransaction">
            <SelectButton v-model="saisie.typeTransaction" :options="TYPES" :allow-empty="false" aria-labelledby="type-operation-libelle" />
        </Champ>
        <Champ id="montant-operation" libelle="Montant" :erreur="erreurs.montant" obligatoire>
            <InputNumber v-model="saisie.montant" input-id="montant-operation" :min="0" :max-fraction-digits="0" locale="fr-FR" :suffix="` ${unite(devise)}`" :invalid="!!erreurs.montant" fluid />
        </Champ>
        <Champ id="libelle-operation" libelle="Libellé" :erreur="erreurs.libelle" aide="Facultatif : il figure sur le relevé du client.">
            <InputText id="libelle-operation" v-model="saisie.libelle" maxlength="255" autocomplete="off" :invalid="!!erreurs.libelle" fluid />
        </Champ>
        <div>
            <Button type="submit" label="Vérifier l’opération" icon="pi pi-arrow-right" icon-pos="right" />
        </div>
    </form>

    <div v-else-if="etape === 'verification'" class="flex flex-col gap-4" role="group" aria-labelledby="verification-operation">
        <p id="verification-operation" class="text-lg">
            {{ depot ? 'Dépôt' : 'Retrait' }} de <strong>{{ montant(saisie.montant, devise) }}</strong> sur le compte <strong>{{ compte.numeroCompte }}</strong> <template v-if="compte.nomClient"> ({{ compte.nomClient }})</template>.
        </p>
        <p v-if="libelle">Libellé : {{ libelle }}</p>
        <p class="text-muted-color">
            {{ depot ? 'Comptez l’argent reçu avant de confirmer.' : 'Remettez l’argent au client une fois le retrait enregistré.' }}
        </p>
        <div class="flex flex-wrap gap-2">
            <Button :label="depot ? 'Confirmer le dépôt' : 'Confirmer le retrait'" icon="pi pi-check" :loading="occupe" @click="confirmer" />
            <Button label="Corriger" icon="pi pi-pencil" text severity="secondary" :disabled="occupe" @click="etape = 'saisie'" />
        </div>
    </div>

    <div v-else-if="recu" id="recu-operation" class="flex flex-col gap-4 zone-impression" role="status">
        <p class="seulement-impression font-semibold">SCE · reçu d’opération</p>
        <p class="flex items-center gap-2 text-lg font-semibold">
            <i class="pi pi-check-circle recu-icone" aria-hidden="true" />
            {{ recu.operation.typeTransaction }} enregistré
        </p>
        <dl class="recu">
            <div>
                <dt>Opération</dt>
                <dd>n° {{ recu.operation.idTransaction }}, le {{ dateHeure(recu.operation.dateTransaction) }}</dd>
            </div>
            <div>
                <dt>Compte</dt>
                <dd>{{ [recu.operation.numeroCompte, compte.nomClient].filter(Boolean).join(' · ') }}</dd>
            </div>
            <div>
                <dt>Montant</dt>
                <dd>{{ montant(recu.operation.montant, devise) }}</dd>
            </div>
            <div v-if="recu.operation.libelle">
                <dt>Libellé</dt>
                <dd>{{ recu.operation.libelle }}</dd>
            </div>
            <div>
                <dt>Nouveau solde</dt>
                <dd class="font-semibold">{{ recu.compte ? montant(recu.compte.solde, devise) : 'à relire sur le compte' }}</dd>
            </div>
        </dl>
        <div class="flex flex-wrap gap-2 pas-a-imprimer">
            <Button label="Nouvelle opération" icon="pi pi-plus" @click="recommencer" />
            <Button label="Imprimer le reçu" icon="pi pi-print" outlined @click="imprimer" />
        </div>
    </div>
</template>

<style scoped>
.recu {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.9rem 1.5rem;
    margin: 0;
}

.recu dt {
    font-size: 0.875rem;
    color: var(--sce-encre-secondaire);
}

.recu dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
}

.recu-icone {
    color: var(--sce-etat-bon);
    font-size: 1.25rem;
}
</style>
