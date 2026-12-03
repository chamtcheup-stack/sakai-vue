<script setup>
import Champ from '@/components/Champ.vue';
import { libelleRole, ROLES_PERSONNEL } from '@/navigation';
import { ErreurApi } from '@/service/erreurs';
import { date } from '@/service/format';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { rechargerProfil, session } from '@/service/session';
import { useToast } from 'primevue/usetoast';
import { computed, onMounted, reactive, ref } from 'vue';

const toast = useToast();
const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();

const ACTIF = 'ACTIF';
const INACTIF = 'INACTIF';
const ROLE_SYSTEME = 'ROLE_SYSTEME';

const utilisateurs = ref([]);
const roles = ref([]);
const employes = ref([]);
const chargement = ref(true);
const erreurChargement = ref('');
const ouvert = ref(false);
const saisie = reactive({ id: null, nom: '', email: '', motDePasse: '', idRole: null, idEmploye: null, actif: true, dateCreation: null });
suivre(saisie, { nom: 'nomUtilisateur', email: 'email', motDePasse: 'motDePasseHache', idRole: 'role', idEmploye: 'employe' });

// Nom puis prénom, comme le serveur (nomAffiche)
const nomEmploye = (employe) => (employe ? [employe.nom, employe.prenom].filter(Boolean).join(' ') : '');
// Même règle que le serveur (CompteUtilisable) : un compte sans statut est actif
const estActif = (utilisateur) => ['', ACTIF].includes((utilisateur.statut ?? '').trim().toUpperCase());
const estTechnique = (utilisateur) => utilisateur.role?.nomRole === ROLE_SYSTEME;
const estMoi = (utilisateur) => utilisateur.idUtilisateur === session.profil?.id;

const rolesProposes = computed(() =>
    ROLES_PERSONNEL.map((nom) => roles.value.find((role) => role.nomRole === nom))
        .filter(Boolean)
        .map((role) => ({ id: role.idRole, nom: role.nomRole, libelle: libelleRole(role.nomRole) }))
);

// Un employé n'est relié qu'à un seul compte : ceux qui sont déjà pris ne sont pas proposés
const employesProposes = computed(() => {
    const pris = new Set(utilisateurs.value.filter((u) => u.idUtilisateur !== saisie.id && u.employe).map((u) => u.employe.idEmploye));
    return employes.value
        .filter((e) => !pris.has(e.idEmploye))
        .map((e) => ({ id: e.idEmploye, libelle: [nomEmploye(e), e.poste, e.agence?.nomAgence].filter(Boolean).join(' · ') }))
        .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'));
});

const creation = computed(() => saisie.id === null);
const moiMeme = computed(() => saisie.id !== null && saisie.id === session.profil?.id);
const octroiImpossible = computed(() => rolesProposes.value.find((r) => r.id === saisie.idRole)?.nom === 'ROLE_ENGAGEMENTS' && !saisie.idEmploye);

async function charger() {
    chargement.value = true;
    erreurChargement.value = '';
    try {
        const [u, r, e] = await Promise.all([http.get('/utilisateurs'), http.get('/roles'), http.get('/employes')]);
        utilisateurs.value = u.data.sort((a, b) => a.nomUtilisateur.localeCompare(b.nomUtilisateur, 'fr'));
        roles.value = r.data;
        employes.value = e.data;
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        erreurChargement.value = erreur.message;
    } finally {
        chargement.value = false;
    }
}

function ouvrir(utilisateur) {
    vider();
    Object.assign(saisie, {
        id: utilisateur?.idUtilisateur ?? null,
        nom: utilisateur?.nomUtilisateur ?? '',
        email: utilisateur?.email ?? '',
        motDePasse: '',
        idRole: utilisateur?.role?.idRole ?? null,
        idEmploye: utilisateur?.employe?.idEmploye ?? null,
        actif: utilisateur ? estActif(utilisateur) : true,
        dateCreation: utilisateur?.dateCreation ?? null
    });
    ouvert.value = true;
}

async function enregistrer() {
    vider();
    if (!saisie.nom.trim()) {
        erreurs.nomUtilisateur = 'Le nom d’utilisateur est obligatoire.';
    }
    if (!saisie.email.trim()) {
        erreurs.email = 'L’adresse e-mail est obligatoire : elle sert à se connecter.';
    }
    if (!saisie.idRole) {
        erreurs.role = 'Choisissez un rôle.';
    }
    if (creation.value && !saisie.motDePasse) {
        erreurs.motDePasseHache = 'Le mot de passe est obligatoire.';
    }
    if (Object.keys(erreurs).length > 0) {
        return;
    }
    const corps = {
        nomUtilisateur: saisie.nom.trim(),
        email: saisie.email.trim(),
        statut: saisie.actif ? ACTIF : INACTIF,
        dateCreation: saisie.dateCreation,
        role: { idRole: saisie.idRole },
        employe: saisie.idEmploye ? { idEmploye: saisie.idEmploye } : null,
        // Envoyé en clair sur la connexion, haché par le serveur ; vide, le mot de passe ne change pas
        ...(saisie.motDePasse ? { motDePasseHache: saisie.motDePasse } : {})
    };
    const cree = creation.value;
    const reussi = await envoyer(() => (cree ? http.post('/utilisateurs', corps) : http.put(`/utilisateurs/${saisie.id}`, corps)));
    if (reussi) {
        ouvert.value = false;
        toast.add({ severity: 'success', summary: cree ? 'Compte créé' : 'Compte modifié', detail: corps.nomUtilisateur, life: 4000 });
        if (moiMeme.value) {
            await rechargerProfil();
        }
        await charger();
    }
}

onMounted(charger);
</script>

<template>
    <div class="flex flex-col gap-6">
        <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="flex flex-col gap-1">
                <h2>Comptes du personnel</h2>
                <p class="text-muted-color">Comptes de connexion, rôles et employés rattachés.</p>
            </div>
            <Button label="Nouveau compte" icon="pi pi-plus" :disabled="chargement || !!erreurChargement" @click="ouvrir(null)" />
        </div>

        <Message v-if="erreurChargement" severity="error" icon="pi pi-exclamation-circle">
            {{ erreurChargement }}
            <Button label="Réessayer" link class="ml-2 p-0" @click="charger" />
        </Message>

        <!-- Grand écran : tableau. La classe « hidden » est sur un cadre : le style de DataTable l'emporterait sur elle -->
        <div v-else class="hidden md:block">
            <DataTable :value="utilisateurs" data-key="idUtilisateur" :loading="chargement" sort-field="nomUtilisateur" :sort-order="1" striped-rows>
                <template #empty>Aucun compte.</template>
                <Column field="nomUtilisateur" header="Nom" sortable>
                    <template #body="{ data }">
                        <span class="inline-flex flex-wrap items-center gap-2">
                            <span class="font-medium">{{ data.nomUtilisateur }}</span>
                            <Tag v-if="estMoi(data)" severity="secondary" value="Vous" />
                        </span>
                    </template>
                </Column>
                <Column field="email" header="Adresse e-mail" sortable />
                <Column field="role.nomRole" header="Rôle" sortable>
                    <template #body="{ data }">{{ libelleRole(data.role?.nomRole) }}</template>
                </Column>
                <Column header="Employé">
                    <template #body="{ data }">
                        <template v-if="data.employe">{{ nomEmploye(data.employe) }}</template>
                        <span v-else class="text-muted-color">—</span>
                    </template>
                </Column>
                <Column field="statut" header="Statut" sortable>
                    <template #body="{ data }"><Tag :severity="estActif(data) ? 'success' : 'secondary'" :value="estActif(data) ? 'Actif' : 'Désactivé'" /></template>
                </Column>
                <Column field="dateCreation" header="Créé le" sortable>
                    <template #body="{ data }">{{ date(data.dateCreation) }}</template>
                </Column>
                <Column header="Actions" class="w-px whitespace-nowrap">
                    <template #body="{ data }">
                        <Button v-if="!estTechnique(data)" icon="pi pi-pencil" text rounded :aria-label="`Modifier ${data.nomUtilisateur}`" @click="ouvrir(data)" />
                    </template>
                </Column>
            </DataTable>
        </div>

        <!-- Téléphone : une carte par compte -->
        <ul v-if="!erreurChargement" class="md:hidden flex flex-col gap-3 m-0 p-0 list-none">
            <li v-if="chargement" class="text-muted-color">Chargement…</li>
            <li v-for="u in utilisateurs" :key="u.idUtilisateur" class="border border-surface rounded-lg p-4">
                <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                        <div class="font-semibold">{{ u.nomUtilisateur }} <Tag v-if="estMoi(u)" severity="secondary" value="Vous" /></div>
                        <div class="text-muted-color text-sm break-all">{{ u.email }}</div>
                    </div>
                    <Button v-if="!estTechnique(u)" icon="pi pi-pencil" text rounded :aria-label="`Modifier ${u.nomUtilisateur}`" @click="ouvrir(u)" />
                </div>
                <div class="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <Tag :severity="estActif(u) ? 'success' : 'secondary'" :value="estActif(u) ? 'Actif' : 'Désactivé'" />
                    <span>{{ libelleRole(u.role?.nomRole) }}</span>
                    <span v-if="u.employe" class="text-muted-color">· {{ nomEmploye(u.employe) }}</span>
                </div>
            </li>
        </ul>

        <Dialog v-model:visible="ouvert" modal :header="creation ? 'Nouveau compte' : 'Modifier le compte'" class="w-full max-w-xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
            <form id="formulaire-utilisateur" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="enregistrer">
                <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
                <Champ id="nom" libelle="Nom d’utilisateur" :erreur="erreurs.nomUtilisateur" obligatoire>
                    <InputText id="nom" v-model="saisie.nom" maxlength="50" autocomplete="off" autofocus :invalid="!!erreurs.nomUtilisateur" fluid />
                </Champ>
                <Champ id="email-compte" libelle="Adresse e-mail" :erreur="erreurs.email" obligatoire>
                    <InputText id="email-compte" v-model="saisie.email" type="email" autocomplete="off" :invalid="!!erreurs.email" fluid />
                </Champ>
                <Champ id="role" libelle="Rôle" :erreur="erreurs.role" :aide="moiMeme ? 'Vous ne pouvez pas changer votre propre rôle.' : ''" obligatoire>
                    <Select v-model="saisie.idRole" label-id="role" aria-labelledby="role-libelle" :options="rolesProposes" option-label="libelle" option-value="id" placeholder="Choisir un rôle" :disabled="moiMeme" :invalid="!!erreurs.role" fluid />
                </Champ>
                <Champ id="employe" libelle="Employé" :erreur="erreurs.employe" aide="La personne qui utilise ce compte. Facultatif, sauf pour accorder des prêts et relancer les impayés.">
                    <Select
                        v-model="saisie.idEmploye"
                        label-id="employe"
                        aria-labelledby="employe-libelle"
                        :options="employesProposes"
                        option-label="libelle"
                        option-value="id"
                        placeholder="Aucun"
                        show-clear
                        filter
                        :invalid="!!erreurs.employe"
                        fluid
                    />
                </Champ>
                <Message v-if="octroiImpossible" severity="warn" icon="pi pi-exclamation-triangle">Sans employé, ce compte ne pourra ni accorder de prêt ni relancer d’impayé.</Message>
                <Champ id="mot-de-passe-compte" libelle="Mot de passe" :erreur="erreurs.motDePasseHache" :aide="creation ? 'Au moins 8 caractères, dont une lettre et un chiffre.' : 'Laissez vide pour ne pas le changer.'" :obligatoire="creation">
                    <Password input-id="mot-de-passe-compte" v-model="saisie.motDePasse" :feedback="false" toggle-mask :invalid="!!erreurs.motDePasseHache" :input-props="{ autocomplete: 'new-password' }" fluid />
                </Champ>
                <div class="flex items-center gap-3">
                    <ToggleSwitch v-model="saisie.actif" input-id="actif" :disabled="moiMeme" />
                    <label for="actif">Compte actif</label>
                    <small v-if="moiMeme" class="champ-aide">Vous ne pouvez pas désactiver votre propre compte.</small>
                </div>
            </form>
            <template #footer>
                <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="ouvert = false" />
                <Button type="submit" form="formulaire-utilisateur" :label="creation ? 'Créer le compte' : 'Enregistrer'" icon="pi pi-check" :loading="occupe" />
            </template>
        </Dialog>
    </div>
</template>
