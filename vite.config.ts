import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      // The last slash keeps our own file web/api.ts out of it.
      '/api/': process.env.API_URL ?? 'http://api:3000',
    },
  },
  build: { outDir: '../dist', emptyOutDir: true },
});
