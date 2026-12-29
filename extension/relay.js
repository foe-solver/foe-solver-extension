// Between the game's page (page.js, whose port it takes) and the extension's worker (background.js): passes on what the
// page gives, in order and nothing twice, and tells the page whether to read at all. Of a world whose settlement was not
// entered since the browser was connected nothing leaves the page: it is held here, and goes with the first entry.
(() => {
  /** Between two tries to reach the worker. */
  const PAUSE_MS = 1000;
  /** Held at most of a world not opened: more is a gap, which the server is told of as any other. */
  const MOST_HELD = 200;
  /** Answers that tell all there is of their thing: the last one is enough. */
  const WHOLE = new Set(['CityMapService.getCityMap', 'CityMapService.getEntities', 'ResourceService.getPlayerResourceBag',
    'ResourceService.getPlayerAutoRefills', 'GuildRaidsService.getState', 'GuildRaidsOutpostService.getOutpost', 'EventPassService.getOverview']);
  const nameOf = call => `${call.requestClass}.${call.requestMethod}`;

  /** This load of the page. */
  const page = crypto.randomUUID();
  let port = null;
  let on = null;
  /** The exchanges the worker does not have yet (JSON; null: one that could not be read), and the number of the first of
   * them; the number null: not known, the worker tells it. */
  let waiting = [];
  let first = null;
  /** The handing over that goes on, till all there is to give is given; null: none does. */
  let passing = null;
  /** Whether the settlement of this world was entered since the browser was connected, as the worker knows, and whether what
   * waits shows it. */
  let opened = false;
  let entered = false;
  /** How many of those waiting are on their way to the worker. */
  let sent = 0;
  /** How many times the worker told of itself whether to read. */
  let words = 0;

  /** The game world's name in the texts of the page's own scripts (`var gameVars = { …, worldName: '…', … }`, the player's
   * language): the first literal after `worldName:` that is a name — its escapes undone, trimmed, 1–40 characters, no control
   * ones, no `<>`; null: there is none. The scripts hold the game's session too: nothing else of them is taken. */
  function worldName(texts) {
    const LITERAL = /\bworldName\s*:\s*(?:'((?:[^'\\\r\n]|\\[^]){0,400})'|"((?:[^"\\\r\n]|\\[^]){0,400})")/g;
    // An escape no script may have, an old octal one and a code past the last are no name's: a control character stands for them.
    const LETTERS = { n: '\n', t: '\t', r: '\r', v: '\v', f: '\f', b: '\b', '\n': '' };
    const meant = (_, braced, four, two, one) => {
      const code = braced ?? four ?? two;
      if (code) return parseInt(code, 16) > 0x10FFFF ? '\0' : String.fromCodePoint(parseInt(code, 16));
      return LETTERS[one] ?? (/[\dux]/.test(one) ? '\0' : one);
    };
    for (const text of texts) {
      for (const [, single, double] of text.matchAll(LITERAL)) {
        const name = (single ?? double).replace(/\\(?:u\{([\da-fA-F]{1,6})\}|u([\da-fA-F]{4})|x([\da-fA-F]{2})|([^]))/g, meant).trim();
        if (name && [...name].length <= 40 && !/[\p{Cc}\p{Cs}<>]/u.test(name)) return name;
      }
    }
    return null;
  }

  /** The world's name; null: the page has none, undefined: not found yet. The game asks nothing of its server before the
   * script with the name has run. */
  let name;
  function nameHere() {
    if (name === undefined) {
      const whole = document.readyState !== 'loading';
      name = worldName(Array.from(document.scripts).filter(script => !script.src).map(script => script.textContent)) ?? (whole ? null : undefined);
    }
    return name;
  }

  /** Holds an exchange of a world not opened; of what was held the last word of each thing is kept. */
  function hold(text) {
    // Of several that could not be read the last one tells as much as all.
    const { request, response } = JSON.parse(text) ?? { request: [], response: [] };
    const names = text === null ? ['lost'] : [...request, ...response].map(nameOf);
    const isOld = ({ whole }) => whole?.every(name => names.includes(name));
    waiting = waiting.filter((one, i) => i < sent || !isOld(one));
    waiting.push({ text, whole: text === null || names.every(name => WHOLE.has(name)) ? names : null });
    if (waiting.length - sent > MOST_HELD) waiting.splice(sent, 2, { text: null });
    entered = response.some(a => nameOf(a) === 'CityMapService.getCityMap' && a.responseData.gridId === 'guild_raids');
  }

  function turn(next) {
    if (!next) [waiting, first, opened, entered] = [[], null, false, false];
    if (next !== on) port.postMessage(next);
    on = next;
  }

  /** Hands the worker what waits, a message at a time. The first message, and any after one without an answer, brings
   * nothing: it is to learn whether to read and how many exchanges the worker has. */
  async function give() {
    let sure = first !== null;
    while (on !== false && (!sure || (waiting.length && (opened || entered)))) {
      const exchanges = sure ? waiting.map(({ text }) => text) : [];
      sent = exchanges.length;
      // The name goes with what the world's settlement shows, never before it.
      const named = sent ? { name: nameHere() ?? undefined } : {};
      const before = words;
      try {
        const { on: next, taken, opened: known } = await chrome.runtime.sendMessage({ type: 'traffic', page, first, exchanges, entered, ...named });
        // Nothing of what came since a disconnection is there yet.
        if (first !== null) waiting.splice(0, taken - first);
        first = taken;
        sure = true;
        turn(next);
        // Told anew meanwhile, this is what was before.
        if (words === before) [opened, entered] = [known, entered && !known];
      } catch {
        // The extension was updated or removed: this script is left without it.
        if (!chrome.runtime?.id) {
          turn(false);
          break;
        }
        sure = false;
        await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
      } finally {
        sent = 0;
      }
    }
  }
  const pass = () => (passing ??= give().finally(() => { passing = null; }));

  addEventListener('foe-solver', event => {
    event.preventDefault();
    [port] = event.ports;
    port.onmessage = ({ data }) => {
      if (on === false) return;
      if (opened || entered) waiting.push({ text: data });
      else hold(data);
      pass();
    };
    pass();
  }, { once: true });
  dispatchEvent(new Event('foe-solver-ask'));

  chrome.runtime.onMessage.addListener((message, sender, answer) => {
    if (message.type !== 'on') return undefined;
    turn(message.on);
    [opened, entered] = [!!message.opened, false];
    words += 1;
    if (!waiting.length || !message.on) return undefined;
    // The worker waits for what was held here.
    pass().then(answer);
    return true;
  });
})();
