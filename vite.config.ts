import { defineConfig } from 'vite';
import { copyFileSync } from 'node:fs';

// The static guide works without a JS bundle. Reuse the same source files
// as the game in dev, in tests and in production.
const font = 'barlow-condensed-latin-800-italic.woff2';
copyFileSync('node_modules/@fontsource/barlow-condensed/files/' + font, 'public/guide/' + font);
copyFileSync('src/assets/starters-faces.webp', 'public/guide/starters-faces.webp');

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    // Cache the street renderer independently when runner art changes.
    rolldownOptions: {
      output: {codeSplitting: {groups: [{name:'three',test:/node_modules\/three\//}]}}
    }
  }
});
