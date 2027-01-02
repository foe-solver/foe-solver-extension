// The browser extension's package (tools/build-extension.sh): extension/ with what it takes of the site's page — the plan's
// drawing, the languages, the fonts — each script made one file of its imports, without the code nobody calls.
//
//   target/extension/                  to load into Chrome as it is; its id is the one of the manifest's key
//   target/foe-solver-extension.zip    for the store, which refuses a manifest with a key and gives an id of its own
//
// --local: target/extension/ alone, for the server at LOCAL: its address in the code and among the manifest's. Never in the zip.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';
import { SITE } from '../../extension/config.js';
import { FONTS } from '../../extension/fonts.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FROM = path.join(ROOT, 'extension');
const WEB = path.join(ROOT, 'server/web');
export const LOCAL = 'http://localhost:8088';
/** The scripts Chrome runs; the rest are their parts. */
const SCRIPTS = ['background', 'filter', 'page', 'relay', 'window', 'popup'];
const COPIED = ['popup.html', 'popup.css', 'look.css', 'icons', '_locales'];

/** Every file of the zip is of this moment: the same sources give the same zip. */
const MADE = new Date('2020-01-01T00:00:00Z');
/** Copies a file or a folder without what a file manager leaves in it (`.DS_Store`). */
const copy = (from, to) => fs.cpSync(from, to, { recursive: true, filter: file => !path.basename(file).startsWith('.') });

/** The page's messages the window and the menu show: the plan's, those the server sends with the view, the languages' names. */
const TAKEN = /^(building-.+|plan-.+|lang-name-.+|extension-(step|wait|points|strategy)-.+|extension-(harvest-over|qa-city|qa-city-begun|qa-city-stands|strayed|failed|closed)|strategy-(new|player|own))$/;

/** A dictionary's messages as [key, its text]. */
const messages = text => [...text.matchAll(/^([a-zA-Z][\w-]*) *=.*(?:\n(?:[ \t}].*|(?=\n)))*/gm)].map(([message, key]) => [key, message]);

const read = (dir, language) => messages(fs.readFileSync(path.join(dir, 'locales', `${language}.ftl`), 'utf8'));
const text = list => list.map(([, message]) => `${message.trimEnd()}\n`).join('');
/** What the extension takes of the page's dictionary. */
export const taken = language => text(read(WEB, language).filter(([key]) => TAKEN.test(key)));
/** The extension's dictionary: its own and what it takes of the page's. */
export const dictionary = language => text(read(FROM, language)) + taken(language);

/** What an import that is no script gives: a dictionary (`.ftl`), a sheet (`.css`), a picture (`.webp`) as an address of itself. */
export function textOf(file) {
  if (file.endsWith('.ftl')) return dictionary(path.basename(file, '.ftl'));
  return file.endsWith('.webp') ? `data:image/webp;base64,${fs.readFileSync(file, 'base64')}` : fs.readFileSync(file, 'utf8');
}

const texts = site => ({
  name: 'texts',
  setup(builder) {
    builder.onLoad({ filter: /\.(ftl|css|webp)$/ }, ({ path: file }) => ({ contents: textOf(file), loader: 'text' }));
    builder.onLoad({ filter: /[\\/]extension[\\/]config\.js$/ }, ({ path: file }) => ({ contents: fs.readFileSync(file, 'utf8').replace(SITE, site) }));
  },
});

/** Puts the unpacked extension into `out`, which it empties first; `site`: the server's address. */
export async function build(out, site = SITE) {
  fs.rmSync(out, { recursive: true, force: true });
  await bundle({
    entryPoints: SCRIPTS.map(name => path.join(FROM, `${name}.js`)), outdir: out, bundle: true, format: 'iife', target: 'chrome116',
    charset: 'utf8', legalComments: 'none', logLevel: 'warning', plugins: [texts(site)],
  });
  for (const name of COPIED) copy(path.join(FROM, name), path.join(out, name));
  for (const file of [...FONTS.map(f => f.file), 'fonts/OFL-golos-text.txt', 'fonts/OFL-unbounded.txt']) copy(path.join(WEB, file), path.join(out, file));
  copy(path.join(WEB, 'vendor/fluent/LICENSE.txt'), path.join(out, 'fluent-LICENSE.txt'));
  const manifest = JSON.parse(fs.readFileSync(path.join(FROM, 'manifest.json'), 'utf8'));
  if (site !== SITE) for (const list of [manifest.host_permissions, manifest.externally_connectable.matches]) list.push(`${site}/*`);
  write(out, manifest);
  return manifest;
}

const write = (dir, manifest) => fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

/** The zip for the store of the unpacked extension in `dir`. */
function pack(dir, manifest, zip) {
  const store = `${dir}-store`;
  copy(dir, store);
  write(store, { ...manifest, key: undefined });
  const files = fs.readdirSync(store, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
    .map(entry => path.relative(store, path.join(entry.parentPath, entry.name))).sort();
  for (const file of files) {
    fs.chmodSync(path.join(store, file), 0o644);
    fs.utimesSync(path.join(store, file), MADE, MADE);
  }
  fs.rmSync(zip, { force: true });
  // The zip keeps the time of the zone it is made in.
  execFileSync('zip', ['-q', '-X', zip, ...files], { cwd: store, env: { ...process.env, TZ: 'UTC' } });
  fs.rmSync(store, { recursive: true });
}

/** The command. */
export async function main(args, target = path.join(ROOT, 'target'), out = console) {
  const unknown = args.find(arg => arg !== '--local');
  if (unknown) throw new Error(`unknown argument: ${unknown}`);
  const dir = path.join(target, 'extension');
  const zip = path.join(target, 'foe-solver-extension.zip');
  if (args.includes('--local')) {
    await build(dir, LOCAL);
    out.log(`${dir}: for ${LOCAL}, not for the store`);
    return;
  }
  const manifest = await build(dir);
  pack(dir, manifest, zip);
  out.log(`${dir}\n${zip}: ${manifest.version}, ${Math.round(fs.statSync(zip).size / 1024)} KB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
