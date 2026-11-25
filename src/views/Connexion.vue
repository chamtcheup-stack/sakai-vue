<script setup>
import Champ from '@/components/Champ.vue';
import LogoSce from '@/components/LogoSce.vue';
import { useFormulaire } from '@/service/formulaire';
import { connecter, dernierEspace, ESPACE_CLIENT, ESPACE_PERSONNEL, raisonDeFin } from '@/service/session';
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const { occupe, erreurs, message, statut, envoyer, vider, suivre } = useFormulaire();

const espaces = [
    { libelle: 'Client', valeur: ESPACE_CLIENT },
    { libelle: 'Personnel', valeur: ESPACE_PERSONNEL }
];
const espace = ref(dernierEspace.value);
const saisie = reactive({ email: '', motDePasse: '' });
suivre(saisie, { email: 'email', motDePasse: 'motDePasse' });

// Après la connexion, retour à la page demandée : seulement une adresse de ce site
function destination() {
    const retour = route.query.retour;
    return typeof retour === 'string' && /^\/(?![/\\])/.test(retour) ? retour : '/';
}

async function valider() {
    vider();
    if (!saisie.email.trim()) {
        erreurs.email = 'Saisissez votre adresse e-mail.';
    }
    if (!saisie.motDePasse) {
        erreurs.motDePasse = 'Saisissez votre mot de passe.';
    }
    if (Object.keys(erreurs).length > 0) {
        return;
    }
    const reussi = await envoyer(async () => {
        await connecter(espace.value, saisie.email.trim(), saisie.motDePasse);
        await router.replace(destination());
    });
    if (!reussi) {
        saisie.motDePasse = '';
        if (statut.value === 401) {
            message.value = 'Adresse e-mail ou mot de passe incorrect.';
        }
    }
}
</script>

<template>
    <main class="connexion">
        <section class="connexion-bandeau" aria-hidden="true">
            <LogoSce inverse class="connexion-logo" />
            <p class="connexion-devise">Vos comptes, vos crédits et vos démarches, en un seul endroit.</p>
        </section>

        <section class="connexion-formulaire">
            <form class="w-full max-w-md flex flex-col gap-6" novalidate @submit.prevent="valider">
                <LogoSce class="connexion-logo-mobile" />
                <div class="flex flex-col gap-1">
                    <h1>Connexion</h1>
                    <p class="text-muted-color">Choisissez votre espace, puis identifiez-vous.</p>
                </div>

                <Message v-if="raisonDeFin && !message" severity="info" icon="pi pi-info-circle">{{ raisonDeFin }}</Message>
                <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>

                <SelectButton v-model="espace" :options="espaces" option-label="libelle" option-value="valeur" :allow-empty="false" aria-label="Espace" class="connexion-espaces" />

                <Champ id="email" libelle="Adresse e-mail" :erreur="erreurs.email">
                    <InputText id="email" v-model="saisie.email" type="email" autocomplete="username" :invalid="!!erreurs.email" fluid autofocus />
                </Champ>

                <Champ id="mot-de-passe" libelle="Mot de passe" :erreur="erreurs.motDePasse">
                    <Password input-id="mot-de-passe" v-model="saisie.motDePasse" :feedback="false" toggle-mask :invalid="!!erreurs.motDePasse" :input-props="{ autocomplete: 'current-password' }" fluid />
                </Champ>

                <Button type="submit" label="Se connecter" icon="pi pi-sign-in" :loading="occupe" fluid />

                <p class="text-muted-color text-sm">
                    Après 5 essais incorrects, la connexion est bloquée 15 minutes. Mot de passe oublié : adressez-vous
                    {{ espace === ESPACE_CLIENT ? 'à votre agence.' : 'à l’administrateur.' }}
                </p>
            </form>
        </section>
    </main>
</template>

<style scoped>
.connexion {
    min-height: 100vh;
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    background: #ffffff;
}

.connexion-bandeau {
    background: linear-gradient(160deg, #c8102e, #920b22);
    color: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2rem;
    padding: clamp(2rem, 6vw, 5rem);
}

.connexion-logo {
    height: 5rem;
    align-self: flex-start;
}

.connexion-devise {
    font-size: clamp(1.25rem, 2vw, 1.75rem);
    line-height: 1.4;
    max-width: 24ch;
}

.connexion-formulaire {
    display: grid;
    place-items: center;
    padding: 2rem 1.5rem;
}

.connexion-formulaire h1 {
    font-size: 2rem;
}

.connexion-logo-mobile {
    display: none;
}

.connexion-espaces {
    display: flex;
}

.connexion-espaces :deep(.p-togglebutton) {
    flex: 1;
}

@media (max-width: 767px) {
    .connexion {
        grid-template-columns: 1fr;
        border-top: 0.5rem solid #c8102e;
    }

    .connexion-bandeau {
        display: none;
    }

    .connexion-formulaire {
        place-items: start center;
    }

    .connexion-logo-mobile {
        display: block;
        height: 3rem;
        align-self: flex-start;
    }
}
</style>
