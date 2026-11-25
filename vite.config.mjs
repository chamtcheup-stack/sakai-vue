import { fileURLToPath, URL } from 'node:url';

import { PrimeVueResolver } from '@primevue/auto-import-resolver';
import tailwindcss from '@tailwindcss/vite';
import vue from '@vitejs/plugin-vue';
import Components from 'unplugin-vue-components/vite';
import { defineConfig } from 'vite';

// Adresse du backend pendant le développement : http://localhost:8080 par défaut, ou la variable SCE_BACKEND
const backend = process.env.SCE_BACKEND || 'http://localhost:8080';

// https://vitejs.dev/config/
export default defineConfig({
    optimizeDeps: {
        noDiscovery: true
    },
    plugins: [
        vue(),
        tailwindcss(),
        Components({
            resolvers: [PrimeVueResolver()]
        })
    ],
    resolve: {
        alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url))
        }
    },
    css: {
        preprocessorOptions: {
            scss: {
                api: 'modern-compiler'
            }
        }
    },
    server: {
        // Le navigateur appelle /api sur le serveur de Vite, qui transmet au backend : pas de CORS en développement ; ws : le temps réel aussi
        proxy: {
            '/api': { target: backend, changeOrigin: true, ws: true }
        }
    },
    test: {
        environment: 'jsdom',
        include: ['src/**/*.spec.js'],
        setupFiles: ['src/essais/preparation.js']
    }
});
