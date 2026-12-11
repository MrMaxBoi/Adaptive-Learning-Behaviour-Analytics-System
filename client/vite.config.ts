import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Vite + React. The dev server proxies /api to the local backend, so the client
 * can call relative URLs. The same relative URLs work in the single-host image,
 * where the API serves client/dist. VITE_API_BASE is only for a split
 * deployment (client on Vercel, API elsewhere).
 */
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Split the three heavy, rarely-changing dependencies so the first
        // load is not one 1 MB chunk (S12 in the readiness report).
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          clerk: ['@clerk/react'],
          charts: ['recharts'],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Dev only: let Tailscale names (tailscale serve / MagicDNS) reach the dev server.
    allowedHosts: ['.ts.net'],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
    },
  },
});
