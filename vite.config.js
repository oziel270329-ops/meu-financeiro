import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base path "/" porque agora o site é hospedado no Cloudflare Pages, na raiz
// do domínio (ex: meu-financeiro.pages.dev) — diferente do GitHub Pages,
// que precisava do subcaminho "/meu-financeiro/".
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: {
    outDir: 'dist',
  },
});
