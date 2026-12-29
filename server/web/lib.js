// Shared helpers of the page: DOM, the API, number and time formats.
import { lang, render, t, translate } from './i18n.js';

export const $ = id => document.getElementById(id);

/** An element with properties and children (strings become text). */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'style') node.style.cssText = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else node[k] = v;
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

/** How a read waits out the server's restart (an update takes about a second): a try every `waitMs`, `tries` at most. */
export const restart = { waitMs: 1000, tries: 90 };
/** The pause before the next try; `server-away` tells the page. */
export function waitOut() {
  emit('server-away');
  return new Promise(resolve => setTimeout(resolve, restart.waitMs));
}

/** The server's restart as the page sees it: no answer at all, or the proxy's 502–504 without the server's JSON error
 * (a game read the server could not make answers 502 with its `error`: that one is shown, not waited out). */
const restarting = (res, data) => !res || ([502, 503, 504].includes(res.status) && data?.error == null);

/** The version of the page's files the server named first: this page's own (it is asked as soon as the page loads). */
let pageVersion = null;
/** Whether the server's page is another one than this (the server updated under an open page: its answers may have
 * a form this page does not know), told as `page-updated`. An answer without a version (the proxy's) tells nothing. */
function checkVersion(res) {
  const version = res.headers.get('X-Page-Version');
  if (!version) return;
  pageVersion ??= version;
  emit('page-updated', version !== pageVersion);
}

/** Asked once at a time: whether the session is still there (`unauthorized` when not). */
let asking = null;
const askSession = () => {
  asking ??= fetch('/api/me').then(res => { if (res.status === 401) emit('unauthorized'); }, () => {}).finally(() => { asking = null; });
};

/** The settlement the page shows (its number: world.js); null: the user has none. */
let shownSettlement = null;
export const settlement = () => shownSettlement;
export const setSettlement = id => { shownSettlement = id; };

/** The beginnings of the addresses that are of a settlement (a module adds its own). */
export const OF_SETTLEMENT = ['/api/quantum/'];
/** A request as it goes: one of a settlement names the shown one (unless it names another itself) — in its body, one
 * without a body in its address. Always, the only one too: the server's own choice may move between two requests. */
function named(path, body) {
  if (shownSettlement === null || !OF_SETTLEMENT.some(p => path.startsWith(p)) || /[?&]settlement=/.test(path)) return [path, body];
  if (body) return [path, { ...body, settlement: shownSettlement }];
  return [`${path}${path.includes('?') ? '&' : '?'}settlement=${shownSettlement}`, body];
}

/** An event stream of the server; as `api`, it names the settlement shown. */
export const stream = path => new EventSource(named(path)[0]);

/** The page is being loaded anew for another settlement: what was asked is not answered on it, nothing more is asked. */
let abandoned = false;
export const abandon = () => { abandoned = true; };
const never = () => new Promise(() => {});

/** A JSON request to the server; throws an Error with the server's message (in the user's language) and `status`. A read (GET) waits
 * out the server's restart (`restart`); a change is never sent twice. `signal` aborts it: the signal's reason is thrown. */
export async function api(method, asked, content, signal) {
  if (abandoned) return never();
  const [path, body] = named(asked, content);
  let res, data;
  for (let tried = 1; ; tried++) {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal,
    }).catch(err => {
      signal?.throwIfAborted();
      if (abandoned) return null;
      // The browser's own words («Failed to fetch») are in its language, not the page's.
      if (method !== 'GET' || tried >= restart.tries) throw new Error(t('error-no-connection'), { cause: err });
      return null;
    });
    data = !res || res.status === 204 ? null : await res.json().catch(() => null);
    signal?.throwIfAborted();
    if (abandoned) return never();
    if (method !== 'GET' || tried >= restart.tries || !restarting(res, data)) break;
    await waitOut();
  }
  checkVersion(res);
  // The session is gone (expired, signed out in another tab): back to the sign-in form, nothing of it left on the page.
  if (res.status === 401 && path !== '/api/login') emit('unauthorized');
  // A path this user is not served answers as a missing file (404, 405 without the server's words): the session may be gone.
  else if ([404, 405].includes(res.status) && data == null) askSession();
  if (res.status === 404 && data?.error?.key === 'error-no-settlement') {
    emit('settlement-gone');
    return never();
  }
  if (!res.ok) {
    const err = new Error(capital(data?.error != null ? render(data.error) : t('error-status', { status: res.status })));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/** A message shown to the user starts with a capital letter. */
export const capital = s => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The page's language as `Intl` takes it. */
const locale = () => (lang() === 'ru' ? 'ru-RU' : 'en-US');

export const time = unix => new Date(unix * 1000).toLocaleString(locale());
/** A day (`YYYY-MM-DD`) in the page's language. */
export const date = ymd => new Date(`${ymd}T00:00:00Z`)
  .toLocaleDateString(locale(), { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

/** The game server's clock before a world's own is known: Moscow time, UTC+3 (rules.json `season.utcOffset`). The model's
 * times are the server's; the page shows them in the player's time zone. */
export const SERVER_UTC_OFFSET = 3;
/** A season starts at this hour of its server's clock in every world (rules.json `season.startHour`). */
export const SEASON_START_HOUR = 8;
/** The server's clock's offset from UTC, minutes. */
let serverOffset = SERVER_UTC_OFFSET * 60;
/** Takes the clock of the user's game world from its season's start (unix s; null: not known); whether it is another one
 * than before. */
export function setServerClock(seasonStart) {
  const before = serverOffset;
  // The hour told from the one in UTC: from −11 to +12.
  const ahead = seasonStart == null ? SERVER_UTC_OFFSET * 60 : SEASON_START_HOUR * 60 - Math.round((seasonStart % 86_400) / 60);
  serverOffset = ahead <= -720 ? ahead + 1440 : ahead;
  return serverOffset !== before;
}
/** The weekdays as the page's markup names them (`data-server-clock="thu 08:00"`). */
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const pad = n => String(n).padStart(2, '0');
/** The player's time zone's offset from UTC now, minutes. */
export const zoneOffset = () => -new Date().getTimezoneOffset();
/** A weekday's short name in the page's language (0: Monday): «чт», «Thu». */
export const weekdayName = day => new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' }).format(Date.UTC(2024, 0, 1 + day));
/** A moment of the server's week (weekday 0–6 from Monday, hours, minutes) in the player's time zone. */
function shift(day, h, m, offset) {
  const week = 7 * 1440;
  const at = (((day * 1440 + h * 60 + m + offset - serverOffset) % week) + week) % week;
  return { day: Math.floor(at / 1440), clock: `${pad(Math.floor((at % 1440) / 60))}:${pad(at % 60)}` };
}
/** A moment of the server's week `{weekday, clock}` (0 Monday; «14:00») in the player's time zone and language:
 * «вт 18:00» («Tue 18:00») at UTC+7. */
export function serverMoment({ weekday, clock }, offset = zoneOffset()) {
  const at = shift(weekday, +clock.slice(0, 2), +clock.slice(3, 5), offset);
  return `${weekdayName(at.day)} ${at.clock}`;
}
/** A clock of the server's day «23:59» in the player's time zone («03:59» at UTC+7). */
export const localHour = (hhmm, offset = zoneOffset()) => shift(0, +hhmm.slice(0, 2), +hhmm.slice(3, 5), offset).clock;
/** The page's fixed server clocks (`data-server-clock="23:59"` or `"thu 08:00"`) in the player's time zone and
 * language. */
export function localizeClocks(root = document, offset = zoneOffset()) {
  for (const e of root.querySelectorAll('[data-server-clock]')) {
    const [first, second] = e.dataset.serverClock.split(' ');
    if (!second) {
      e.textContent = localHour(first, offset);
      continue;
    }
    const at = shift(DAYS.indexOf(first), +second.slice(0, 2), +second.slice(3, 5), offset);
    e.textContent = `${weekdayName(at.day)} ${at.clock}`;
  }
}
/** A moment (unix seconds) as «вт 04:06» («Tue 04:06») in the browser's time zone. */
export function clockAt(unix) {
  const d = new Date(unix * 1000);
  return `${weekdayName((d.getDay() + 6) % 7)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const number = n => (typeof n === 'number' ? n.toLocaleString(locale()) : String(n ?? '—'));
/** A fraction in the page's language (a decimal comma in Russian). */
export const fraction = (n, digits) => n.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
export function seconds(s) {
  if (s < 10) return t('duration-seconds', { s: fraction(s, 2) });
  // Rounded before the minutes are taken: 119.7 s is 2 min, not «1 min 60 s».
  const whole = Math.round(s);
  if (whole < 60) return t('duration-seconds', { s: fraction(whole, 0) });
  const [m, rest] = [Math.floor(whole / 60), whole % 60];
  return rest ? t('duration-minutes', { m, s: rest }) : t('duration-minutes-whole', { m });
}

/** Request numbers: only the answer to the latest request is shown (an older one that ends later is dropped). */
export function latestOnly() {
  let n = 0;
  return { next: () => ++n, isLatest: id => id === n };
}

/** Small pub/sub: `on(name, fn)`, `emit(name, value)`. */
const listeners = new Map();
export const on = (name, fn) => listeners.set(name, [...(listeners.get(name) ?? []), fn]);
export const emit = (name, value) => (listeners.get(name) ?? []).forEach(fn => fn(value));

/** The page's sections and their tabs (the first tab opens with its section; the first section is the default view).
 * The modules the server names for the user add theirs (`addTab`). */
export const SECTIONS = {
  quantum: ['forecast', 'strategy', 'optimize', 'strategies'],
  // The user's own: opened from the header's link.
  account: ['profile', 'extension'],
};
/** A section a module the server names for the user (`me.modules`) adds once it is loaded. */
export const addSection = (name, tabs) => { SECTIONS[name] = tabs; };

/** A tab-role button. */
function tabButton(className, data, label) {
  // The label a key: said in the page's language, again on a switch (`translate`).
  const button = el('button', { class: className, dataset: { ...data, i18n: label }, onclick: () => emit('open', Object.values(data)[0]) }, t(label));
  button.setAttribute('role', 'tab');
  button.setAttribute('aria-selected', 'false');
  return button;
}

/** A module's tab: its button in the section's tab bar (`leading`: first; after `after`; else last) and its panel
 * (`html`); a new section first gets its tab bar (none with `bar: false`: a section opened from a link) and, with
 * `sectionLabel`, a button in the header (`first`: the first section, the default view). Returns the panel. */
export function addTab({ section, sectionLabel = null, tab, label, html, after = null, leading = false, first = false, bar: ownBar = true }) {
  if (!SECTIONS[section]) {
    const rest = first ? Object.entries(SECTIONS) : [];
    for (const [name] of rest) delete SECTIONS[name];
    SECTIONS[section] = [];
    Object.assign(SECTIONS, Object.fromEntries(rest));
    if (sectionLabel) {
      const nav = document.querySelector('nav.sections');
      const button = tabButton('section', { section }, sectionLabel);
      if (first) nav.prepend(button);
      else nav.append(button);
    }
    if (ownBar) {
      const bar = el('nav', { dataset: { section }, hidden: true });
      bar.setAttribute('role', 'tablist');
      document.querySelector('.subheader').append(bar);
    }
  }
  const tabs = SECTIONS[section];
  const at = leading ? 0 : tabs.includes(after) ? tabs.indexOf(after) + 1 : tabs.length;
  tabs.splice(at, 0, tab);
  const bar = document.querySelector(`.subheader nav[data-section="${section}"]`);
  bar?.insertBefore(tabButton('tab', { tab }, label), bar.children[at] ?? null);
  const panel = el('section', { id: tab, class: 'panel', hidden: true });
  panel.innerHTML = html;
  translate(panel);
  $('main').append(panel);
  return panel;
}

/** A module's own styles. The same twice (modules sharing them) is added once. */
export function addStyle(css) {
  if ([...document.head.querySelectorAll('style')].some(s => s.textContent === css)) return;
  document.head.append(el('style', {}, css));
}
// The old tabs, now parts of others or named anew (links and bookmarks of before).
const MOVED = { start: 'strategy', settings: 'strategy' };

/** `section/tab` (or an old `tab`) → {section, tab}. */
export function route(view) {
  const [a, b] = view.split('/').map(name => MOVED[name] ?? name);
  if (SECTIONS[a]) return { section: a, tab: SECTIONS[a].includes(b) ? b : SECTIONS[a][0] };
  const section = Object.keys(SECTIONS).find(s => SECTIONS[s].includes(a));
  const first = Object.keys(SECTIONS)[0];
  return section ? { section, tab: a } : { section: first, tab: SECTIONS[first][0] };
}
