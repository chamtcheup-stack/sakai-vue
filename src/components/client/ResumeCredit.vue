<script setup>
import Statut from '@/components/Statut.vue';
import { ErreurApi } from '@/service/erreurs';
import { resumePret } from '@/service/espaceClient';
import { date, montant, nombre } from '@/service/format';
import { http, total } from '@/service/http';
import { onMounted, reactive } from 'vue';

/**
 * « Mon crédit » sur l'accueil du client : le nombre de ses demandes en attente de décision et, pour chaque prêt en
 * cours, la prochaine échéance (date et reste à payer) et les échéances en retard. Le serveur ne rend que les demandes,
 * les prêts et les échéances du client connecté. Une erreur reste dans ce cadre : le reste de l'accueil s'affiche.
 */
const credit = reactive({ chargement: true, erreur: '', enAttente: 0, prets: [] });

// Un prêt sans statut est en cours (règle du serveur)
const enCours = (pret) => (pret.statut || 'ACTIF').toUpperCase() !== 'REMBOURSE';
const enRetard = (n) => `${nombre(n)} échéance${n > 1 ? 's' : ''} en retard`;

async function charger() {
    credit.chargement = true;
    credit.erreur = '';
    try {
        // Une seule demande rendue suffit : leur nombre est dans l'en-tête X-Total-Count
        const [demandes, prets] = await Promise.all([http.get('/demandes-pret', { params: { statut: 'EN_ATTENTE', taille: 1 } }), http.get('/prets', { params: { taille: 50, tri: 'idPret,asc' } })]);
        const actifs = (prets.data ?? []).filter(enCours);
        const echeanciers = await Promise.all(actifs.map((pret) => http.get(`/echeances/pret/${pret.idPret}`)));
        credit.enAttente = total(demandes);
        credit.prets = actifs.map((pret, i) => ({ pret, resume: resumePret(echeanciers[i].data) }));
    } catch (e) {
        if (!(e instanceof ErreurApi)) {
            throw e;
        }
        credit.erreur = e.message;
    } finally {
        credit.chargement = false;
    }
}

onMounted(charger);
</script>

<template>
    <section id="credit-accueil" class="card flex flex-col gap-4" aria-labelledby="titre-credit-accueil">
        <h2 id="titre-credit-accueil" class="titre-section">Mon crédit</h2>
        <p v-if="credit.chargement" class="text-muted-color">Chargement de votre crédit…</p>
        <Message v-else-if="credit.erreur" severity="error" icon="pi pi-exclamation-circle">{{ credit.erreur }}</Message>
        <template v-else>
            <router-link to="/mes-demandes" class="self-start font-medium">Demandes en attente : {{ nombre(credit.enAttente) }}</router-link>
            <p v-if="credit.prets.length === 0" class="m-0">Aucun prêt en cours.</p>
            <ul v-else class="flex flex-col m-0 p-0 list-none">
                <li v-for="ligne in credit.prets" :key="ligne.pret.idPret" class="ligne-pret">
                    <span class="min-w-0">
                        <router-link :to="{ path: '/mes-prets', query: { pret: ligne.pret.idPret } }" class="font-medium">Prêt {{ ligne.pret.numeroPret }}</router-link>
                        : {{ ligne.resume.prochaine ? `prochaine échéance le ${date(ligne.resume.prochaine.dateEcheance)}, ${montant(ligne.resume.prochaine.reste)}` : 'aucune échéance à payer' }}
                    </span>
                    <Statut v-if="ligne.resume.enRetard > 0" niveau="critique" :libelle="enRetard(ligne.resume.enRetard)" />
                </li>
            </ul>
        </template>
    </section>
</template>

<style scoped>
.ligne-pret {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--surface-border);
}

.ligne-pret:last-child {
    border-bottom: none;
}
</style>
