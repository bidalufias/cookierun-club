import { defineConfig } from 'vite';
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
