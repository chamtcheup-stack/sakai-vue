<script setup>
import Champ from '@/components/Champ.vue';
import { poserQuestion, QUESTION_MAX, verifierQuestion } from '@/service/assistant';
import { nombre } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { reactive, ref } from 'vue';

// Une question, sa réponse et ses sources. La réponse du modèle est affichée en texte, jamais lue comme du HTML.
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
const saisie = reactive({ question: '' });
suivre(saisie, { question: 'question' });

const reponse = ref(null);
// Les sources dont l'extrait est déplié, par position
const deplies = reactive(new Set());

async function poser() {
    vider();
    const refus = verifierQuestion(saisie.question);
    if (refus) {
        erreurs.question = refus;
        return;
    }
    // La réponse précédente part : elle ne doit pas passer pour celle de la nouvelle question
    reponse.value = null;
    deplies.clear();
    let recue = null;
    const reussi = await envoyer(async () => {
        recue = await poserQuestion(saisie.question.trim());
    });
    if (reussi) {
        reponse.value = recue;
    }
}

function basculer(position) {
    if (deplies.has(position)) {
        deplies.delete(position);
    } else {
        deplies.add(position);
    }
}
</script>

<template>
    <div class="flex flex-col gap-6">
        <form id="formulaire-question" class="flex flex-col gap-4" novalidate @submit.prevent="poser">
            <Champ id="question" libelle="Votre question" :erreur="erreurs.question" aide="Votre question part chez Amazon Bedrock : n’y mettez aucune donnée personnelle d’un client.">
                <Textarea id="question" v-model="saisie.question" rows="3" :maxlength="QUESTION_MAX" auto-resize :invalid="!!erreurs.question" fluid />
                <small id="question-compteur" class="champ-aide self-end">{{ nombre(saisie.question.length) }} / {{ nombre(QUESTION_MAX) }}</small>
            </Champ>
            <div class="flex justify-end">
                <Button type="submit" :label="occupe ? 'L’assistant rédige sa réponse…' : 'Poser la question'" icon="pi pi-send" :loading="occupe" />
            </div>
        </form>

        <!-- Toujours présente : un lecteur d'écran annonce ce qui y arrive -->
        <section id="reponse-assistant" class="flex flex-col gap-4" aria-live="polite">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <template v-if="reponse">
                <div class="flex flex-col gap-2">
                    <h2 class="m-0">Réponse</h2>
                    <p class="texte-reponse whitespace-pre-line m-0">{{ reponse.reponse }}</p>
                </div>
                <div v-if="reponse.sources?.length" class="flex flex-col gap-2">
                    <h3 class="m-0">Sources</h3>
                    <ul class="flex flex-col gap-2 m-0 p-0 list-none">
                        <li v-for="(source, position) in reponse.sources" :key="position" class="border border-surface rounded-lg p-3">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <span class="source-titre">{{ source.titre }}, passage {{ source.numero }}</span>
                                <Button :label="deplies.has(position) ? 'Masquer le passage' : 'Voir le passage'" link class="p-0" :aria-expanded="deplies.has(position)" :aria-controls="`passage-${position}`" @click="basculer(position)" />
                            </div>
                            <blockquote v-show="deplies.has(position)" :id="`passage-${position}`" class="whitespace-pre-line text-muted-color mt-2 mb-0 mx-0">{{ source.extrait }}</blockquote>
                        </li>
                    </ul>
                </div>
            </template>
        </section>
    </div>
</template>
