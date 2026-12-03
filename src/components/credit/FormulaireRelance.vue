<script setup>
import Champ from '@/components/Champ.vue';
import { date } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { CANAUX_RELANCE, RESULTATS_RELANCE } from '@/service/libelles';
import { computed, reactive, watch } from 'vue';

/**
 * Noter la relance d'un client dont le prêt est en retard (POST /api/prets/{id}/relances, Engagements) : le canal, le
 * résultat et, pour une promesse, le jour promis (d'aujourd'hui à 90 jours plus tard, règle de RelanceService) et le
 * montant promis, facultatif ; un commentaire facultatif. Le serveur date la relance, retient l'agent connecté et vise
 * l'échéance en retard la plus ancienne. Son refus s'affiche en haut du formulaire, ou sous le champ en cause.
 */
const PROMESSE = 'PROMESSE';
const PROMESSE_MAX_JOURS = 90;
const COMMENTAIRE_MAX = 500;

const visible = defineModel('visible', { type: Boolean, default: false });
// Le prêt relancé : { idPret, numeroPret, nomClient }
const props = defineProps({ pret: { type: Object, default: null } });
const emit = defineEmits(['enregistree']);

const saisie = reactive({ canal: null, resultat: null, datePromesse: null, montantPromis: null, commentaire: '' });
const bornes = reactive({ min: jour(0), max: jour(PROMESSE_MAX_JOURS) });
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { canal: 'canal', resultat: 'resultat', datePromesse: 'datePromesse', montantPromis: 'montantPromis', commentaire: 'commentaire' });

const promesse = computed(() => saisie.resultat === PROMESSE);
const numeroPret = computed(() => props.pret?.numeroPret || `n° ${props.pret?.idPret}`);

/** Aujourd'hui (à minuit) plus « decalage » jours. */
function jour(decalage) {
    const resultat = new Date();
    resultat.setHours(0, 0, 0, 0);
    resultat.setDate(resultat.getDate() + decalage);
    return resultat;
}

// Le jour choisi, tel que le serveur l'attend (AAAA-MM-JJ, sans heure)
const iso = (valeur) => `${valeur.getFullYear()}-${String(valeur.getMonth() + 1).padStart(2, '0')}-${String(valeur.getDate()).padStart(2, '0')}`;

watch(visible, (ouvert) => {
    if (ouvert) {
        Object.assign(saisie, { canal: null, resultat: null, datePromesse: null, montantPromis: null, commentaire: '' });
        Object.assign(bornes, { min: jour(0), max: jour(PROMESSE_MAX_JOURS) });
        vider();
    }
});

function verifier() {
    vider();
    if (!saisie.canal) {
        erreurs.canal = 'Choisissez le canal de la relance.';
    }
    if (!saisie.resultat) {
        erreurs.resultat = 'Choisissez le résultat de la relance.';
    }
    if (promesse.value && !saisie.datePromesse) {
        erreurs.datePromesse = 'Indiquez le jour où le client promet de payer.';
    }
    return Object.keys(erreurs).length === 0;
}

async function enregistrer() {
    if (!verifier()) {
        return;
    }
    // Le jour et le montant promis ne partent qu'avec une promesse : une saisie faite avant de changer de résultat reste ici
    const corps = { canal: saisie.canal, resultat: saisie.resultat };
    if (promesse.value) {
        corps.datePromesse = iso(saisie.datePromesse);
        if (saisie.montantPromis != null) {
            corps.montantPromis = saisie.montantPromis;
        }
    }
    const commentaire = saisie.commentaire.trim();
    if (commentaire) {
        corps.commentaire = commentaire;
    }
    let relance = null;
    const reussi = await envoyer(async () => {
        relance = (await http.post(`/prets/${props.pret.idPret}/relances`, corps)).data;
    });
    if (reussi) {
        visible.value = false;
        emit('enregistree', relance);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Noter une relance" class="w-full max-w-lg mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form v-if="pret" id="formulaire-relance" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="enregistrer">
            <p class="m-0">
                Prêt <strong>{{ numeroPret }}</strong> de {{ pret.nomClient || 'ce client' }}. La relance porte sur son échéance en retard la plus ancienne ; une fois notée, elle ne se modifie plus.
            </p>
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Champ id="canal-relance" libelle="Canal" :erreur="erreurs.canal" obligatoire>
                    <Select
                        v-model="saisie.canal"
                        label-id="canal-relance"
                        aria-labelledby="canal-relance-libelle"
                        :options="CANAUX_RELANCE"
                        option-label="libelle"
                        option-value="valeur"
                        placeholder="Choisir le canal"
                        :invalid="!!erreurs.canal"
                        fluid
                    />
                </Champ>
                <Champ id="resultat-relance" libelle="Résultat" :erreur="erreurs.resultat" obligatoire>
                    <Select
                        v-model="saisie.resultat"
                        label-id="resultat-relance"
                        aria-labelledby="resultat-relance-libelle"
                        :options="RESULTATS_RELANCE"
                        option-label="libelle"
                        option-value="valeur"
                        placeholder="Choisir le résultat"
                        :invalid="!!erreurs.resultat"
                        fluid
                    />
                </Champ>
            </div>
            <div v-if="promesse" class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Champ id="date-promesse-relance" libelle="Jour promis" :erreur="erreurs.datePromesse" :aide="`D’aujourd’hui au ${date(bornes.max)} : ${PROMESSE_MAX_JOURS} jours au plus.`" obligatoire>
                    <!-- Choisi dans le calendrier, borné à la règle du serveur : une date tapée hors des bornes serait ignorée sans un mot -->
                    <DatePicker
                        v-model="saisie.datePromesse"
                        input-id="date-promesse-relance"
                        :min-date="bornes.min"
                        :max-date="bornes.max"
                        :manual-input="false"
                        date-format="dd/mm/yy"
                        placeholder="JJ/MM/AAAA"
                        show-icon
                        icon-display="input"
                        :invalid="!!erreurs.datePromesse"
                        fluid
                    />
                </Champ>
                <Champ id="montant-promis-relance" libelle="Montant promis" :erreur="erreurs.montantPromis" aide="Facultatif.">
                    <InputNumber v-model="saisie.montantPromis" input-id="montant-promis-relance" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.montantPromis" fluid />
                </Champ>
            </div>
            <Champ id="commentaire-relance" libelle="Commentaire" :erreur="erreurs.commentaire" :aide="`Facultatif, ${COMMENTAIRE_MAX} caractères au plus.`">
                <Textarea id="commentaire-relance" v-model="saisie.commentaire" rows="3" :maxlength="COMMENTAIRE_MAX" auto-resize :invalid="!!erreurs.commentaire" fluid />
            </Champ>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-relance" label="Noter la relance" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
