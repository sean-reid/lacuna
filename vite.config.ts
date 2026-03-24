import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  // For GitHub Pages: set VITE_BASE_PATH in the deploy workflow
  // e.g., /lacuna/ for github.com/user/lacuna
  // Defaults to / for local dev
  base: process.env.VITE_BASE_PATH || '/',
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
