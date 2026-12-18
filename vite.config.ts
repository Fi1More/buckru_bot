import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  base: process.env.CF_PAGES ? '/' : '/buckru_bot/',
  plugins: [react()],
  server: { port: 5173, host: true },
  build: { outDir: 'dist' }
});
