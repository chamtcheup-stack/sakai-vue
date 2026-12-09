<script setup>
import Champ from '@/components/Champ.vue';
import RefusService from '@/components/modeles/RefusService.vue';
import { date, dateHeure } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { typeModele } from '@/service/libelles';
import { computed, reactive, watch } from 'vue';

/**
 * Activer un modèle (POST /fraude/ml/modeles/{id}/activer) : ce qu'il remplacera, ce que fera le mode de la banque, ses
 * avertissements, puis un commentaire facultatif. Qui approuve, le serveur le lit dans le jeton. Un refus (quatre yeux,
 * mesures bloquantes, statut changé entre-temps) s'affiche avec la liste de ses problèmes.
 */
const visible = defineModel('visible', { type: Boolean, default: false });
const props = defineProps({
    modele: { type: Object, required: true },
    actif: { type: Object, default: null }, // le modèle actif du même type, que celui-ci remplacera
    mode: { type: String, default: '' }, // OBSERVATION | DECISION
    employe: { type: Boolean, default: true } // la banque emploie-t-elle le modèle (app.fraude.ml.active) ?
});
const emit = defineEmits(['active']);

const saisie = reactive({ commentaire: '' });
const { occupe, erreurs, message, problemes, envoyer, vider, suivre } = useFormulaire();
suivre(saisie, { commentaire: 'commentaire' });

watch(visible, (ouverte) => {
    if (ouverte) {
        saisie.commentaire = '';
        vider();
    }
});

const minuscule = (texte) => texte.charAt(0).toLowerCase() + texte.slice(1);

const remplacement = computed(() => {
    const actif = props.actif;
    if (actif && actif.idModele !== props.modele.idModele) {
        const depuis = actif.dateActivation ? `, actif depuis le ${date(actif.dateActivation)}` : '';
        return `Le modèle n° ${actif.idModele}${depuis}, sera remplacé.`;
    }
    return `Aucun ${minuscule(typeModele(props.modele.typeModele))} n’est actif : il sera le premier.`;
});

const effet = computed(() => {
    if (!props.employe) {
        return 'La banque n’emploie pas le modèle (règles seules) : il ne notera rien tant que ce réglage ne change pas.';
    }
    if (props.mode === 'DECISION') {
        return 'En décision, ses notes pourront déclencher des alertes dès maintenant.';
    }
    return props.mode === 'OBSERVATION' ? 'En observation, il notera sans décider.' : '';
});

const avertissements = computed(() => props.modele.metriques?.avertissements ?? []);

async function activer() {
    const commentaire = saisie.commentaire.trim();
    let active = null;
    const ok = await envoyer(async () => {
        active = (await http.post(`/fraude/ml/modeles/${props.modele.idModele}/activer`, commentaire ? { commentaire } : {})).data;
    });
    if (ok) {
        visible.value = false;
        emit('active', active);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal header="Activer le modèle" class="w-full max-w-xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-activation" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="activer">
            <p class="m-0">
                <strong>Modèle n° {{ modele.idModele }}</strong> ({{ minuscule(typeModele(modele.typeModele)) }}), entraîné le {{ dateHeure(modele.dateCreation) }}.
            </p>
            <ul class="list-disc m-0 pl-5 flex flex-col gap-1">
                <li>{{ remplacement }}</li>
                <li v-if="effet">{{ effet }}</li>
            </ul>
            <div v-if="avertissements.length" class="flex flex-col gap-2">
                <p class="font-medium m-0">À lire avant d’activer :</p>
                <ul class="list-disc m-0 pl-5 flex flex-col gap-1">
                    <li v-for="phrase in avertissements" :key="phrase">{{ phrase }}</li>
                </ul>
            </div>
            <RefusService :message="message" :problemes="problemes" />
            <Champ id="commentaire-activation" libelle="Commentaire" :erreur="erreurs.commentaire" aide="Facultatif : il reste dans le journal du modèle.">
                <Textarea id="commentaire-activation" v-model="saisie.commentaire" rows="3" maxlength="1000" auto-resize :disabled="occupe" :invalid="!!erreurs.commentaire" fluid />
            </Champ>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-activation" label="Confirmer l’activation" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
