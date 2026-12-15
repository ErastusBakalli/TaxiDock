import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => ({
  build: {
    outDir: mode === 'benchmark' ? '.taxidock-bench/dist' : 'dist',
    rollupOptions: {
      input: mode === 'benchmark' ? { app: 'index.html', benchmark: 'benchmark/index.html' } : 'index.html',
    },
  },
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        id: '/', name: 'TaxiDock', short_name: 'TaxiDock',
        description: 'Zero Touch. Full Control.',
        start_url: '/', scope: '/', display: 'standalone',
        background_color: '#0a0e0f', theme_color: '#0a0e0f',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,png,jpg,webp,woff2}'],
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
      },
    }),
  ],
}));
