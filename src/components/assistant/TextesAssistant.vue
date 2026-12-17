<script setup>
import FormulaireTexte from '@/components/assistant/FormulaireTexte.vue';
import { listerTextes, supprimerTexte } from '@/service/assistant';
import { ErreurApi } from '@/service/erreurs';
import { date, nombre } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { useToast } from 'primevue/usetoast';
import { onMounted, reactive, ref } from 'vue';

// Les textes de l'entreprise que l'assistant connaît : liste, ajout, modification, suppression après confirmation
const toast = useToast();
const { occupe, message: refus, statut, envoyer, vider } = useFormulaire();

const textes = ref([]);
const chargement = ref(true);
const erreurChargement = ref('');
const formulaire = reactive({ visible: false, idTexte: null });
const suppression = reactive({ visible: false, texte: null });

async function charger() {
    chargement.value = true;
    erreurChargement.value = '';
    try {
        textes.value = await listerTextes();
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        erreurChargement.value = erreur.message;
    } finally {
        chargement.value = false;
    }
}

function ouvrir(texte) {
    formulaire.idTexte = texte?.idTexte ?? null;
    formulaire.visible = true;
}

async function surEnregistre({ resume, creation }) {
    toast.add({ severity: 'success', summary: creation ? 'Texte ajouté' : 'Texte modifié', detail: `${resume.titre} : ${nombre(resume.nombrePassages)} passage(s) analysé(s).`, life: 4000 });
    await charger();
}

function demanderSuppression(texte) {
    vider();
    suppression.texte = texte;
    suppression.visible = true;
}

async function supprimer() {
    const texte = suppression.texte;
    const reussi = await envoyer(() => supprimerTexte(texte.idTexte));
    if (reussi) {
        suppression.visible = false;
        toast.add({ severity: 'success', summary: 'Texte supprimé', detail: texte.titre, life: 4000 });
    }
    // Supprimé, ou déjà disparu : la liste est relue
    if (reussi || statut.value === 404) {
        await charger();
    }
}

onMounted(charger);
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-col gap-1">
                <h2>Textes de l’assistant</h2>
                <p class="text-muted-color">Les procédures et les conditions de la SCE dans lesquelles l’assistant cherche ses réponses.</p>
            </div>
            <Button label="Ajouter un texte" icon="pi pi-plus" :disabled="chargement || !!erreurChargement" @click="ouvrir(null)" />
        </div>

        <Message v-if="erreurChargement" severity="error" icon="pi pi-exclamation-circle">
            {{ erreurChargement }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <p v-else-if="!chargement && textes.length === 0" class="text-muted-color m-0">Aucun texte pour l’instant. Ajoutez les procédures et les conditions que l’assistant doit connaître.</p>

        <template v-else>
            <!-- Grand écran : tableau. La classe « hidden » est sur un cadre : le style de DataTable l'emporterait sur elle -->
            <div class="hidden md:block">
                <DataTable :value="textes" data-key="idTexte" :loading="chargement" striped-rows>
                    <Column field="titre" header="Titre" sortable>
                        <template #body="{ data }"
                            ><span class="font-medium">{{ data.titre }}</span></template
                        >
                    </Column>
                    <Column field="dateMiseAJour" header="Mis à jour" sortable>
                        <template #body="{ data }">{{ date(data.dateMiseAJour) }}</template>
                    </Column>
                    <Column field="nombrePassages" header="Passages" sortable>
                        <template #body="{ data }">{{ nombre(data.nombrePassages) }}</template>
                    </Column>
                    <Column header="Actions" class="w-px whitespace-nowrap">
                        <template #body="{ data }">
                            <Button icon="pi pi-pencil" text rounded :aria-label="`Modifier ${data.titre}`" @click="ouvrir(data)" />
                            <Button icon="pi pi-trash" text rounded severity="danger" :aria-label="`Supprimer ${data.titre}`" @click="demanderSuppression(data)" />
                        </template>
                    </Column>
                </DataTable>
            </div>

            <!-- Téléphone : une carte par texte -->
            <ul class="md:hidden flex flex-col gap-3 m-0 p-0 list-none">
                <li v-if="chargement" class="text-muted-color">Chargement…</li>
                <li v-for="t in textes" :key="t.idTexte" class="border border-surface rounded-lg p-4">
                    <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0">
                            <div class="font-semibold break-words">{{ t.titre }}</div>
                            <div class="text-muted-color text-sm">Mis à jour le {{ date(t.dateMiseAJour) }} · {{ nombre(t.nombrePassages) }} passage(s)</div>
                        </div>
                        <div class="flex shrink-0">
                            <Button icon="pi pi-pencil" text rounded :aria-label="`Modifier ${t.titre}`" @click="ouvrir(t)" />
                            <Button icon="pi pi-trash" text rounded severity="danger" :aria-label="`Supprimer ${t.titre}`" @click="demanderSuppression(t)" />
                        </div>
                    </div>
                </li>
            </ul>
        </template>

        <FormulaireTexte v-model:visible="formulaire.visible" :id-texte="formulaire.idTexte" @enregistre="surEnregistre" />

        <Dialog v-model:visible="suppression.visible" modal header="Supprimer le texte" class="w-full max-w-lg mx-4" :closable="!occupe" :close-on-escape="!occupe">
            <div class="flex flex-col gap-4">
                <p class="m-0">Supprimer « {{ suppression.texte?.titre }} » ? L’assistant ne s’en servira plus.</p>
                <Message v-if="refus" severity="error" icon="pi pi-exclamation-circle">{{ refus }}</Message>
            </div>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="suppression.visible = false" />
                <Button label="Confirmer la suppression" icon="pi pi-trash" severity="danger" :loading="occupe" @click="supprimer" />
            </template>
        </Dialog>
    </div>
</template>
