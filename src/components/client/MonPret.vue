<script setup>
import Echeancier from '@/components/credit/Echeancier.vue';
import Statut from '@/components/Statut.vue';
import Tuile from '@/components/Tuile.vue';
import { ErreurApi } from '@/service/erreurs';
import { resumePret } from '@/service/espaceClient';
import { date, montant, nombre, taux } from '@/service/format';
import { http } from '@/service/http';
import { statutPret } from '@/service/libelles';
import { computed, ref, watch } from 'vue';

/**
 * La fiche d'un prêt du client : ses conditions, ce qu'il a déjà payé, ce qui reste dû, la prochaine échéance, les
 * échéances en retard et l'échéancier imprimable. Le reste du dossier est au personnel : la fiche ne lit que
 * GET /prets/{id} et GET /echeances/pret/{id}, que le serveur ne rend qu'au client du prêt (sinon 404). Rien ne
 * s'encaisse ici : les paiements sont enregistrés par la banque.
 */
const props = defineProps({ idPret: { type: Number, required: true } });
const emit = defineEmits(['fermer']);

const pret = ref(null);
// null tant que l'échéancier n'est pas lu : les chiffres n'apparaissent qu'avec lui
const echeances = ref(null);
const chargement = ref(true);
const erreur = ref('');
const introuvable = ref(false);
const erreurEcheances = ref('');
let numero = 0;

const tuiles = computed(() => {
    const resume = resumePret(echeances.value);
    return [
        { libelle: 'Déjà payé', valeur: montant(resume.paye) },
        { libelle: 'Reste dû', valeur: montant(resume.resteDu) },
        resume.prochaine ? { libelle: 'Prochaine échéance', valeur: date(resume.prochaine.dateEcheance), detail: `${montant(resume.prochaine.reste)} à payer` } : { libelle: 'Prochaine échéance', valeur: '—' },
        {
            libelle: 'Échéances en retard',
            valeur: nombre(resume.enRetard),
            ...(resume.enRetard > 0 ? { niveau: 'critique', etat: 'À régulariser' } : {})
        }
    ];
});

async function lirePret(lecture) {
    try {
        const { data } = await http.get(`/prets/${props.idPret}`);
        if (lecture === numero) {
            pret.value = data;
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            pret.value = null;
            introuvable.value = e.statut === 404;
            erreur.value = introuvable.value ? 'Ce prêt n’existe pas, ou plus.' : e.message;
        }
    }
}

async function chargerEcheances(lecture = numero) {
    try {
        const { data } = await http.get(`/echeances/pret/${props.idPret}`);
        if (lecture === numero) {
            echeances.value = data ?? [];
            erreurEcheances.value = '';
        }
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        if (lecture === numero) {
            erreurEcheances.value = e.message;
        }
    }
}

async function charger() {
    const lecture = ++numero;
    chargement.value = true;
    erreur.value = '';
    introuvable.value = false;
    erreurEcheances.value = '';
    await lirePret(lecture);
    if (lecture === numero && pret.value) {
        await chargerEcheances(lecture);
    }
    if (lecture === numero) {
        chargement.value = false;
    }
}

watch(
    () => props.idPret,
    () => {
        pret.value = null;
        echeances.value = null;
        charger();
    },
    { immediate: true }
);
</script>

<template>
    <section id="mon-pret" class="flex flex-col gap-6" aria-labelledby="titre-mon-pret">
        <div class="flex flex-col gap-1 min-w-0 pas-a-imprimer">
            <Button label="Retour à mes prêts" icon="pi pi-arrow-left" text size="small" class="self-start" @click="emit('fermer')" />
            <h2 id="titre-mon-pret" class="break-words">{{ pret ? `Prêt ${pret.numeroPret}` : 'Mon prêt' }}</h2>
            <p v-if="pret" class="flex flex-wrap items-center gap-2 text-muted-color">
                <span>Accordé le {{ date(pret.dateOctroi) }}</span>
                <Statut v-bind="statutPret(pret.statut)" />
            </p>
        </div>

        <Message v-if="erreur" :severity="introuvable ? 'warn' : 'error'" icon="pi pi-exclamation-circle">
            {{ erreur }}
            <Button v-if="!introuvable" label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <Skeleton v-if="chargement && !pret" height="12rem" />
        <template v-else-if="pret">
            <Message v-if="erreurEcheances" severity="error" icon="pi pi-exclamation-circle">
                Échéancier : {{ erreurEcheances }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="chargerEcheances()" />
            </Message>
            <div v-else-if="echeances" class="tuiles tuiles-montants pas-a-imprimer">
                <Tuile v-for="t in tuiles" :key="t.libelle" v-bind="t" />
            </div>

            <div class="card flex flex-col gap-4 pas-a-imprimer">
                <h3 class="titre-section">Conditions</h3>
                <dl class="fiche">
                    <div>
                        <dt>Produit</dt>
                        <dd>{{ pret.nomProduit || '—' }}</dd>
                    </div>
                    <div>
                        <dt>Montant accordé</dt>
                        <dd class="whitespace-nowrap">{{ montant(pret.montantAccorde) }}</dd>
                    </div>
                    <div>
                        <dt>Taux annuel</dt>
                        <dd>{{ taux(pret.tauxApplique) }}</dd>
                    </div>
                    <div>
                        <dt>Durée</dt>
                        <dd>{{ pret.dureeMois ? `${pret.dureeMois} mois` : '—' }}</dd>
                    </div>
                    <div class="pleine-largeur">
                        <dt>Compte crédité</dt>
                        <dd>
                            <router-link v-if="pret.idCompteDeblocage" :to="{ path: '/mes-comptes', query: { compte: pret.idCompteDeblocage } }">{{ pret.numeroCompteDeblocage || 'Relevé du compte' }}</router-link>
                            <template v-else>{{ pret.numeroCompteDeblocage || '—' }}</template>
                        </dd>
                    </div>
                </dl>
            </div>

            <template v-if="echeances && !erreurEcheances">
                <Echeancier :pret="pret" :echeances="echeances" />
                <p class="flex items-center gap-2 m-0 text-muted-color pas-a-imprimer">
                    <i class="pi pi-info-circle" aria-hidden="true" />
                    Les paiements sont enregistrés par la banque.
                </p>
            </template>
        </template>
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

.fiche .pleine-largeur {
    grid-column: 1 / -1;
}
</style>
