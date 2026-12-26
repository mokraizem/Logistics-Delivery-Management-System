import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    // What Vite keeps back anyway, and the passwords of the demo accounts.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', 'accounts.txt'] },
    proxy: {
      // The last slash keeps our own file web/api.ts out of it.
      '/api/': process.env.API_URL ?? 'http://api:3000',
    },
  },
  build: { outDir: '../dist', emptyOutDir: true },
});
