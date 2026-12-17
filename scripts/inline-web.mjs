import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

// Inlines the built JS and CSS into index.html, so the app ships as one file a
// WebView can open from file:///android_asset/www/ with no CORS involved.
//
// Replacements go through functions: a string replacement would let `$&`, `$'`
// and friends inside the minified bundle expand into the matched tag and corrupt
// the script.

const distDir = path.resolve('dist');
const assetsDir = path.join(distDir, 'assets');
const indexPath = path.join(distDir, 'index.html');

const assets = await readdir(assetsDir);
const cssFile = assets.find((name) => name.endsWith('.css'));
const jsFile = assets.find((name) => name.endsWith('.js'));
if (!cssFile || !jsFile) {
  throw new Error(`expected one css and one js in ${assetsDir}, found ${assets.length} files`);
}

const css = await readFile(path.join(assetsDir, cssFile), 'utf8');
const js = await readFile(path.join(assetsDir, jsFile), 'utf8');
const html = await readFile(indexPath, 'utf8');

const output = html
  .replace(/<link rel="stylesheet"[^>]*>/i, () => `<style>\n${css}\n</style>`)
  .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/i, () => `<script type="module">\n${js}\n</script>`);

const broken =
  !output.includes(js) ||
  !output.includes(css) ||
  /<script[^>]*src=/.test(output) ||
  /<link[^>]*stylesheet/.test(output);

await writeFile(indexPath, output, 'utf8');
console.log(`inlined ${cssFile} + ${jsFile} -> ${(output.length / 1024).toFixed(0)} kB ${broken ? '— BROKEN' : '— ok'}`);
if (broken) process.exitCode = 1;
