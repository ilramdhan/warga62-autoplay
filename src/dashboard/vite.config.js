// Dashboard runner (React + shadcn/ui). Dibangun oleh scripts/build.js ke dist/dashboard/, disajikan src/runner/dashboard.js.
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': here('./src'), '@core': here('../core') } },
  build: { outDir: here('../../dist/dashboard'), emptyOutDir: true, chunkSizeWarningLimit: 1500 },
  logLevel: 'warn',
});
