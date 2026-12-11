import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// Relative URLs work at the site root, in GitHub Pages subdirectories and in Capacitor.
export default defineConfig({ plugins: [react()], base: './', css: { postcss: { plugins: [] } } });
