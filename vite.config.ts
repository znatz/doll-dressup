import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
// Relative base works under any https://<user>.github.io/<repo>/ path.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('index.html', import.meta.url)),
        kisekae: fileURLToPath(new URL('kisekae.html', import.meta.url)),
      },
    },
  },
});
