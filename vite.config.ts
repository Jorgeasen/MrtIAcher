import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';
import { contentIndexPlugin } from './scripts/lib/contentIndex.ts';

const themeColor = '#123c8c';

export default defineConfig({
  base: '/MrtIAcher/',
  build: {
    rolldownOptions: {
      output: {
        // Vendor chunks (Rolldown's replacement for `manualChunks`): the single entry chunk was
        // >500 kB, mostly react-dom, dexie and zod. All of them are still precached for offline use.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](\.pnpm[\\/])?(react|react-dom|scheduler|react-router)[@\\/]/,
            },
            { name: 'dexie', test: /node_modules[\\/](\.pnpm[\\/])?dexie[@\\/]/ },
            { name: 'zod', test: /node_modules[\\/](\.pnpm[\\/])?zod[@\\/]/ },
            { name: 'i18n', test: /node_modules[\\/](\.pnpm[\\/])?(i18next|react-i18next)[@\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    // `virtual:content-index`: the lists' data; task and deck bodies load on demand.
    contentIndexPlugin(fileURLToPath(new URL('./content', import.meta.url))),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon-180.png'],
      manifest: {
        name: 'MrtIAcher',
        short_name: 'MrtIAcher',
        description: 'EOI Andalucía B1/B2 English exam practice',
        start_url: '/MrtIAcher/',
        scope: '/MrtIAcher/',
        display: 'standalone',
        theme_color: themeColor,
        background_color: '#ffffff',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/content-audio/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'audio',
              expiration: { maxEntries: 200 },
              // <audio> sends Range requests: serve them from the cached full (200) file.
              rangeRequests: true,
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    exclude: [...configDefaults.exclude, 'e2e/**'],
    globals: false,
  },
});
