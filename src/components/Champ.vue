<script setup>
// Un champ de formulaire : étiquette, saisie (slot), aide, et l'erreur donnée par le serveur ou le contrôle local
defineProps({
    id: { type: String, required: true },
    libelle: { type: String, required: true },
    erreur: { type: String, default: '' },
    aide: { type: String, default: '' },
    obligatoire: { type: Boolean, default: false }
});
</script>

<template>
    <div class="flex flex-col gap-2">
        <label :id="`${id}-libelle`" :for="id" class="font-medium"> {{ libelle }}<span v-if="obligatoire" class="text-primary" aria-hidden="true"> *</span> </label>
        <slot />
        <small v-if="erreur" :id="`${id}-erreur`" class="champ-erreur" role="alert"><i class="pi pi-exclamation-circle" aria-hidden="true" /> {{ erreur }}</small>
        <small v-else-if="aide" :id="`${id}-aide`" class="champ-aide">{{ aide }}</small>
    </div>
</template>
