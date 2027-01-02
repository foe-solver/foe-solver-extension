// The extension's worker: takes what the game's pages saw (relay.js) and sends it to the server in batches; keeps the
// account's token, which the site hands over. Chrome puts the worker to sleep whenever it likes: everything it must
// not forget is in the storage.
//
// chrome.storage.local: `agreed` {version, at}: what the player agreed to in the menu (AGREEMENT) and when (ms), without it
// nothing is read or sent and no token is taken; `token`; `account` {login, lang}; `worlds` {[host]: {need, sentAt, name}}: what
// the server asked for last in each game world (null, 'update', 'reload', 'enter') and when it last took a batch of it
// (ms), with the name the game's page gives the world (none: not found there), of the worlds whose settlement was entered since the browser was connected: of another one nothing leaves the
// browser, its address neither; `old`: the version of the extension the server no longer understands. No `token`: not connected.
// `theme` ('light', 'dark') and `lang` ('ru', 'en'): chosen in the menu; none: the system's theme, the
// account's language. The language is forgotten with the account: the next one brings its own. `reminders`: reminder.js.
// chrome.storage.session: `page:<relay's id>` for each load of the game's page: its queue; `late`: it was not read from its
// beginning (game.js); `last`: it goes after the others of its world (`openWorld`).
import { AGREEMENT, GAME, SITE } from './config.js';
import { FONTS } from './fonts.js';
import { findGame, isLate, showGame, titleOf } from './game.js';
import { reminders } from './reminder.js';

/** The player waits for the window to tick the step off: what the game says goes at once. What comes while a batch is on
 * its way makes the next one. */
const EVERY_MS = 0;
/** The first pause after a failure, twice as long after each next one, and the longest: the worker falls asleep after 30 s
 * without work. */
const PAUSE_MS = 2000;
const LONGEST_PAUSE_MS = 20_000;
/** The server's answer is waited for this long: Chrome gives a request 30 s. */
const ANSWER_MS = 20_000;
/** The window's view: the server keeps the question up to 25 s until there is something new. */
const VIEW_MS = 29_000;
/** The menu waits for the plan this many answers at most. */
const NEXT_TRIES = 3;
/** The pages of a world just opened are waited for this long to hand over what they held. */
const HAND_MS = 3000;
/** What the server takes: exchanges in a batch, and their bytes (1 MiB with the rest of the batch). */
const MOST_EXCHANGES = 200;
const MOST_BYTES = 1_000_000;
/** How many times a batch the server fails on is sent. */
const TRIES = 3;
/** Stands in a queue for exchanges that were lost; from the page, for one it could not read. */
const LOST = null;

/** The game world of the tab a message or a port is from: its host. */
const hostOf = ({ url }) => new URL(url).host;
const pageKey = page => `page:${page}`;
const sizeOf = text => new TextEncoder().encode(text).length;

/** Makes the page's next batch of its queue. Where something is missing a number is left out: so the server knows. */
function cut(page) {
  const exchanges = [];
  let bytes = 0;
  while (page.queue.length && exchanges.length < MOST_EXCHANGES) {
    const size = page.queue[0] === LOST ? Infinity : sizeOf(page.queue[0]) + 1;
    if (size > MOST_BYTES && !exchanges.length) {
      page.queue.shift();
      page.seq += 1;
      continue;
    }
    if (bytes + size > MOST_BYTES) break;
    exchanges.push(page.queue.shift());
    bytes += size;
  }
  if (exchanges.length) page.batch = { seq: page.seq++, exchanges, tries: 0 };
}

/** Whether an exchange of a page's (its time comes first in it) is of before `at`. */
const isBefore = (exchange, at) => exchange !== LOST && Number(exchange.match(/^\{"t":(\d+)/)?.[1]) < at;

const waits = page => !!page.batch || page.queue.length > 0;
/** Whether nothing more will come of a page. */
const isOver = page => page.gone && !waits(page);

const request = (method, path, token, { body, signal = AbortSignal.timeout(ANSWER_MS) } = {}) =>
  fetch(`${SITE}/api/extension/${path}`, { method, body, headers: { Authorization: `Bearer ${token}` }, credentials: 'omit', signal });

/** A file's bytes as base64: a message carries no bytes. */
async function base64(url) {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

export function install(chrome) {
  const { runtime, storage: { local, session }, tabs, windows, commands, action } = chrome;
  const { version } = runtime.getManifest();
  // The token is not for the pages' scripts.
  local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

  /** One change of the storage at a time, in the order they were asked for. */
  let last = Promise.resolve();
  function inTurn(work) {
    const done = last.then(work);
    last = done.catch(() => {});
    return done;
  }
  const reminder = reminders(chrome, inTurn);

  /** When the player agreed to what is sent now; undefined: they did not. */
  async function agreedAt() {
    const { agreed } = await local.get('agreed');
    return agreed?.version === AGREEMENT ? agreed.at : undefined;
  }

  /** What is known of the worlds opened: by their hosts. */
  const opened = async () => (await local.get('worlds')).worlds ?? {};

  /** The token to send with; undefined: not connected, not agreed to, or this version is too old for the server. */
  async function active() {
    const { token, old } = await local.get(['token', 'old']);
    return old === version || await agreedAt() === undefined ? undefined : token;
  }

  /** The pages known, `[key, page]`, those left first: the server takes the page heard last for the one played. */
  const pages = async () => Object.entries(await session.get(null)).sort(([, a], [, b]) => !!b.gone - !!a.gone);

  const keep = (key, page) => (isOver(page) ? session.remove(key) : session.set({ [key]: page }));

  /** The next round of sending; set while one goes on too. */
  let timer = null;
  /** Rounds failed in a row. */
  let failed = 0;
  const schedule = ms => { timer ??= setTimeout(round, ms); };

  /** The pages told to give what they held are giving it: no batch goes meanwhile. */
  let handing = Promise.resolve();

  /** Every page begins anew, with nothing waiting, and is told whether to read. What it gave before, or was not to read, is
   * known to nobody now. */
  async function restart(on) {
    const worlds = await opened();
    for (const [key, page] of await pages()) {
      if (page.gone) {
        await session.remove(key);
        continue;
      }
      await session.set({ [key]: { ...page, id: crypto.randomUUID(), seq: 0, queue: [], batch: null, name: undefined, last: false, late: !on || page.late || page.taken > 0 } });
      tell(page, on, worlds);
    }
  }

  /** Tells a page whether to read, and whether its world is opened; the window over it asks anew. Done once the page has
   * given what it held. */
  function tell(page, on, worlds) {
    // The page may be closing.
    return tabs.sendMessage(page.tab, { type: 'on', on, opened: page.world in worlds }).catch(() => {});
  }

  /** The settlement of `world` is entered for the first time since the browser was connected: what its pages hold may go.
   * Those of its other tabs go first: the server takes the page heard last for the one played, and that is `entered`. */
  async function openWorld(world, worlds, entered) {
    const now = { ...worlds, [world]: { need: null, sentAt: null } };
    await local.set({ worlds: now });
    const others = [];
    for (const [key, page] of await pages()) {
      if (page.world !== world || page.gone) continue;
      const given = tell(page, true, now);
      if (key !== entered) others.push(given);
    }
    const enough = new Promise(resolve => { setTimeout(resolve, HAND_MS); });
    if (others.length) handing = Promise.all([handing, Promise.race([Promise.all(others), enough])]);
  }

  /** Keeps the name a page gives its world, opened already. */
  async function nameWorld(world, name) {
    const worlds = await opened();
    if (worlds[world].name !== name) await local.set({ worlds: { ...worlds, [world]: { ...worlds[world], name } } });
  }

  async function leave(tab, but) {
    for (const [key, page] of await pages()) if (page.tab === tab && key !== but) await keep(key, { ...page, gone: true });
  }

  /** Takes a page's exchanges, `first` being the number of the first of them (null: there are none), `entered`: they show
   * the settlement; whether the page is to read, how many of its exchanges are taken, and whether its world is opened:
   * till then none are. `name`: the world's, if the page has it. */
  async function take({ page: of, first, exchanges, entered, name }, { tab, url }) {
    const token = await active();
    const key = pageKey(of);
    let { [key]: page } = await session.get(key);
    if (!page) {
      await leave(tab.id, key);
      page = { tab: tab.id, world: hostOf({ url }), id: crypto.randomUUID(), seq: 0, taken: first ?? 0, queue: [], batch: null };
    }
    const worlds = await opened();
    const isOpened = page.world in worlds || !!entered;
    const opens = !!token && isOpened && !(page.world in worlds);
    if (opens) page.last = true;
    const named = token && isOpened && name;
    if (named) page.name = name;
    // Told not to read, it forgets what it saw of its load.
    if (!token) page.late = true;
    // One given twice is taken once.
    const fresh = token && !isOpened ? [] : exchanges.slice(page.taken - first);
    page.taken += fresh.length;
    if (token) {
      // The game's page holds what it saw until it hears from here: the agreement may have come in between.
      const at = await agreedAt();
      page.queue.push(...fresh.map(exchange => (isBefore(exchange, at) ? LOST : exchange)));
    }
    await session.set({ [key]: page }).catch(() => session.set({ [key]: { ...page, queue: [LOST] } }));
    if (opens) await openWorld(page.world, worlds, key);
    if (named) await nameWorld(page.world, name);
    if (token && page.queue.length) schedule(EVERY_MS);
    return { on: !!token, taken: page.taken, opened: !!token && isOpened };
  }

  /** What became of a batch: `{need}`, or `{drop}`, `{later}`, `{again}`, `{out}`. */
  async function send(token, { world, name, id, batch: { seq, exchanges } }) {
    const head = JSON.stringify({ version, world, name, page: id, seq });
    try {
      const answer = await request('POST', 'observations', token, { body: `${head.slice(0, -1)},"exchanges":[${exchanges.join(',')}]}` });
      if (answer.status === 200) return await answer.json();
      if (answer.status === 401) return { out: true };
      if (answer.status === 500) return { again: true };
      return answer.status > 500 ? { later: true } : { drop: true };
    } catch {
      // No network, no answer, or not the server's.
      return { later: true };
    }
  }

  /** The token is of no use any more: not connected, and to be agreed to anew. The language goes with the account: chosen
   * once and forgotten about, it stood against the site's as the player connected again (2026-12-27, player). */
  async function forget() {
    await local.remove(['token', 'account', 'agreed', 'lang', 'worlds']);
    await reminder.dropAll();
    await restart(false);
  }

  /** Notes what became of the batch of `sent`; whether to go on with the next one. */
  async function note(token, key, sent, { need, out, again, later }) {
    if (await active() !== token) return false;
    if (out) {
      await forget();
      return false;
    }
    if (need !== undefined) {
      const worlds = await opened();
      // Connected anew meanwhile, it is not opened yet.
      if (sent.world in worlds) await local.set({ worlds: { ...worlds, [sent.world]: { ...worlds[sent.world], need, sentAt: Date.now() } } });
    }
    if (need === 'update') {
      await local.set({ old: version });
      await restart(false);
      return false;
    }
    const { [key]: page } = await session.get(key);
    // Begun anew meanwhile.
    if (page?.id !== sent.id) return true;
    const tries = page.batch.tries + 1;
    const stays = later || (again && tries < TRIES);
    await keep(key, { ...page, batch: stays ? { ...page.batch, tries: again ? tries : 0 } : null });
    failed = stays ? failed + 1 : 0;
    return !stays;
  }

  /** The batches to send now, one of each page. */
  async function ready() {
    const token = await active();
    const batches = [];
    const all = token ? await pages() : [];
    for (const [key, page] of all) {
      if (page.last && all.some(([other, { world, ...rest }]) => other !== key && world === page.world && waits(rest))) continue;
      page.last = false;
      if (!page.batch) cut(page);
      await keep(key, page);
      if (page.batch) batches.push([key, page]);
    }
    return { token, batches };
  }

  async function round() {
    try {
      await handing;
      const { token, batches } = await inTurn(ready);
      for (const [key, page] of batches) {
        const answer = await send(token, page);
        if (!await inTurn(() => note(token, key, page, answer))) break;
      }
    } catch (err) {
      console.error(err);
      failed += 1;
    }
    await inTurn(() => {
      timer = null;
      return resume();
    }).catch(() => schedule(LONGEST_PAUSE_MS));
  }

  /** Goes on with what waits, after a pause that grows while nothing gets through. */
  async function resume() {
    if ((await pages()).some(([, page]) => waits(page)) && await active()) schedule(failed ? Math.min(PAUSE_MS * 2 ** failed, LONGEST_PAUSE_MS) : EVERY_MS);
  }

  /** The player agreed to what is sent; connected already, it goes on from here. */
  async function agree() {
    await local.set({ agreed: { version: AGREEMENT, at: Date.now() } });
    if (await active()) await restart(true);
  }

  /** The account's token from the site; the one before is no longer needed. */
  async function pair({ token, login, lang }) {
    const { token: former, account } = await local.get(['token', 'account']);
    if (account && account.login !== login) {
      // What the player before chose and waited for is theirs.
      await local.remove('lang');
      await reminder.dropAll();
    }
    await local.set({ token, account: { login, lang }, worlds: {} });
    await restart(!!await active());
    // It stays in the site's list if this fails: the user can disconnect it there.
    if (former && former !== token) request('DELETE', 'session', former).catch(() => {});
  }

  /** The user disconnects: the token is revoked, here and there at once. Without the network it stays in the site's list. */
  async function disconnect() {
    const { token } = await local.get('token');
    if (token) request('DELETE', 'session', token).catch(() => {});
    await forget();
  }

  /** The server's view of the city in `world` for the window over its tab `tab` that has the version `since` (null: none), with
   * the language chosen or the account's (`lang`); or `{off}`: not connected, `{lost}`: no server, `{many}`: too many windows are
   * open. `title`: the world as the player is told of it, with several of them. `held`: the world is not opened, the pages are told when it is (`openWorld`). A
   * page not read from its beginning is to be loaded again first: with its settlement entered the server would ask for that. */
  async function look({ world, tab }, since, closed) {
    const { token, account, old, lang = account?.lang } = await local.get(['token', 'account', 'old', 'lang']);
    if (!token || await agreedAt() === undefined) return { off: true, lang };
    if (old === version) return { need: 'update', lang };
    if (!(world in await opened())) return { need: await isLate(session, tab) ? 'reload' : 'enter', held: true, lang };
    try {
      const signal = AbortSignal.any([closed, AbortSignal.timeout(VIEW_MS)]);
      const asked = `view?world=${world}${since === null ? '' : `&since=${since}`}`;
      const answer = await request('GET', asked, token, { signal });
      if (answer.status === 200) {
        const view = await answer.json();
        const worlds = await opened();
        // Who plays several is to know which one the plan is of.
        const title = Object.keys(worlds).length > 1 ? titleOf(world, worlds) : undefined;
        return { ...view, lang, title, reminder: await inTurn(() => reminder.follow(world, view)) };
      }
      if (answer.status === 429) return { many: true, lang };
      if (answer.status !== 401) return { lost: true, lang };
    } catch {
      return { lost: true, lang };
    }
    await inTurn(async () => { if (await active() === token) await forget(); });
    return look({ world, tab }, since, closed);
  }

  /** What the menu tells of the next harvest in `world`: the server's view once there is a plan; null: it is not known. Asked as
   * a window asks: the first answer may be from before the plan is made. */
  async function next(world) {
    const closed = new AbortController();
    let since = null;
    for (let i = 0; i < NEXT_TRIES; i++) {
      const view = await look({ world }, since, closed.signal);
      if (view.need || view.version === undefined) return null;
      if (view.at) return view;
      since = view.version;
    }
    return null;
  }

  /** The theme or the language chosen in the menu (`{theme}`, null: the system's; `{lang}`): kept, and told to the games
   * open. */
  async function choose({ theme, lang }) {
    if (theme !== undefined) await (theme ? local.set({ theme }) : local.remove('theme'));
    if (lang) await local.set({ lang });
    const { theme: chosen = null } = await local.get('theme');
    for (const { id } of await tabs.query({ url: GAME })) tabs.sendMessage(id, { type: 'look', theme: chosen }).catch(() => {});
  }

  /** The hotkey opens the window over the game. The message goes at once, to the tab in front: it carries the press. Where
   * it opens none (not the game, the game's page older than the extension, Chrome refuses) the menu opens and says why. */
  async function openWindow(tab) {
    // Chrome names no tab where there is none in front: the browser's own window with the tools, for one.
    const said = tab && await tabs.sendMessage(tab.id, { type: 'open' }).catch(() => null);
    // Chrome before 127 opens no menu by itself.
    if (!said?.open) await action.openPopup?.(tab ? { windowId: tab.windowId } : {}).catch(() => {});
  }

  const fonts = async () => Object.fromEntries(await Promise.all(FONTS.map(async ({ file }) => [file, await base64(runtime.getURL(file))])));

  const isToken = ({ token, login, lang }) =>
    typeof token === 'string' && token !== '' && typeof login === 'string' && ['ru', 'en'].includes(lang);

  runtime.onMessage.addListener((message, sender, answer) => {
    if (message.type === 'fonts') {
      fonts().then(answer, () => answer());
      return true;
    }
    if (message.type === 'next' && !sender.tab) {
      next(message.world).then(answer, err => { console.error(err); answer(null); });
      return true;
    }
    if (message.type === 'theme') {
      local.get('theme').then(({ theme }) => answer(theme));
      return true;
    }
    // From the window: the reminder of the wait it shows. Chrome is asked before anything else, while the press counts.
    if (message.type === 'remind') {
      reminder.set(hostOf(sender), message).then(answer, err => { console.error(err); answer(false); });
      return true;
    }
    if (message.type === 'unremind') inTurn(() => reminder.drop(hostOf(sender)));
    // From the menu alone: the game's tabs have no say in it.
    if (message.type === 'disconnect' && !sender.tab) inTurn(disconnect);
    if (message.type === 'choose' && !sender.tab) inTurn(() => choose(message));
    if (message.type === 'agree' && !sender.tab) {
      inTurn(agree).then(() => answer(true), err => { console.error(err); answer(false); });
      return true;
    }
    if (message.type !== 'traffic' || !sender.tab) return undefined;
    // Without an answer the relay asks again.
    inTurn(() => take(message, sender)).then(answer, err => { console.error(err); answer(); });
    return true;
  });

  // The window's: it asks for the view, and closes the port when it closes.
  runtime.onConnect.addListener(port => {
    const closed = new AbortController();
    const over = { world: hostOf(port.sender), tab: port.sender.tab.id };
    port.onDisconnect.addListener(() => closed.abort());
    port.onMessage.addListener(async ({ since }) => {
      const answer = await look(over, since, closed.signal);
      if (!closed.signal.aborted) port.postMessage(answer);
    });
  });

  commands.onCommand.addListener((_, tab) => openWindow(tab));

  /** From the site back to the game: its tab comes to the front, the site's (`site`) closes. False: the game is not
   * open, and nothing is opened. */
  async function backToGame(site) {
    const game = await findGame(tabs);
    if (!game) return false;
    await showGame({ tabs, windows }, game);
    await tabs.remove(site);
    return true;
  }

  runtime.onMessageExternal.addListener((message, sender, answer) => {
    if (sender.origin !== SITE) return undefined;
    if (message?.type === 'ping') answer({ ok: true });
    if (message?.type === 'game') {
      // A tab closed meanwhile is not there either.
      backToGame(sender.tab.id).catch(() => false).then(ok => answer({ ok }));
      return true;
    }
    if (message?.type !== 'token') return undefined;
    if (!isToken(message)) {
      answer({ ok: false });
      return undefined;
    }
    inTurn(async () => {
      // The site's page alone, opened by hand, connects nothing.
      if (await agreedAt() === undefined) return false;
      await pair(message);
      return true;
    }).then(agreed => answer(agreed ? { ok: true } : { ok: false, why: 'agreement' }), err => {
      console.error(err);
      answer({ ok: false });
    });
    return true;
  });

  tabs.onRemoved.addListener(tab => { inTurn(() => leave(tab)); });

  // What the worker had not sent when it was put to sleep.
  inTurn(resume);
}

// In the tests there is no Chrome.
if (globalThis.chrome?.runtime) install(globalThis.chrome);
