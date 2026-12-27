import { defineConfig } from 'vite';

// Public address of the site, used for link previews and search engines.
process.env.VITE_SITE_URL ??= 'https://jayveersinh-raj.github.io/';

// Relative base: the same build works at user.github.io/ and user.github.io/repo/
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 2048, chunkSizeWarningLimit: 900 },
});
