<script setup>
import Champ from '@/components/Champ.vue';
import { libelleRole } from '@/navigation';
import { date } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { estClient, session } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, reactive } from 'vue';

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
            ['Client depuis le', date(client.dateInscription)]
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

async function changer() {
    vider();
    if (saisie.nouveau !== saisie.confirmation) {
        erreurs.confirmation = 'Les deux mots de passe sont différents.';
        return;
    }
    const reussi = await envoyer(() => http.post('/moi/mot-de-passe', { motDePasseActuel: saisie.actuel, nouveauMotDePasse: saisie.nouveau }));
    if (reussi) {
        Object.assign(saisie, { actuel: '', nouveau: '', confirmation: '' });
        toast.add({ severity: 'success', summary: 'Mot de passe changé', detail: 'Utilisez-le à votre prochaine connexion.', life: 5000 });
    }
}
</script>

<template>
    <div class="grid gap-6 xl:grid-cols-2 items-start">
        <section class="card flex flex-col gap-6">
            <h1>Mon profil</h1>
            <dl class="infos">
                <template v-for="[libelle, valeur] in infos" :key="libelle">
                    <dt>{{ libelle }}</dt>
                    <dd>{{ valeur || '—' }}</dd>
                </template>
            </dl>
        </section>

        <section class="card flex flex-col gap-6">
            <h2>Changer mon mot de passe</h2>
            <form class="flex flex-col gap-5" novalidate @submit.prevent="changer">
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
                <div>
                    <Button type="submit" label="Changer le mot de passe" icon="pi pi-check" :loading="occupe" />
                </div>
            </form>
        </section>
    </div>
</template>

<style scoped>
.infos {
    display: grid;
    grid-template-columns: minmax(8rem, auto) 1fr;
    gap: 0.9rem 1.5rem;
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
        margin-bottom: 0.9rem;
    }
}
</style>
