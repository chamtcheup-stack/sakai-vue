<script setup>
import Champ from '@/components/Champ.vue';
import { ErreurApi } from '@/service/erreurs';
import { useFormulaire } from '@/service/formulaire';
import { http } from '@/service/http';
import { peut } from '@/service/session';
import { computed, reactive, ref, watch } from 'vue';

/**
 * Inscription d'un client (POST /api/clients) ou modification de sa fiche (PUT /api/clients/{id}), par le Secrétariat.
 * L'agence est obligatoire ; le conseiller ne l'est pas. Le numéro de pièce d'identité n'est jamais renvoyé par le
 * serveur : il n'est envoyé que s'il est saisi. Une entreprise a une raison sociale et une date de création.
 */
const props = defineProps({ client: { type: Object, default: null } });
const visible = defineModel('visible', { type: Boolean, default: false });
const emit = defineEmits(['enregistre']);

const { occupe, erreurs, message, envoyer, vider, suivre } = useFormulaire();
const TYPES = ['Particulier', 'Entreprise'];
const aujourdhui = new Date().toISOString().slice(0, 10);

const saisie = reactive({
    typeClient: 'Particulier',
    nom: '',
    prenom: '',
    dateNaissanceCreation: '',
    piece: '',
    email: '',
    telephone: '',
    adresse: '',
    ville: '',
    idAgence: null,
    idConseiller: null,
    revenuMensuel: null,
    chargesMensuelles: null
});
suivre(saisie, {
    nom: 'nom',
    prenom: 'prenom',
    dateNaissanceCreation: 'dateNaissanceCreation',
    piece: 'numeroPieceIdentite',
    email: 'email',
    telephone: 'telephone',
    adresse: 'adresse',
    ville: 'ville',
    idAgence: 'agence',
    idConseiller: 'conseiller',
    revenuMensuel: 'revenuMensuel',
    chargesMensuelles: 'chargesMensuelles'
});

const agences = ref([]);
const employes = ref([]);
const erreurListes = ref('');

const creation = computed(() => !props.client);
const entreprise = computed(() => saisie.typeClient === 'Entreprise');
const avecRevenus = computed(() => peut('CONSULTER_REVENUS'));

const parLibelle = (a, b) => a.libelle.localeCompare(b.libelle, 'fr');
const agencesProposees = computed(() => agences.value.map((a) => ({ id: a.idAgence, libelle: [a.nomAgence, a.ville].filter(Boolean).join(' · ') })).sort(parLibelle));
const conseillersProposes = computed(() => employes.value.map((e) => ({ id: e.idEmploye, libelle: [[e.nom, e.prenom].filter(Boolean).join(' '), e.poste, e.agence?.nomAgence].filter(Boolean).join(' · ') })).sort(parLibelle));

async function chargerListes() {
    erreurListes.value = '';
    try {
        const [a, e] = await Promise.all([http.get('/agences'), http.get('/employes')]);
        agences.value = a.data;
        employes.value = e.data;
    } catch (erreur) {
        if (!(erreur instanceof ErreurApi)) {
            throw erreur;
        }
        erreurListes.value = `Agences et conseillers : ${erreur.message}`;
    }
}

function remplir() {
    const c = props.client;
    Object.assign(saisie, {
        typeClient: (c?.typeClient ?? '').toLowerCase() === 'entreprise' ? 'Entreprise' : 'Particulier',
        nom: c?.nom ?? '',
        prenom: c?.prenom ?? '',
        dateNaissanceCreation: c?.dateNaissanceCreation ?? '',
        piece: '',
        email: c?.email ?? '',
        telephone: c?.telephone ?? '',
        adresse: c?.adresse ?? '',
        ville: c?.ville ?? '',
        idAgence: c?.idAgence ?? null,
        idConseiller: c?.idConseiller ?? null,
        revenuMensuel: c?.revenuMensuel ?? null,
        chargesMensuelles: c?.chargesMensuelles ?? null
    });
    vider();
}

// À chaque ouverture : la fiche du client (ou un formulaire vide), et les listes à jour
watch(
    visible,
    (ouvert) => {
        if (ouvert) {
            remplir();
            chargerListes();
        }
    },
    { immediate: true }
);

const texte = (valeur) => (valeur ?? '').trim();
const ouNull = (valeur) => texte(valeur) || null;

async function enregistrer() {
    vider();
    if (!texte(saisie.nom)) {
        erreurs.nom = entreprise.value ? 'La raison sociale est obligatoire.' : 'Le nom est obligatoire.';
    }
    if (!entreprise.value && !texte(saisie.prenom)) {
        erreurs.prenom = 'Le prénom est obligatoire.';
    }
    if (!saisie.idAgence) {
        erreurs.agence = 'Choisissez l’agence du client.';
    }
    if (Object.keys(erreurs).length > 0) {
        return;
    }
    const corps = {
        typeClient: saisie.typeClient,
        nom: texte(saisie.nom),
        // Vide pour une entreprise : une fiche passée de particulier à entreprise ne garde pas l'ancien prénom
        prenom: entreprise.value ? '' : texte(saisie.prenom),
        dateNaissanceCreation: saisie.dateNaissanceCreation || null,
        email: ouNull(saisie.email),
        telephone: ouNull(saisie.telephone),
        adresse: ouNull(saisie.adresse),
        ville: ouNull(saisie.ville),
        agence: { idAgence: saisie.idAgence },
        conseiller: saisie.idConseiller ? { idEmploye: saisie.idConseiller } : null,
        ...(avecRevenus.value ? { revenuMensuel: saisie.revenuMensuel, chargesMensuelles: saisie.chargesMensuelles } : {}),
        ...(texte(saisie.piece) ? { numeroPieceIdentite: texte(saisie.piece) } : {})
    };
    let enregistre = null;
    const reussi = await envoyer(async () => {
        const reponse = creation.value ? await http.post('/clients', corps) : await http.put(`/clients/${props.client.idClient}`, corps);
        enregistre = reponse.data;
    });
    if (reussi) {
        visible.value = false;
        emit('enregistre', enregistre);
    }
}
</script>

<template>
    <Dialog v-model:visible="visible" modal :header="creation ? 'Inscrire un client' : 'Modifier la fiche'" class="w-full max-w-3xl mx-4" :closable="!occupe" :close-on-escape="!occupe">
        <form id="formulaire-client" class="flex flex-col gap-5 pt-1" novalidate @submit.prevent="enregistrer">
            <Message v-if="message" severity="error" icon="pi pi-exclamation-circle">{{ message }}</Message>
            <Message v-if="erreurListes" severity="warn" icon="pi pi-exclamation-triangle">
                {{ erreurListes }}
                <Button label="Réessayer" link class="ml-2 p-0" @click="chargerListes" />
            </Message>

            <Champ id="type-client" libelle="Type de client">
                <SelectButton v-model="saisie.typeClient" :options="TYPES" :allow-empty="false" aria-labelledby="type-client-libelle" />
            </Champ>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Champ id="nom-client" :libelle="entreprise ? 'Raison sociale' : 'Nom'" :erreur="erreurs.nom" obligatoire>
                    <InputText id="nom-client" v-model="saisie.nom" maxlength="100" autocomplete="off" :invalid="!!erreurs.nom" fluid />
                </Champ>
                <Champ v-if="!entreprise" id="prenom-client" libelle="Prénom" :erreur="erreurs.prenom" obligatoire>
                    <InputText id="prenom-client" v-model="saisie.prenom" maxlength="100" autocomplete="off" :invalid="!!erreurs.prenom" fluid />
                </Champ>
                <Champ id="naissance-client" :libelle="entreprise ? 'Date de création' : 'Date de naissance'" :erreur="erreurs.dateNaissanceCreation">
                    <InputText id="naissance-client" v-model="saisie.dateNaissanceCreation" type="date" :max="aujourdhui" :invalid="!!erreurs.dateNaissanceCreation" fluid />
                </Champ>
                <Champ id="piece-client" libelle="Pièce d’identité" :erreur="erreurs.numeroPieceIdentite" :aide="creation ? 'Numéro de la CNI, du passeport ou du registre de commerce.' : 'Jamais affiché : laissez vide pour le garder.'">
                    <InputText id="piece-client" v-model="saisie.piece" maxlength="50" autocomplete="off" :invalid="!!erreurs.numeroPieceIdentite" fluid />
                </Champ>
                <Champ id="email-client" libelle="Adresse e-mail" :erreur="erreurs.email" aide="Elle sert au client pour se connecter à son espace.">
                    <InputText id="email-client" v-model="saisie.email" type="email" autocomplete="off" :invalid="!!erreurs.email" fluid />
                </Champ>
                <Champ id="telephone-client" libelle="Téléphone" :erreur="erreurs.telephone">
                    <InputText id="telephone-client" v-model="saisie.telephone" type="tel" autocomplete="off" :invalid="!!erreurs.telephone" fluid />
                </Champ>
                <Champ id="adresse-client" libelle="Adresse" :erreur="erreurs.adresse">
                    <InputText id="adresse-client" v-model="saisie.adresse" autocomplete="off" :invalid="!!erreurs.adresse" fluid />
                </Champ>
                <Champ id="ville-client" libelle="Ville" :erreur="erreurs.ville">
                    <InputText id="ville-client" v-model="saisie.ville" autocomplete="off" :invalid="!!erreurs.ville" fluid />
                </Champ>
                <Champ id="agence-client" libelle="Agence" :erreur="erreurs.agence" obligatoire>
                    <Select
                        v-model="saisie.idAgence"
                        label-id="agence-client"
                        aria-labelledby="agence-client-libelle"
                        :options="agencesProposees"
                        option-label="libelle"
                        option-value="id"
                        placeholder="Choisir une agence"
                        :invalid="!!erreurs.agence"
                        fluid
                    />
                </Champ>
                <Champ id="conseiller-client" libelle="Conseiller" :erreur="erreurs.conseiller" aide="Facultatif.">
                    <Select
                        v-model="saisie.idConseiller"
                        label-id="conseiller-client"
                        aria-labelledby="conseiller-client-libelle"
                        :options="conseillersProposes"
                        option-label="libelle"
                        option-value="id"
                        placeholder="Aucun"
                        show-clear
                        filter
                        :invalid="!!erreurs.conseiller"
                        fluid
                    />
                </Champ>
                <template v-if="avecRevenus">
                    <Champ id="revenu-client" :libelle="entreprise ? 'Chiffre d’affaires mensuel' : 'Revenu mensuel'" :erreur="erreurs.revenuMensuel">
                        <InputNumber v-model="saisie.revenuMensuel" input-id="revenu-client" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.revenuMensuel" fluid />
                    </Champ>
                    <Champ id="charges-client" libelle="Charges mensuelles" :erreur="erreurs.chargesMensuelles">
                        <InputNumber v-model="saisie.chargesMensuelles" input-id="charges-client" :min="0" :max-fraction-digits="0" locale="fr-FR" suffix=" FCFA" :invalid="!!erreurs.chargesMensuelles" fluid />
                    </Champ>
                </template>
            </div>
        </form>
        <template #footer>
            <Button label="Annuler" text severity="secondary" :disabled="occupe" @click="visible = false" />
            <Button type="submit" form="formulaire-client" :label="creation ? 'Inscrire le client' : 'Enregistrer'" icon="pi pi-check" :loading="occupe" />
        </template>
    </Dialog>
</template>
