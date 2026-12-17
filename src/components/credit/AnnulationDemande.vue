<script setup>
import Champ from '@/components/Champ.vue';
import { montant } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { computed, reactive, watch } from 'vue';

/**
 * L'annulation d'une demande en attente par le Secrétariat, quand le client la retire (POST
 * /api/demandes-pret/{id}/annuler, droit SAISIR_DEMANDES) : le motif est obligatoire quand la banque annule, 255
 * caractères au plus. Si la demande a été décidée entre-temps, le refus du serveur reste dans la fenêtre et la fiche se
 * relit (« perimee ») : la confirmation se désactive dès que la demande n'est plus en attente.
 *
 * Mode client (« Mes demandes de prêt ») : le client retire lui-même sa demande ; le motif est facultatif, et le serveur
 * écrit « Annulée par le client » quand il manque.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({
    /** La demande affichée par la fiche (idDemande, nomClient, montantSouhaite, dureeSouhaiteeMois, statut). */
    demande: { type: Object, required: true },
    /** Le client annule sa propre demande. */
    pourClient: { type: Boolean, default: false }
});
const emit = defineEmits(['annulee', 'perimee']);

const saisie = reactive({ motif: '' });
const { occupe, erreurs, message, statut, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { motif: 'motif' });

// Une ancienne demande sans statut enregistré est en attente (règle du serveur)
const enAttente = computed(() => !props.demande.statut || props.demande.statut === 'EN_ATTENTE');

watch(visible, (ouvert) => {
    if (ouvert) {
        saisie.motif = '';
        vider();
    }
});

async function annuler() {
    const motif = (saisie.motif ?? '').trim();
    if (!motif && !props.pourClient) {
        vider();
        erreurs.motif = 'Le motif est obligatoire : il explique l’annulation.';
        return;
    }
    let annulee = null;
    const reussi = await envoyer(async () => {
        // Sans motif (client seulement), le corps est vide
        annulee = (await http.post(`/demandes-pret/${props.demande.idDemande}/annuler`, motif ? { motif } : {})).data;
    });
    if (reussi) {
        visible.value = false;
        emit('annulee', annulee);
    } else if ([400, 409].includes(statut.value) && message.value) {
        // Un refus sur la demande elle-même (décidée ailleurs, par exemple) : la fiche se relit
        emit('perimee');
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Annuler la demande" class="w-full max-w-lg mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-annulation" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="annuler">
            <p v-if="pourClient" class="m-0">Demande n° {{ demande.idDemande }} : {{ montant(demande.montantSouhaite) }} sur {{ demande.dureeSouhaiteeMois }} mois.</p>
            <p v-else class="m-0">Demande n° {{ demande.idDemande }} de {{ demande.nomClient || 'ce client' }} : {{ montant(demande.montantSouhaite) }} sur {{ demande.dureeSouhaiteeMois }} mois.</p>
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Champ
                id="motif-annulation"
                libelle="Motif de l’annulation"
                :erreur="erreurs.motif"
                :aide="pourClient ? 'Facultatif : pourquoi vous retirez votre demande.' : 'Par exemple : à la demande du client, par téléphone.'"
                :obligatoire="!pourClient"
            >
                <Textarea id="motif-annulation" v-model="saisie.motif" rows="3" maxlength="255" auto-resize :invalid="!!erreurs.motif" fluid />
            </Champ>
            <p class="m-0 font-medium">L’annulation est définitive.</p>
        </form>
        <template #footer>
            <Button label="Fermer" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-annulation" label="Confirmer l’annulation" icon="pi pi-ban" severity="danger" :loading="occupe" :disabled="!enAttente" />
        </template>
    </Dialog>
</template>
