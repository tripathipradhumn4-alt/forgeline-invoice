// Packs the app into one HTML file that works when double-clicked, with no server.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const bundle = async (entry) => {
  const result = await build({ entryPoints: [at(entry)], bundle: true, minify: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'none' });
  return result.outputFiles[0].text.trim().replaceAll('</script', '<\\/script');
};
const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;

/** Replaces exactly one occurrence, and fails the build if index.html has changed shape. */
function swap(html, find, replacement) {
  if (html.split(find).length !== 2) throw new Error(`Expected exactly one of: ${find}`);
  return html.replace(find, () => replacement);
}

const [script, style] = await Promise.all([bundle('app/main.js'), bundle('app/styles.css')]);
let html = await readFile(at('app/index.html'), 'utf8');
html = swap(html, "script-src 'self'", `script-src ${hash(script)}`);
html = swap(html, "style-src 'self'", `style-src ${hash(style)}`);
html = swap(html, '<link rel="stylesheet" href="styles.css">', `<style>${style}</style>`);
html = swap(html, '<script type="module" src="main.js"></script>', `<script>${script}</script>`);

await mkdir(at('dist'), { recursive: true });
await writeFile(at('dist/index.html'), html);
console.log(`dist/index.html, ${Math.round(Buffer.byteLength(html) / 1024)} KB`);
