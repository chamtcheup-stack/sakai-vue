<script setup>
import { aVerifier, enLecture } from '@/service/documents';
import { ErreurApi } from '@/service/erreurs';
import { nombre } from '@/service/format';
import { http } from '@/service/http';
import { onMounted, reactive } from 'vue';

/**
 * « Mes documents » sur l'accueil du client : combien attendent la vérification de la SCE (ni validés ni rejetés) et
 * combien ont été rejetés. Le serveur ne rend que les documents du client connecté. Une erreur reste dans ce cadre.
 */
const documents = reactive({ chargement: true, erreur: '', enAttente: 0, rejetes: 0 });

async function charger() {
    documents.chargement = true;
    documents.erreur = '';
    try {
        const { data } = await http.get('/documents');
        const liste = data ?? [];
        // Un document encore lu en arrière-plan (2026-12-18) attend lui aussi la vérification de la SCE
        documents.enAttente = liste.filter((d) => aVerifier(d) || enLecture(d)).length;
        documents.rejetes = liste.filter((d) => d.statutVerification === 'REJETE').length;
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        documents.erreur = e.message;
    } finally {
        documents.chargement = false;
    }
}

onMounted(charger);
</script>

<template>
    <section id="documents-accueil" class="card flex flex-col gap-4" aria-labelledby="titre-documents-accueil">
        <h2 id="titre-documents-accueil" class="titre-section">Mes documents</h2>
        <p v-if="documents.chargement" class="text-muted-color">Chargement de vos documents…</p>
        <Message v-else-if="documents.erreur" severity="error" icon="pi pi-exclamation-circle">{{ documents.erreur }}</Message>
        <template v-else>
            <p class="m-0">En attente de vérification : {{ nombre(documents.enAttente) }}</p>
            <p class="m-0">Rejetés : {{ nombre(documents.rejetes) }}</p>
            <router-link to="/mes-documents" class="self-start font-medium">Voir mes documents</router-link>
        </template>
    </section>
</template>
