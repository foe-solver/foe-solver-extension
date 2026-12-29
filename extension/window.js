// The window over the game (Document Picture-in-Picture), opened from the extension's menu or by its hotkey: the message of
// either carries the player's click, without which Chrome opens none. Runs beside the game's page, in the extension's own
// world: nothing of it is in the game's document.
//
// The window asks the worker for the server's view by a port of its own, again after each answer, and only while it is open:
// the port ends with the window, and the worker's request with the port. What was shown last (`since`) is known here, so a
// worker that Chrome puts to sleep in the middle loses nothing: the port breaks, and the window asks anew.
import { pickLang } from '../server/web/i18n.js';
import { addFonts } from './fonts.js';
import { dress } from './theme.js';
import { openView } from './view.js';
import look from './look.css';
import style from './window.css';

const SIZE = { width: 380, height: 700 };
/** After a port that broke or no answer, and the longest pause while there is no server. */
const PAUSE_MS = 500;
const LONGEST_PAUSE_MS = 20_000;

const bytes = base64 => Uint8Array.from(atob(base64), c => c.charCodeAt(0));

export function install({ runtime }, pip) {
  /** Asks anew from the start; set while the window is open. */
  let restart = null;
  /** Sets the theme of the window opened last. */
  let turn = null;

  /** Goes on asking for the view and hands it to `view` until the window closes. */
  function listen(win, view) {
    let port = null;
    let timer = null;
    let since = null;
    let failed = 0;
    let asking = false;
    const later = ms => { timer = setTimeout(ask, ms); };

    /** The port is no more: the worker was put to sleep, or the extension is another one. */
    function broken() {
      port = null;
      if (!runtime?.id) view.say('gone');
      else if (asking) later(PAUSE_MS);
      asking = false;
    }

    function heard(answer) {
      asking = false;
      const lang = pickLang({ saved: answer.lang, browser: navigator.languages });
      if (answer.off) view.say('off', lang);
      else if (answer.lost || answer.many) {
        view.say(answer.many ? 'many' : 'lost', lang);
        later(Math.min(PAUSE_MS * 2 ** ++failed, LONGEST_PAUSE_MS));
      } else {
        failed = 0;
        since = answer.version ?? since;
        view.take({ ...answer, lang });
        // Too old for the server: only another version of the extension helps. The settlement not entered yet: the worker
        // tells when it is ('on').
        if (answer.need !== 'update' && !answer.held) ask();
      }
    }

    function ask() {
      asking = true;
      try {
        if (!port) {
          const mine = runtime.connect({ name: 'view' });
          mine.onMessage.addListener(heard);
          mine.onDisconnect.addListener(() => { if (port === mine) broken(); });
          port = mine;
        }
        port.postMessage({ since });
      } catch {
        broken();
      }
    }

    const stop = () => {
      clearTimeout(timer);
      port?.disconnect();
      port = null;
    };
    const mine = () => {
      stop();
      since = null;
      ask();
    };
    restart = mine;
    win.addEventListener('pagehide', () => {
      stop();
      // Another window may be open by now.
      if (restart === mine) restart = null;
    });
    ask();
  }

  async function open() {
    if (pip.window) return;
    const win = await pip.requestWindow(SIZE);
    // Sheets and fonts made here, not named by address: the game's page has rules of its own on what may be loaded.
    const sheet = new win.CSSStyleSheet();
    sheet.replaceSync(look + style);
    turn = dress(win.document, globalThis);
    runtime.sendMessage({ type: 'theme' }).then(turn).catch(() => {});
    win.document.adoptedStyleSheets = [sheet];
    listen(win, openView(win, { ask: async message => runtime.sendMessage(message) }));
    // Without them the system's own are shown.
    runtime.sendMessage({ type: 'fonts' }).then(files => addFonts(win, font => bytes(files[font.file]))).catch(() => {});
  }

  runtime.onMessage.addListener((message, sender, answer) => {
    // Connected or disconnected meanwhile.
    if (message.type === 'on') restart?.();
    // Another theme or language chosen in the menu: the language comes with the worker's answer.
    if (message.type === 'look') {
      turn?.(message.theme);
      restart?.();
    }
    if (message.type === 'here') answer({ open: !!pip.window });
    if (message.type !== 'open') return undefined;
    open().then(() => answer({ open: true }), err => answer({ open: false, why: err.name }));
    return true;
  });
}

// In the tests there is no Chrome.
if (globalThis.chrome?.runtime) install(globalThis.chrome, globalThis.documentPictureInPicture);
