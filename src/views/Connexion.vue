<script setup>
import Champ from '@/components/Champ.vue';
import LogoSce from '@/components/LogoSce.vue';
import { pagePourChemin } from '@/navigation';
import { useFormulaire } from '@/service/formulaire';
import { connecter, dernierEspace, ESPACE_CLIENT, ESPACE_PERSONNEL, raisonDeFin } from '@/service/session';
import { computed, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const { occupe, erreurs, message, statut, envoyer, vider, suivre } = useFormulaire();

const saisie = reactive({ email: '', motDePasse: '' });
suivre(saisie, { email: 'email', motDePasse: 'motDePasse' });

// Deux espaces : les clients de la banque et son personnel (conception du 2026-12-10)
const ESPACES = [
    { valeur: ESPACE_CLIENT, libelle: 'Client' },
    { valeur: ESPACE_PERSONNEL, libelle: 'Personnel de la banque' }
];

const TEXTES = {
    [ESPACE_CLIENT]: {
        bandeau: 'Vos comptes, vos virements et vos prêts, au même endroit.',
        sousTitre: 'Espace client : identifiez-vous avec l’adresse e-mail donnée à votre agence.',
        oubli: 'adressez-vous à votre agence.'
    },
    [ESPACE_PERSONNEL]: {
        bandeau: 'Supervision et chiffres de la banque, pour le personnel de la SCE.',
        sousTitre: 'Espace du personnel : identifiez-vous avec votre adresse e-mail professionnelle.',
        oubli: 'adressez-vous à l’administrateur.'
    }
};

// Après la connexion, retour à la page demandée : seulement une adresse de ce site
function destination() {
    const retour = route.query.retour;
    return typeof retour === 'string' && /^\/(?![/\\])/.test(retour) ? retour : '/';
}

// L'espace proposé : celui de la page demandée (après un F5, par exemple), sinon le dernier utilisé dans cet onglet
function espaceDeDepart() {
    const page = pagePourChemin(destination());
    if (page) {
        return page.client ? ESPACE_CLIENT : ESPACE_PERSONNEL;
    }
    return dernierEspace.value;
}

const espace = ref(espaceDeDepart());
const textes = computed(() => TEXTES[espace.value]);

// Changer d'espace efface les messages et garde ce qui est saisi
watch(espace, () => vider());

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
            message.value = 'Adresse e-mail ou mot de passe incorrect. Vérifiez aussi l’espace choisi : client ou personnel de la banque.';
        }
    }
}
</script>

<template>
    <main class="connexion">
        <section class="connexion-bandeau" aria-hidden="true">
            <LogoSce variante="complet-blanc" class="connexion-logo" />
            <p class="connexion-devise">{{ textes.bandeau }}</p>
        </section>

        <section class="connexion-formulaire">
            <form class="w-full max-w-md flex flex-col gap-6" novalidate @submit.prevent="valider">
                <LogoSce variante="complet" class="connexion-logo-mobile" />
                <div class="flex flex-col gap-3">
                    <h1>Connexion</h1>
                    <SelectButton v-model="espace" :options="ESPACES" option-label="libelle" option-value="valeur" :allow-empty="false" aria-label="Espace" fluid />
                    <p class="text-muted-color">{{ textes.sousTitre }}</p>
                </div>

                <Message v-if="raisonDeFin && !message" severity="info" icon="pi pi-info-circle">{{ raisonDeFin }}</Message>
                <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>

                <Champ id="email" libelle="Adresse e-mail" :erreur="erreurs.email">
                    <InputText id="email" v-model="saisie.email" type="email" autocomplete="username" :invalid="!!erreurs.email" fluid autofocus />
                </Champ>

                <Champ id="mot-de-passe" libelle="Mot de passe" :erreur="erreurs.motDePasse">
                    <Password input-id="mot-de-passe" v-model="saisie.motDePasse" :feedback="false" toggle-mask :invalid="!!erreurs.motDePasse" :input-props="{ autocomplete: 'current-password' }" fluid />
                </Champ>

                <Button type="submit" label="Se connecter" icon="pi pi-sign-in" :loading="occupe" fluid />

                <p class="text-muted-color text-sm">Après 5 essais incorrects, la connexion est bloquée 15 minutes. Mot de passe oublié : {{ textes.oubli }}</p>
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

.connexion-bandeau .connexion-logo {
    width: min(100%, 22rem);
    height: auto;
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

.connexion-formulaire .connexion-logo-mobile {
    display: none;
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

    .connexion-formulaire .connexion-logo-mobile {
        display: block;
        width: min(100%, 13rem);
        height: auto;
        align-self: flex-start;
    }
}
</style>
