<script setup>
import { useRoute } from 'vue-router';

const route = useRoute();
</script>

<template>
    <section class="card flex flex-col items-center text-center gap-4 py-16">
        <i :class="route.meta.page?.icone" class="grande-icone text-primary" aria-hidden="true"></i>
        <h1>{{ route.meta.titre }}</h1>
        <p class="text-muted-color max-w-prose">{{ route.meta.page?.resume }} Cette page sera écrite à l’étape {{ route.meta.page?.etape }}.</p>
    </section>
</template>
