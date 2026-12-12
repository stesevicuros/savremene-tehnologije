// Pravi public/app.js iz React izvornog koda u src/.   Pokretanje:  npm run napravi
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const ovdje = fileURLToPath(new URL('.', import.meta.url));

await build({
  absWorkingDir: ovdje,
  entryPoints: ['src/main.jsx'],
  outfile: '../public/app.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'none',
  logLevel: 'info',
});
