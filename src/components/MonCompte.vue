<script setup>
import Champ from '@/components/Champ.vue';
import { libelleRole } from '@/navigation';
import { date, montant } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { estClient, session } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, reactive, watch } from 'vue';

/**
 * Fenêtre « Mon compte », ouverte depuis le menu du compte : la fiche de l'utilisateur et le changement de mot de passe.
 * Un client voit sa fiche de client (ClientDTO) en lecture : c'est son agence qui la corrige.
 */
const visible = defineModel('visible', { type: Boolean, default: false });

const toast = useToast();
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
const saisie = reactive({ actuel: '', nouveau: '', confirmation: '' });
suivre(saisie, { actuel: 'motDePasseActuel', nouveau: 'nouveauMotDePasse', confirmation: 'confirmation' });

const infos = computed(() => {
    const profil = session.profil;
    if (!profil) {
        return [];
    }
    if (estClient.value) {
        const client = profil.client ?? {};
        return [
            ['Nom', profil.nomAffiche],
            ['Adresse e-mail', profil.email],
            ['Téléphone', client.telephone],
            ['Adresse', [client.adresse, client.ville].filter(Boolean).join(', ')],
            ['Agence', client.nomAgence],
            ['Conseiller', client.nomConseiller],
            ['Client depuis le', date(client.dateInscription)],
            ['Revenus mensuels déclarés', montant(client.revenuMensuel)],
            ['Charges mensuelles déclarées', montant(client.chargesMensuelles)]
        ];
    }
    const personnel = profil.personnel ?? {};
    return [
        ['Nom', profil.nomAffiche],
        ['Nom d’utilisateur', personnel.nomUtilisateur],
        ['Adresse e-mail', profil.email],
        ['Rôle', libelleRole(profil.role)],
        ['Poste', personnel.poste],
        ['Agence', personnel.nomAgence],
        ['Compte créé le', date(personnel.dateCreation)]
    ];
});

// Chaque ouverture repart d'un formulaire vide : un mot de passe ne reste jamais affiché
watch(visible, (ouvert) => {
    if (ouvert) {
        vider();
        Object.assign(saisie, { actuel: '', nouveau: '', confirmation: '' });
    }
});

async function changer() {
    vider();
    if (saisie.nouveau !== saisie.confirmation) {
        erreurs.confirmation = 'Les deux mots de passe sont différents.';
        return;
    }
    const reussi = await envoyer(() => http.post('/moi/mot-de-passe', { motDePasseActuel: saisie.actuel, nouveauMotDePasse: saisie.nouveau }));
    if (reussi) {
        Object.assign(saisie, { actuel: '', nouveau: '', confirmation: '' });
        visible.value = false;
        toast.add({ severity: 'success', summary: 'Mot de passe changé', detail: 'Utilisez-le à votre prochaine connexion.', life: 5000 });
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Mon compte" class="w-full max-w-2xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <div class="flex flex-col gap-6">
            <dl class="infos">
                <template v-for="[libelle, valeur] in infos" :key="libelle">
                    <dt>{{ libelle }}</dt>
                    <dd>{{ valeur || '—' }}</dd>
                </template>
            </dl>
            <p v-if="estClient" class="text-muted-color">La banque s’en sert pour étudier vos demandes de prêt. Pour corriger ces informations, adressez-vous à votre agence.</p>

            <form id="formulaire-mot-de-passe" class="flex flex-col gap-5 border-t border-surface pt-5" novalidate @submit.prevent="changer">
                <h2 class="titre-section">Changer mon mot de passe</h2>
                <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
                <Champ id="actuel" libelle="Mot de passe actuel" :erreur="erreurs.motDePasseActuel" obligatoire>
                    <Password input-id="actuel" v-model="saisie.actuel" :feedback="false" toggle-mask :invalid="!!erreurs.motDePasseActuel" :input-props="{ autocomplete: 'current-password' }" fluid />
                </Champ>
                <Champ id="nouveau" libelle="Nouveau mot de passe" :erreur="erreurs.nouveauMotDePasse" aide="Au moins 8 caractères, dont une lettre et un chiffre." obligatoire>
                    <Password input-id="nouveau" v-model="saisie.nouveau" :feedback="false" toggle-mask :invalid="!!erreurs.nouveauMotDePasse" :input-props="{ autocomplete: 'new-password' }" fluid />
                </Champ>
                <Champ id="confirmation" libelle="Confirmer le nouveau mot de passe" :erreur="erreurs.confirmation" obligatoire>
                    <Password input-id="confirmation" v-model="saisie.confirmation" :feedback="false" toggle-mask :invalid="!!erreurs.confirmation" :input-props="{ autocomplete: 'new-password' }" fluid />
                </Champ>
            </form>
        </div>
        <template #footer>
            <Button label="Fermer" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-mot-de-passe" label="Changer le mot de passe" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>

<style scoped>
.infos {
    display: grid;
    grid-template-columns: minmax(8rem, auto) 1fr;
    gap: 0.75rem 1.5rem;
    margin: 0;
}

.infos dt {
    color: var(--text-color-secondary);
}

.infos dd {
    margin: 0;
    font-weight: 500;
    overflow-wrap: anywhere;
}

@media (max-width: 575px) {
    .infos {
        grid-template-columns: 1fr;
        gap: 0.15rem;
    }

    .infos dd {
        margin-bottom: 0.75rem;
    }
}
</style>
