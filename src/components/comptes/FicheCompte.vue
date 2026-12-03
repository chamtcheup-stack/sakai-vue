<script setup>
import Champ from '@/components/Champ.vue';
import Releve from '@/components/comptes/Releve.vue';
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { date, montant } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { statutCompte, TYPES_COMPTE } from '@/service/libelles';
import { peut } from '@/service/session';
import { computed, reactive, ref, watch } from 'vue';

/**
 * La fiche d'un compte : titulaire, solde, statut, et son relevé. Les Finances le bloquent, le débloquent, le ferment
 * (après confirmation : le serveur refuse de fermer un compte qui a encore de l'argent) et changent son type ou sa
 * devise. Le compte mène à la fiche de son titulaire et à son guichet.
 */
const props = defineProps({ idCompte: { type: Number, required: true } });
const emit = defineEmits(['fermer', 'modifie']);

const compte = ref(null);
const chargement = ref(true);
const erreur = ref('');
const reussite = ref('');
let numero = 0;

const statut = computed(() => statutCompte(compte.value?.statut).libelle);
const actif = computed(() => (compte.value?.statut ?? 'ACTIF').toUpperCase() === 'ACTIF');
const bloque = computed(() => (compte.value?.statut ?? '').toUpperCase() === 'BLOQUE');
const ferme = computed(() => (compte.value?.statut ?? '').toUpperCase() === 'FERME');

// Le guichet de ce compte : pour y faire une opération, ou seulement lire ses opérations
const lienGuichet = computed(() => {
    if (peut('FAIRE_OPERATIONS')) {
        return { libelle: 'Faire une opération', icone: 'pi pi-money-bill' };
    }
    return peut('CONSULTER_OPERATIONS') ? { libelle: 'Voir ses opérations', icone: 'pi pi-list' } : null;
});

async function charger() {
    const demande = ++numero;
    chargement.value = true;
    erreur.value = '';
    try {
        const lu = (await http.get(`/comptes/${props.idCompte}`)).data;
        if (demande === numero) {
            compte.value = lu;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (demande === numero) {
            compte.value = null;
            erreur.value = e.statut === 404 ? 'Ce compte n’existe pas, ou plus.' : e.message;
        }
    } finally {
        if (demande === numero) {
            chargement.value = false;
        }
    }
}

watch(
    () => props.idCompte,
    () => {
        reussite.value = '';
        charger();
    },
    { immediate: true }
);

// ----- Bloquer, débloquer, fermer : toujours après confirmation -----
const ACTIONS = {
    bloquer: {
        titre: 'Bloquer le compte',
        texte: 'Le compte refusera toute opération, dépôt comme retrait, jusqu’à son déblocage.',
        confirmer: 'Confirmer le blocage',
        icone: 'pi pi-lock',
        danger: true,
        fait: (c) => `Le compte ${c.numeroCompte} est bloqué : il refuse toute opération jusqu’à son déblocage.`
    },
    debloquer: {
        titre: 'Débloquer le compte',
        texte: 'Le compte acceptera de nouveau les dépôts, les retraits et les virements.',
        confirmer: 'Confirmer le déblocage',
        icone: 'pi pi-lock-open',
        danger: false,
        fait: (c) => `Le compte ${c.numeroCompte} est débloqué.`
    },
    fermer: {
        titre: 'Fermer le compte',
        texte: 'La fermeture est définitive : le compte ne fera plus aucune opération. Son solde doit être à zéro.',
        confirmer: 'Confirmer la fermeture',
        icone: 'pi pi-ban',
        danger: true,
        fait: (c) => `Le compte ${c.numeroCompte} est fermé.`
    }
};

const confirmation = reactive({ visible: false, action: 'bloquer' });
const { occupe: occupeAction, message: refusAction, envoyer: envoyerAction, vider: viderAction } = useFormulaire();

function demander(action) {
    confirmation.action = action;
    viderAction();
    confirmation.visible = true;
}

async function confirmer() {
    const action = confirmation.action;
    let resultat = null;
    const reussi = await envoyerAction(async () => {
        resultat = (await http.post(`/comptes/${props.idCompte}/${action}`)).data;
    });
    if (reussi) {
        compte.value = resultat;
        confirmation.visible = false;
        reussite.value = ACTIONS[action].fait(resultat);
        emit('modifie');
    }
}

// ----- Type et devise -----
const modification = ref(false);
const saisie = reactive({ typeCompte: 'Courant', devise: 'XAF' });
const { occupe: occupeModification, erreurs, message: messageModification, envoyer: envoyerModification, vider: viderModification, suivre } = useFormulaire();
suivre(saisie, { typeCompte: 'typeCompte', devise: 'devise' });

watch(modification, (ouvert) => {
    if (ouvert) {
        Object.assign(saisie, { typeCompte: compte.value?.typeCompte ?? 'Courant', devise: compte.value?.devise ?? 'XAF' });
        viderModification();
    }
});

async function modifier() {
    const corps = { typeCompte: saisie.typeCompte, devise: (saisie.devise ?? '').trim().toUpperCase() };
    let modifie = null;
    const reussi = await envoyerModification(async () => {
        modifie = (await http.put(`/comptes/${props.idCompte}`, corps)).data;
    });
    if (reussi) {
        compte.value = modifie;
        modification.value = false;
        reussite.value = 'Compte modifié.';
        emit('modifie');
    }
}
</script>

<template>
    <section id="fiche-compte" class="flex flex-col gap-6" aria-labelledby="titre-fiche-compte">
        <div class="flex flex-wrap items-start justify-between gap-4 pas-a-imprimer">
            <div class="flex flex-col gap-1 min-w-0">
                <Button label="Retour à la liste" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
                <h2 id="titre-fiche-compte" class="break-words">{{ compte ? `Compte ${compte.numeroCompte}` : 'Fiche du compte' }}</h2>
                <p v-if="compte" class="text-muted-color">{{ compte.typeCompte || 'Compte' }} · {{ compte.devise || 'XAF' }} · ouvert le {{ date(compte.dateOuverture) }}</p>
            </div>
            <div v-if="compte && peut('GERER_COMPTES') && !ferme" class="flex flex-wrap gap-2">
                <Button v-if="actif" label="Bloquer le compte" icon="pi pi-lock" outlined severity="danger" @click="demander('bloquer')" />
                <Button v-if="bloque" label="Débloquer le compte" icon="pi pi-lock-open" outlined @click="demander('debloquer')" />
                <Button label="Fermer le compte" icon="pi pi-ban" outlined severity="danger" @click="demander('fermer')" />
                <Button label="Modifier le compte" icon="pi pi-pencil" outlined @click="modification = true" />
            </div>
        </div>

        <Message v-if="reussite" severity="success" icon="pi pi-check-circle" class="pas-a-imprimer">{{ reussite }}</Message>
        <Message v-if="erreur" severity="error" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !compte" height="10rem" />
        <template v-else-if="compte">
            <div class="card flex flex-col gap-4 pas-a-imprimer">
                <dl class="fiche">
                    <div>
                        <dt>Titulaire</dt>
                        <dd>
                            <router-link v-if="peut('CONSULTER_CLIENTS') && compte.idClient" :to="{ path: '/clients', query: { client: compte.idClient } }">{{ compte.nomClient || 'Fiche du titulaire' }}</router-link>
                            <template v-else>{{ compte.nomClient || '—' }}</template>
                        </dd>
                    </div>
                    <div>
                        <dt>Solde</dt>
                        <dd class="solde">{{ montant(compte.solde, compte.devise) }}</dd>
                    </div>
                    <div>
                        <dt>Statut</dt>
                        <dd><Statut v-bind="statutCompte(compte.statut)" /></dd>
                    </div>
                    <div>
                        <dt>Type</dt>
                        <dd>{{ compte.typeCompte || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Devise</dt>
                        <dd>{{ compte.devise || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Ouvert le</dt>
                        <dd>{{ date(compte.dateOuverture) }}</dd>
                    </div>
                </dl>
                <router-link v-if="lienGuichet" :to="{ path: '/guichet', query: { compte: compte.idCompte } }" class="self-start font-medium"> <i :class="lienGuichet.icone" aria-hidden="true" /> {{ lienGuichet.libelle }} </router-link>
            </div>

            <Releve :compte="compte" />
        </template>

        <Dialog v-model:visible="confirmation.visible" modal :header="ACTIONS[confirmation.action].titre" class="w-full max-w-lg mx-4" :closable="!occupeAction" :close-on-escape="!occupeAction">
            <div v-if="compte" class="flex flex-col gap-4">
                <p>
                    Compte <strong>{{ compte.numeroCompte }}</strong> de {{ compte.nomClient || 'son titulaire' }}, solde {{ montant(compte.solde, compte.devise) }} ({{ statut.toLowerCase() }}).
                </p>
                <p>{{ ACTIONS[confirmation.action].texte }}</p>
                <Message v-if="refusAction" severity="error" icon="pi pi-exclamation-circle">{{ refusAction }}</Message>
            </div>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupeAction" @click="confirmation.visible = false" />
                <Button :label="ACTIONS[confirmation.action].confirmer" :icon="ACTIONS[confirmation.action].icone" :severity="ACTIONS[confirmation.action].danger ? 'danger' : undefined" :loading="occupeAction" @click="confirmer" />
            </template>
        </Dialog>

        <Dialog v-model:visible="modification" modal header="Modifier le compte" class="w-full max-w-lg mx-4" :closable="!occupeModification" :close-on-escape="!occupeModification">
            <form id="formulaire-modification-compte" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="modifier">
                <Message v-if="messageModification" severity="error" icon="pi pi-exclamation-circle">{{ messageModification }}</Message>
                <Champ id="type-modification" libelle="Type de compte" :erreur="erreurs.typeCompte">
                    <SelectButton v-model="saisie.typeCompte" :options="TYPES_COMPTE" :allow-empty="false" aria-labelledby="type-modification-libelle" />
                </Champ>
                <Champ id="devise-modification" libelle="Devise" :erreur="erreurs.devise" aide="Code en trois lettres (XAF pour le franc CFA). Elle ne change que sur un compte à zéro.">
                    <InputText id="devise-modification" v-model="saisie.devise" maxlength="3" autocomplete="off" :invalid="!!erreurs.devise" fluid />
                </Champ>
            </form>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupeModification" @click="modification = false" />
                <Button type="submit" form="formulaire-modification-compte" label="Enregistrer" icon="pi pi-check" :loading="occupeModification" />
            </template>
        </Dialog>
    </section>
</template>

<style scoped>
.fiche {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.9rem 1.5rem;
    margin: 0;
}

.fiche dt {
    font-size: 0.875rem;
    color: var(--sce-encre-secondaire);
}

.fiche dd {
    margin: 0.15rem 0 0;
    font-weight: 500;
}

.fiche dd.solde {
    font-size: 1.25rem;
    font-weight: 600;
    white-space: nowrap;
}
</style>
