// The page's languages: the choice, the dictionaries (Fluent: `locales/<lang>.ftl` of each part of the page
// that comes with its own) and `t()`. Every text the page shows comes from here; English is the fallback of a message a
// language lacks (docs/superpowers/specs/2026-12-21-i18n-design.md).
import { FluentBundle, FluentResource } from './vendor/fluent/index.js';
import { emit, restart, waitOut } from './lib.js';

/** The languages the page offers, in the switcher's order (it shows from two on). */
export const LANGS = ['en', 'ru'];
const FALLBACK = 'en';

/** The language: the user's saved one, then this device's, then the browser's first the page has, then English (or
 * the only one the page has). */
export function pickLang({ saved = null, local = null, browser = [] } = {}) {
  const known = l => (l && LANGS.includes(l) ? l : null);
  return known(saved) ?? known(local) ?? browser.map(b => known(String(b).toLowerCase().split('-')[0])).find(Boolean)
    ?? known(FALLBACK) ?? LANGS[0];
}

/** `LOWER(text)` of the dictionaries: a name inside a sentence, its first letter small («Пекарня» → «пекарня»); one
 * whose first two letters are capitals keeps them («QA»). As `lower` of engine/src/msg/ru.rs. */
export function lower(value) {
  const text = String(value ?? '');
  return text.length > 1 && text[1] !== text[1].toLowerCase() ? text : text.charAt(0).toLowerCase() + text.slice(1);
}
/** `WHEN($t)`: a moment (unix seconds) as a date and a time in the page's language. */
const when = ([value]) => new Intl.DateTimeFormat(current, { dateStyle: 'medium', timeStyle: 'short' })
  .format(new Date(Number(value?.valueOf?.() ?? value) * 1000));
const FUNCTIONS = { LOWER: ([value]) => lower(value), WHEN: when };

let current = FALLBACK;
/** The parts' directories whose dictionaries are loaded, in the order they came. */
const bases = [];
/** The dictionaries by language: one bundle each, every part's resource added to it. */
const bundles = new Map();
/** The dictionaries by address: loaded or on their way. */
const loads = new Map();

export const lang = () => current;

/** A dictionary's text, waiting out the server's restart as a read of the API does (`restart`); one the server has not
 * is not asked for again. */
async function read(url) {
  for (let tried = 1; ; tried++) {
    const res = await fetch(url).catch(err => {
      if (tried >= restart.tries) throw err;
      return null;
    });
    if (res?.ok) return res.text();
    if (res && (tried >= restart.tries || ![502, 503, 504].includes(res.status))) throw new Error(`${res.status}`);
    await waitOut();
  }
}

/** The dictionary `<base>locales/<lang>.ftl` into its language's bundle, once; one that fails to load is left out
 * (logged) and asked for again when next needed. */
function load(base, language) {
  const url = `${base}locales/${language}.ftl`;
  if (!loads.has(url)) {
    loads.set(url, read(url).then(text => {
      if (!bundles.has(language)) bundles.set(language, new FluentBundle(language, { useIsolating: false, functions: FUNCTIONS }));
      const errors = bundles.get(language).addResource(new FluentResource(text));
      if (errors.length) console.error(url, errors);
    }).catch(err => {
      loads.delete(url);
      console.error(url, err);
    }));
  }
  return loads.get(url);
}

const languages = () => (current === FALLBACK ? [FALLBACK] : [current, FALLBACK]);

/** Loads a part's dictionaries (the current language and the English fallback) and keeps the part for a change of
 * language. `base`: the part's directory, ending with `/`. */
export async function addDictionary(base) {
  // The full address: one part may be asked for by a path and by an address.
  const b = new URL(base, document.baseURI).href;
  if (!bases.includes(b)) bases.push(b);
  await Promise.all(languages().map(l => load(b, l)));
}

/** Changes to a language whose dictionaries are given as texts (`{ru, en}`): where there is no page to load them from or
 * to translate (the window the extension draws). */
export function useTexts(language, texts) {
  current = language;
  bundles.clear();
  loads.clear();
  for (const [l, text] of Object.entries(texts)) {
    const bundle = new FluentBundle(l, { useIsolating: false, functions: FUNCTIONS });
    bundle.addResource(new FluentResource(text));
    bundles.set(l, bundle);
  }
}

/** The changes of language begun: a change finished after a later one began is dropped. */
let switches = 0;

/** Changes the language: every part's dictionaries in it (a part added meanwhile too), the page's marked texts, and
 * whoever listens to `lang` (`on('lang', …)`) redraws its own. Of two quick changes the last one stays; what the new
 * language could not load is in English. */
export async function useLang(language) {
  const mine = ++switches;
  current = language;
  const loaded = [];
  while (loaded.length < bases.length) {
    const fresh = bases.filter(b => !loaded.includes(b));
    loaded.push(...fresh);
    await Promise.all(fresh.flatMap(b => languages().map(l => load(b, l))));
  }
  if (mine !== switches) return;
  document.documentElement.lang = current;
  translate(document);
  emit('lang', current);
}

/** Whether the current language has the message itself: its dictionary is here. */
export const spoken = key => Boolean(bundles.get(current)?.getMessage(key)?.value);

/** A message in the current language, else in English, else its key. */
export function t(key, args) {
  for (const l of languages()) {
    const bundle = bundles.get(l);
    const message = bundle?.getMessage(key);
    if (message?.value) return bundle.formatPattern(message.value, args, []);
  }
  return key;
}

/** The arguments that are numbers of things, not amounts: as they are, no thousands separator («#1234»). */
const NUMBERS = new Set(['id', 'run']);

/** A message the server or the engine sent, as text: a string as it came (an older server's text, the game's own), a
 * `{key, args}` through `t()` with its message arguments rendered first — a list joined with ', ', the parts of one
 * (`{parts: […]}`) with '; '; an id (`NUMBERS`) as a text. */
export function render(message) {
  if (message == null) return '';
  if (Array.isArray(message)) return message.map(render).join(', ');
  if (typeof message !== 'object') return String(message);
  if (message.parts && message.key === undefined) return message.parts.map(render).join('; ');
  const one = v => (v !== null && typeof v === 'object' ? render(v) : v);
  const arg = (k, v) => (NUMBERS.has(k) && typeof v === 'number' ? String(v) : one(v));
  const args = message.args ? Object.fromEntries(Object.entries(message.args).map(([k, v]) => [k, arg(k, v)])) : undefined;
  return t(message.key, args);
}

/** The marked texts under `root`: `data-i18n="key"` its text, `data-i18n-html="key"` its markup (the dictionaries are
 * the page's own files: a text with a clock or an emphasis in it), `data-i18n-attr="title:key;placeholder:key"` those
 * attributes; a key no dictionary has leaves what is there. */
export function translate(root) {
  // A key no dictionary has (none loaded) keeps the page's own text: English, written in the HTML.
  const known = key => {
    const text = t(key);
    return text === key ? null : text;
  };
  for (const node of root.querySelectorAll('[data-i18n]')) {
    const text = known(node.dataset.i18n);
    if (text !== null) node.textContent = text;
  }
  for (const node of root.querySelectorAll('[data-i18n-html]')) {
    const html = known(node.dataset.i18nHtml);
    if (html !== null) node.innerHTML = html;
  }
  for (const node of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of node.dataset.i18nAttr.split(';')) {
      const [name, key] = pair.split(':').map(s => s.trim());
      const text = key ? known(key) : null;
      if (name && text !== null) node.setAttribute(name, text);
    }
  }
}
