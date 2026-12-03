<script setup>
import Champ from '@/components/Champ.vue';
import ComptesDuClient from '@/components/credit/ComptesDuClient.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, dateHeure, montant } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { statutEcheance } from '@/service/libelles';
import { etatEcheance } from '@/service/recouvrement';
import { computed, nextTick, ref, watch } from 'vue';

/**
 * L'encaissement d'une échéance (POST /api/echeances/{id}/payer), en trois temps comme au guichet : la saisie (le
 * compte prélevé, le compte de déblocage par défaut ; le montant est celui de l'échéance et ne se change pas), la
 * vérification avec le client (solde du compte avant et après), puis le reçu imprimable avec le nouveau solde relu sur
 * le compte. Seule la plus ancienne échéance non payée s'encaisse (règle du serveur) : le parent ne propose qu'elle.
 * Un refus du serveur (fonds insuffisants, compte bloqué) ramène à la saisie avec son message.
 */
const props = defineProps({
    pret: { type: Object, required: true },
    echeance: { type: Object, required: true }
});
const emit = defineEmits(['encaissee', 'fermer']);

const etape = ref('saisie'); // saisie, verification, recu
const idCompte = ref(null);
const compte = ref(null);
const recu = ref(null);
const lecture = ref(false);
const imprimeLe = ref('');
const { occupe, erreurs, message, envoyer, vider } = useFormulaire();

const montantDu = computed(() => props.echeance.montantDu);
// Le refus du serveur : son message, ou celui qu'il range sous le montant (fonds insuffisants)
const refus = computed(() => message.value || erreurs.montant || '');
const soldeApres = computed(() => (compte.value ? Number(compte.value.solde ?? 0) - Number(montantDu.value ?? 0) : null));

watch(idCompte, () => delete erreurs.idCompte);

// Le compte relu juste avant la vérification : son solde est celui du moment
async function verifier() {
    vider();
    if (!idCompte.value) {
        erreurs.idCompte = 'Choisissez le compte à prélever.';
        return;
    }
    lecture.value = true;
    try {
        compte.value = (await http.get(`/comptes/${idCompte.value}`)).data;
        etape.value = 'verification';
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        message.value = e.message;
    } finally {
        lecture.value = false;
    }
}

async function confirmer() {
    let payee = null;
    const reussi = await envoyer(async () => {
        payee = (await http.post(`/echeances/${props.echeance.idEcheance}/payer`, { idCompte: idCompte.value })).data;
    });
    if (!reussi) {
        etape.value = 'saisie';
        return;
    }
    let apres = null;
    try {
        apres = (await http.get(`/comptes/${idCompte.value}`)).data;
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
    }
    recu.value = { echeance: payee ?? props.echeance, compte: apres ?? compte.value, soldeRelu: !!apres };
    etape.value = 'recu';
    emit('encaissee', payee);
}

async function imprimer() {
    imprimeLe.value = dateHeure(new Date());
    await nextTick();
    window.print();
}
</script>

<template>
    <form v-if="etape === 'saisie'" id="formulaire-encaissement" class="flex flex-col gap-5" novalidate @submit.prevent="verifier">
        <p class="flex flex-wrap items-center gap-2 m-0">
            <span
                >Échéance n° {{ echeance.numeroEcheance }} du {{ date(echeance.dateEcheance) }} : <strong class="whitespace-nowrap">{{ montant(montantDu) }}</strong></span
            >
            <Statut v-bind="statutEcheance(etatEcheance(echeance))" />
        </p>
        <Message v-if="refus" severity="error" icon="pi pi-exclamation-circle">{{ refus }}</Message>
        <Champ id="compte-encaissement" libelle="Compte prélevé" :erreur="erreurs.idCompte" aide="Un compte actif de l’emprunteur ; par défaut, le compte de déblocage du prêt." obligatoire>
            <ComptesDuClient v-model="idCompte" :id-client="pret.idClient" input-id="compte-encaissement" :par-defaut="pret.idCompteDeblocage" :invalid="!!erreurs.idCompte" />
        </Champ>
        <div class="flex flex-wrap gap-2">
            <Button type="submit" label="Vérifier l’encaissement" icon="pi pi-arrow-right" icon-pos="right" :loading="lecture" :disabled="!idCompte" />
            <Button label="Annuler" text severity="secondary" :disabled="lecture" @click="emit('fermer')" />
        </div>
    </form>

    <div v-else-if="etape === 'verification'" class="flex flex-col gap-4" role="group" aria-labelledby="verification-encaissement">
        <p id="verification-encaissement" class="text-lg m-0">
            Échéance n° {{ echeance.numeroEcheance }} du prêt {{ pret.numeroPret }} : <strong class="whitespace-nowrap">{{ montant(montantDu) }}</strong
            >, prélevés sur le compte <strong>{{ compte.numeroCompte }}</strong
            ><template v-if="compte.nomClient"> ({{ compte.nomClient }})</template>.
        </p>
        <dl class="recu">
            <div>
                <dt>Solde avant</dt>
                <dd>{{ montant(compte.solde, compte.devise) }}</dd>
            </div>
            <div>
                <dt>Solde après</dt>
                <dd>{{ montant(soldeApres, compte.devise) }}</dd>
            </div>
        </dl>
        <p class="text-muted-color m-0">Vérifiez avec le client avant de confirmer : le prélèvement est inscrit sur son relevé.</p>
        <div class="flex flex-wrap gap-2">
            <Button label="Confirmer l’encaissement" icon="pi pi-check" :loading="occupe" @click="confirmer" />
            <Button label="Corriger" icon="pi pi-pencil" text severity="secondary" :disabled="occupe" @click="etape = 'saisie'" />
        </div>
    </div>

    <div v-else-if="recu" id="recu-encaissement" class="flex flex-col gap-4 zone-impression" role="status">
        <p class="seulement-impression font-semibold">SCE · reçu d’encaissement imprimé le {{ imprimeLe }}</p>
        <p class="flex items-center gap-2 text-lg font-semibold m-0">
            <i class="pi pi-check-circle recu-icone" aria-hidden="true" />
            Échéance n° {{ recu.echeance.numeroEcheance }} payée
        </p>
        <dl class="recu">
            <div>
                <dt>Prêt</dt>
                <dd>{{ [pret.numeroPret, pret.nomClient].filter(Boolean).join(' · ') }}</dd>
            </div>
            <div>
                <dt>Échéance</dt>
                <dd>n° {{ recu.echeance.numeroEcheance }} du {{ date(recu.echeance.dateEcheance) }}</dd>
            </div>
            <div>
                <dt>Montant prélevé</dt>
                <dd>{{ montant(recu.echeance.montantPaye ?? montantDu) }}</dd>
            </div>
            <div>
                <dt>Compte prélevé</dt>
                <dd>{{ recu.compte?.numeroCompte || '—' }}</dd>
            </div>
            <div>
                <dt>Payée le</dt>
                <dd>{{ date(recu.echeance.datePaiement) }}</dd>
            </div>
            <div>
                <dt>Nouveau solde</dt>
                <dd class="font-semibold">{{ recu.soldeRelu ? montant(recu.compte.solde, recu.compte.devise) : 'à relire sur le compte' }}</dd>
            </div>
        </dl>
        <div class="flex flex-wrap gap-2 pas-a-imprimer">
            <Button label="Imprimer le reçu" icon="pi pi-print" outlined @click="imprimer" />
            <Button label="Fermer le reçu" icon="pi pi-times" text severity="secondary" @click="emit('fermer')" />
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
