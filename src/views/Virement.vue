<script setup>
import Champ from '@/components/Champ.vue';
import { controlerVirement, entierPositif, estActif, normaliserNumero } from '@/service/espaceClient';
import { dateHeure, montant, unite } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

/**
 * Le virement du client, en trois temps : la saisie, la confirmation par son mot de passe, le résultat
 * (POST /api/comptes/virements, VirementClientService). Le virement ne part que du bouton « Confirmer le virement » :
 * jamais tout seul, ni après une erreur, ni après une réponse perdue.
 */
const route = useRoute();
const comptes = reactive({ lignes: [], chargement: true, erreur: '' });
const etape = ref('saisie');
const saisie = reactive({ idCompte: null, numero: '', montant: null, motDePasse: '' });
const resultat = ref(null);

const { occupe, erreurs, message, statut, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { idCompte: 'idCompteSource', numero: 'numeroCompteDestination', montant: 'montant' });
// Le mot de passe est vidé après chaque envoi : son erreur ne s'efface que lorsque le client le tape de nouveau
watch(
    () => saisie.motDePasse,
    (valeur) => {
        if (valeur) {
            delete erreurs.motDePasse;
        }
    }
);

// Les erreurs du serveur qui renvoient à la saisie, et les réponses perdues (on ne sait pas si le virement est passé)
const CHAMPS_SAISIE = ['idCompteSource', 'numeroCompteDestination', 'montant'];
const REPONSES_PERDUES = [0, 502, 504];

const actifs = computed(() => comptes.lignes.filter(estActif));
const compte = computed(() => actifs.value.find((ligne) => ligne.idCompte === saisie.idCompte) ?? null);
const options = computed(() => actifs.value.map((ligne) => ({ valeur: ligne.idCompte, libelle: `${ligne.typeCompte} ${ligne.numeroCompte} · solde ${montant(ligne.solde, ligne.devise)}` })));
const autresComptes = computed(() => actifs.value.filter((ligne) => ligne.idCompte !== saisie.idCompte));

async function lireComptes() {
    comptes.chargement = true;
    try {
        comptes.lignes = (await http.get('/comptes', { params: { taille: 50, tri: 'idCompte,asc' } })).data ?? [];
        comptes.erreur = '';
    } catch (erreur) {
        // Les comptes déjà lus restent affichés
        comptes.erreur = erreur.message;
    } finally {
        comptes.chargement = false;
    }
}

// Le compte proposé : celui de l'adresse s'il peut faire un virement, sinon le seul compte actif
function compteParDefaut() {
    const id = entierPositif(route.query.compte);
    if (actifs.value.some((ligne) => ligne.idCompte === id)) {
        return id;
    }
    return actifs.value.length === 1 ? actifs.value[0].idCompte : null;
}

async function relireComptes() {
    await lireComptes();
    // Un compte qui ne peut plus faire de virement n'est plus proposé : le client en choisit un autre lui-même
    if (!comptes.erreur && saisie.idCompte !== null && !compte.value) {
        saisie.idCompte = null;
    }
}

async function focaliser(id) {
    await nextTick();
    document.getElementById(id)?.focus();
}

function continuer() {
    vider();
    const trouvees = controlerVirement({ compte: compte.value, numero: saisie.numero, montant: saisie.montant });
    if (Object.keys(trouvees).length > 0) {
        Object.assign(erreurs, trouvees);
        return;
    }
    saisie.motDePasse = '';
    etape.value = 'confirmation';
    focaliser('mot-de-passe-virement');
}

function modifier() {
    vider();
    saisie.motDePasse = '';
    etape.value = 'saisie';
}

async function confirmer() {
    // Un second clic pendant l'envoi n'envoie rien
    if (occupe.value) {
        return;
    }
    vider();
    if (!saisie.motDePasse) {
        erreurs.motDePasse = 'Le mot de passe est obligatoire pour confirmer.';
        return;
    }
    const source = compte.value;
    const corps = { idCompteSource: saisie.idCompte, numeroCompteDestination: normaliserNumero(saisie.numero), montant: saisie.montant, motDePasse: saisie.motDePasse };
    let reponse = null;
    const reussi = await envoyer(async () => {
        // Le mot de passe saisi ne reste pas dans la page, que l'envoi réussisse ou non
        saisie.motDePasse = '';
        reponse = (await http.post('/comptes/virements', corps)).data;
    });
    if (reussi) {
        resultat.value = { ...reponse, devise: source?.devise ?? 'XAF' };
        etape.value = 'resultat';
        focaliser('titre-resultat-virement');
        // Les soldes changent ; un échec de cette lecture n'efface pas le résultat
        relireComptes();
        return;
    }
    // Session fermée (la connexion prend le relais), trop d'essais ou mot de passe faux : la confirmation reste
    if (statut.value === 401 || statut.value === 429 || erreurs.motDePasse) {
        return;
    }
    etape.value = 'saisie';
    if (CHAMPS_SAISIE.some((champ) => erreurs[champ])) {
        return;
    }
    if (REPONSES_PERDUES.includes(statut.value)) {
        message.value = 'Vérifiez vos dernières opérations avant de recommencer : le virement a pu être enregistré.';
    } else if (statut.value === 404) {
        message.value = 'Ce compte est introuvable.';
    }
    relireComptes();
}

function recommencer() {
    vider();
    resultat.value = null;
    Object.assign(saisie, { idCompte: compteParDefaut(), numero: '', montant: null, motDePasse: '' });
    etape.value = 'saisie';
}

onMounted(async () => {
    await lireComptes();
    saisie.idCompte = compteParDefaut();
});
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Virement</h1>
                <p>Un virement depuis l’un de vos comptes, confirmé par votre mot de passe.</p>
            </div>
        </div>

        <p v-if="etape === 'saisie' && comptes.chargement && comptes.lignes.length === 0" class="text-muted-color">Chargement de vos comptes…</p>
        <Message v-else-if="etape === 'saisie' && comptes.erreur && comptes.lignes.length === 0" severity="error" icon="pi pi-exclamation-circle">{{ comptes.erreur }}</Message>
        <div v-else-if="etape === 'saisie' && actifs.length === 0" class="flex flex-col gap-3">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Message severity="info" icon="pi pi-info-circle">Aucun de vos comptes ne peut faire de virement pour le moment.</Message>
        </div>

        <!-- 1. Saisie -->
        <form v-else-if="etape === 'saisie'" id="saisie-virement" class="card flex flex-col gap-5 max-w-2xl" novalidate @submit.prevent="continuer">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Message v-if="comptes.erreur" severity="warn" icon="pi pi-exclamation-triangle">Vos comptes n’ont pas pu être relus : {{ comptes.erreur }}</Message>

            <Champ id="compte-virement" libelle="Compte à débiter" :erreur="erreurs.idCompteSource" obligatoire>
                <Select
                    v-model="saisie.idCompte"
                    label-id="compte-virement"
                    aria-labelledby="compte-virement-libelle"
                    :options="options"
                    option-label="libelle"
                    option-value="valeur"
                    placeholder="Choisissez un compte"
                    :invalid="!!erreurs.idCompteSource"
                    fluid
                />
            </Champ>

            <Champ id="numero-virement" libelle="Numéro du compte destinataire" :erreur="erreurs.numeroCompteDestination" obligatoire>
                <InputText id="numero-virement" v-model="saisie.numero" autocomplete="off" spellcheck="false" :invalid="!!erreurs.numeroCompteDestination" fluid />
            </Champ>
            <div v-if="autresComptes.length > 0" class="flex flex-col gap-2">
                <span id="vers-mes-comptes" class="font-medium">Vers un de mes comptes</span>
                <div class="flex flex-wrap gap-2" role="group" aria-labelledby="vers-mes-comptes">
                    <Button v-for="autre in autresComptes" :key="autre.idCompte" type="button" :label="`${autre.typeCompte} ${autre.numeroCompte}`" size="small" outlined @click="saisie.numero = autre.numeroCompte" />
                </div>
            </div>

            <Champ id="montant-virement" libelle="Montant" :erreur="erreurs.montant" obligatoire>
                <InputNumber v-model="saisie.montant" input-id="montant-virement" :min="0" :max-fraction-digits="0" locale="fr-FR" :suffix="` ${unite(compte?.devise)}`" :invalid="!!erreurs.montant" fluid />
            </Champ>

            <Button type="submit" label="Continuer" icon="pi pi-arrow-right" icon-pos="right" class="self-start" />
        </form>

        <!-- 2. Confirmation -->
        <form v-else-if="etape === 'confirmation'" id="confirmation-virement" class="card flex flex-col gap-5 max-w-2xl" novalidate @submit.prevent="confirmer">
            <h2 class="titre-section">Confirmez le virement</h2>
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <dl class="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-x-6 gap-y-1 sm:gap-y-2">
                <dt class="text-muted-color">Du compte</dt>
                <dd class="font-medium">{{ compte?.typeCompte }} {{ compte?.numeroCompte }}</dd>
                <dt class="text-muted-color">Vers le compte</dt>
                <dd class="font-medium">{{ normaliserNumero(saisie.numero) }}</dd>
                <dt class="text-muted-color">Montant</dt>
                <dd class="text-xl font-semibold">{{ montant(saisie.montant, compte?.devise) }}</dd>
            </dl>

            <Champ id="mot-de-passe-virement" libelle="Votre mot de passe" :erreur="erreurs.motDePasse" obligatoire>
                <Password v-model="saisie.motDePasse" input-id="mot-de-passe-virement" :feedback="false" toggle-mask :invalid="!!erreurs.motDePasse" :input-props="{ autocomplete: 'current-password' }" fluid />
            </Champ>
            <p class="text-muted-color text-sm">Pour votre sécurité, votre mot de passe vous est redemandé. Après 5 essais incorrects, les virements sont bloqués 15 minutes.</p>
            <p class="font-medium">Un virement confirmé ne peut pas être annulé depuis votre espace.</p>

            <div class="flex flex-wrap gap-3">
                <Button type="button" label="Modifier" icon="pi pi-pencil" outlined :disabled="occupe" @click="modifier" />
                <Button type="submit" label="Confirmer le virement" icon="pi pi-check" :loading="occupe" />
            </div>
        </form>

        <!-- 3. Résultat -->
        <section v-else id="resultat-virement" class="card flex flex-col gap-4 max-w-2xl" aria-labelledby="titre-resultat-virement">
            <h2 id="titre-resultat-virement" class="titre-section" tabindex="-1"><i class="pi pi-check-circle" aria-hidden="true" /> Virement effectué</h2>
            <p class="text-muted-color">Opération n° {{ resultat.idTransaction }} du {{ dateHeure(resultat.date) }}</p>
            <p class="text-xl font-semibold">{{ montant(resultat.montant, resultat.devise) }} du compte {{ resultat.numeroCompteSource }} vers le compte {{ resultat.numeroCompteDestination }}</p>
            <p>
                Nouveau solde de votre compte : <strong>{{ montant(resultat.soldeCompteSource, resultat.devise) }}</strong>
            </p>
            <div class="flex flex-wrap items-center gap-4">
                <router-link :to="{ path: '/mes-comptes', query: { compte: resultat.idCompteSource } }" class="font-medium">Voir le relevé de ce compte</router-link>
                <Button type="button" label="Faire un autre virement" icon="pi pi-refresh" outlined @click="recommencer" />
            </div>
        </section>
    </div>
</template>
