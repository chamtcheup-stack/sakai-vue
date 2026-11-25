<template>
    <section class="card flex flex-col items-center text-center gap-4 py-16">
        <i class="pi pi-lock grande-icone text-primary" aria-hidden="true"></i>
        <h1>Accès refusé</h1>
        <p class="text-muted-color max-w-prose">Votre rôle ne donne pas accès à cette page. Si vous en avez besoin, adressez-vous à l’administrateur.</p>
        <Button as="router-link" to="/" label="Retour à l’accueil" icon="pi pi-home" />
    </section>
</template>
