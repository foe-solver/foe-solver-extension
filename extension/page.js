// In the game's page itself (the MAIN world, before any script of the game): sees the game's requests to `game/json` and
// their answers, picks the settlement out of them (filter.js) and hands it to relay.js. It reads only: no request of its
// own, nothing changed in the game's, no node, no storage, no word in the console, no error of its own in the game's code.
(() => {
  const { pick, parts, unknown } = globalThis.foeSolver;
  delete globalThis.foeSolver;
  /** Answers held at most until the relay says whether to read: it says so at once, unless the extension is broken. */
  const MOST_HELD = 200;

  const { port1: port, port2 } = new MessageChannel();
  const post = port.postMessage.bind(port);
  const later = setTimeout;
  /** Whether to read: the browser is connected to an account; null: not known yet. */
  let on = null;
  /** The answers taken and not yet worked on. */
  let held = [];
  /** What the exchanges told so far, for the filter. */
  let known = unknown();
  /** Each request of the game's to `game/json` that is under way: `{body}`. */
  const asked = new WeakMap();

  /** The calls of a body, the answers of an answer; null: not to be read (compressed, say). */
  function calls(text) {
    try {
      const all = JSON.parse(text);
      return Array.isArray(all) ? all : null;
    } catch {
      return null;
    }
  }

  const decode = bytes => new TextDecoder().decode(bytes);

  /** A body as text, while it is still the game's own: bytes may be used again. */
  function bodyText(body) {
    try {
      return typeof body === 'string' ? body : decode(body);
    } catch {
      return null;
    }
  }

  /** The answer as a text of its own, whatever the game does with it then; null: not to be read. */
  function answerText(xhr) {
    try {
      switch (xhr.responseType) {
        case '': case 'text': return xhr.responseText;
        case 'json': return JSON.stringify(xhr.response);
        case 'arraybuffer': return decode(xhr.response);
        default: return null;
      }
    } catch {
      return null;
    }
  }

  function tell({ t, body, text }) {
    const { here } = known;
    const asked = calls(body);
    try {
      const sent = pick(asked, calls(text), known);
      // Which boosts there are is not known: said each time, for a batch may be lost.
      const unsure = known.boosts ? {} : { unsure: true };
      if (sent) for (const part of parts(sent)) post(JSON.stringify({ t, ...unsure, ...part }));
    } catch {
      // Not an answer of the kind known here: missed. In the settlement, or entering it, the server has to know: its
      // map may be old; which city is shown after it is not known.
      if (here || isEntry(asked)) post(null);
      known.here = false;
      if (here) known.boosts = null;
    }
  }

  function work() {
    while (on && held.length) tell(held.shift());
  }

  /** Reads no more, and forgets what was read: what comes in the meantime is not known. */
  function stop() {
    on = false;
    held = [];
    known = unknown();
  }

  /** Takes an answer while it is there; the work on it waits until the game has done its own. */
  function came(xhr, { body }) {
    if (on === false || xhr.status !== 200) return;
    held.push({ t: Date.now(), body, text: answerText(xhr) });
    if (on) later(work, 0);
    else if (held.length > MOST_HELD) stop();
  }

  function isGame(url) {
    const { origin, pathname } = new URL(url, location.href);
    return origin === location.origin && pathname === '/game/json';
  }

  /** Whether a request asks for the settlement's map, or may: its calls cannot be read. */
  const isEntry = asked => !asked || asked.some(c => c?.requestClass === 'CityMapService' && c.requestMethod === 'getCityMap');

  /** Runs our part of a call of the game's: what fails in it stays here. */
  function aside(work) {
    try {
      work();
    } catch {
      // The game goes on as without us.
    }
  }

  const { prototype } = XMLHttpRequest;
  const native = { open: prototype.open, send: prototype.send };
  Object.assign(prototype, {
    // The arguments as many as they were: with a third one undefined the request would hold the page until its answer.
    open(method, url) {
      const result = Reflect.apply(native.open, this, arguments);
      aside(() => {
        asked.delete(this);
        if (on !== false && isGame(url)) asked.set(this, {});
      });
      return result;
    },
    send(body) {
      aside(() => {
        const request = asked.get(this);
        if (!request) return;
        request.body = bodyText(body);
        // Capturing, it runs before the game's own handlers: in them the game may open the request again, for another one.
        const listener = () => aside(() => {
          const current = asked.get(this) === request;
          if (current && this.readyState !== 4) return;
          this.removeEventListener('readystatechange', listener, true);
          if (current) came(this, request);
        });
        this.addEventListener('readystatechange', listener, true);
      });
      return Reflect.apply(native.send, this, arguments);
    },
  });

  port.onmessage = ({ data }) => {
    if (data !== true) return stop();
    on = true;
    return work();
  };

  // The port goes to the relay in an event handled at once, before the game has any script to see it; the relay's
  // script may run after this one and asks then.
  const hand = () => !dispatchEvent(new MessageEvent('foe-solver', { ports: [port2], cancelable: true }));
  if (!hand()) addEventListener('foe-solver-ask', hand, { once: true });
})();
