import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Installable web app (REQ-014). Icons are generated from docs/brand/icon.svg by
// `npm run icons` and committed under public/icons.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png'],
      manifest: {
        name: 'WasserLaps',
        short_name: 'WasserLaps',
        description: 'Swim. Analyze. Improve.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#04182A',
        theme_color: '#04182A',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
