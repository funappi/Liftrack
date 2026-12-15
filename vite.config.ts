import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

/**
 * Politique de contenu (CSP) ajoutée au seul build de production : le serveur de développement a besoin de scripts en ligne.
 * Volontairement minimale : pas de default-src ni de connect-src (worker-src blob: : canvas-confetti crée son worker à partir d'un blob).
 */
const CSP = "script-src 'self'; object-src 'none'; base-uri 'self'; worker-src 'self' blob:"
const cspPlugin = (): Plugin => ({
  name: 'csp-production',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
})

export default defineConfig(({command}) => ({
  // Served from https://funappi.github.io/Liftrack/ (GitHub Pages project site)
  base: '/Liftrack/',
  plugins: [
    react(),
    tailwindcss(),
    ...(command === 'build' ? [cspPlugin()] : []),
    VitePWA({
      // Custom service worker (src/sw.ts): workbox precache + daily notifications
      // (Periodic Background Sync, notification click)
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg', 'img/*.jpg'],
      manifest: {
        name: 'VOLT Athlete',
        short_name: 'VOLT',
        description: 'Suivi de musculation : séances, planning, progression et composition corporelle.',
        lang: 'fr',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#090909',
        background_color: '#090909',
        start_url: '/Liftrack/',
        scope: '/Liftrack/',
        icons: [
          {src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png'},
          {src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png'},
          {src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png'},
          {src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,woff2,png,jpg,svg,ico}'],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
}));
