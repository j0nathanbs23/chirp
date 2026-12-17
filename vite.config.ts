import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` + a single self-contained bundle is what lets the same build run
// from a Vite dev server in a browser and from `file:///android_asset/www/`
// inside the Android WebView.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3001,
    strictPort: true,
  },
  build: {
    target: 'es2020',
    // One CSS file is what the inliner expects.
    cssCodeSplit: false,
  },
});
