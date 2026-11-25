<template>
    <section class="card flex flex-col items-center text-center gap-4 py-16">
        <i class="pi pi-compass grande-icone text-primary" aria-hidden="true"></i>
        <h1>Page introuvable</h1>
        <p class="text-muted-color max-w-prose">L’adresse demandée ne correspond à aucune page.</p>
        <Button as="router-link" to="/" label="Retour à l’accueil" icon="pi pi-home" />
    </section>
</template>
