<script setup>
import QuestionAssistant from '@/components/assistant/QuestionAssistant.vue';
import TextesAssistant from '@/components/assistant/TextesAssistant.vue';
import { peut } from '@/service/session';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * L'assistant (conception du 2026-12-09) : le personnel qui lit les documents lui pose ses questions ; l'administrateur
 * gère en plus les textes de l'entreprise dans lesquels il cherche ses réponses.
 */
const route = useRoute();
const router = useRouter();

const ONGLETS = [
    { valeur: 'question', titre: 'Poser une question', icone: 'pi pi-comments', droit: 'INTERROGER_ASSISTANT' },
    { valeur: 'textes', titre: 'Textes de l’assistant', icone: 'pi pi-book', droit: 'GERER_ASSISTANT' }
];
const onglets = computed(() => ONGLETS.filter((o) => peut(o.droit)));
const permis = (valeur) => onglets.value.some((o) => o.valeur === valeur);
const choisi = onglets.value.find((o) => o.valeur === route.query.onglet);
const onglet = ref(choisi?.valeur ?? onglets.value[0]?.valeur);
// L'onglet ouvert reste dans l'adresse : un rechargement ou un lien y ramène
watch(onglet, (valeur) => router.replace({ query: { ...route.query, onglet: valeur } }));
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="page-entete">
            <div class="flex flex-col gap-1">
                <h1>Assistant</h1>
                <p>Réponses tirées des procédures et des conditions de la SCE, avec les passages qui les fondent.</p>
            </div>
        </div>

        <div class="card">
            <!-- lazy : seul l'onglet ouvert existe, et la liste des textes est relue à chaque ouverture -->
            <Tabs v-model:value="onglet" scrollable lazy>
                <TabList>
                    <Tab v-for="o in onglets" :key="o.valeur" :value="o.valeur">
                        <span class="inline-flex items-center gap-2"><i :class="o.icone" aria-hidden="true"></i>{{ o.titre }}</span>
                    </Tab>
                </TabList>
                <TabPanels>
                    <TabPanel v-if="permis('question')" value="question">
                        <QuestionAssistant />
                    </TabPanel>
                    <TabPanel v-if="permis('textes')" value="textes">
                        <TextesAssistant />
                    </TabPanel>
                </TabPanels>
            </Tabs>
        </div>
    </div>
</template>
