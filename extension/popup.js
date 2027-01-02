// The extension's menu: whether the browser is connected to an account and the game is seen, and the way to the window
// over the game.
import { clockAt, el, number } from '../server/web/lib.js';
import { LANGS, lang, pickLang, render, t, useTexts } from '../server/web/i18n.js';
import { AGREEMENT, SITE } from './config.js';
import { addFonts } from './fonts.js';
import { findGame, isLate, showGame, titleOf } from './game.js';
import { icon } from './icons.js';
import en from './locales/en.ftl';
import ru from './locales/ru.ftl';
import { dress } from './theme.js';
import { lasting } from './time.js';

export async function show({ runtime, storage: { local, session }, tabs, windows, commands }, win) {
  const doc = win.document;
  const turn = dress(doc, win);
  addFonts(win, ({ file }) => `url(${file})`);
  const { shortcut } = (await commands.getAll()).find(c => c.name === 'open-window');
  /** What went wrong with the last press: a key of the dictionaries. */
  let failed = null;

  /** The server's view of the world the menu tells of ({world, view}): asked for once the menu is open, null till it comes. */
  let plan = null;

  /** Asks for the next harvest of `world`, once for a reading of its city. */
  async function askNext(world, sentAt) {
    if (plan?.world === world && plan.sentAt === sentAt) return;
    // What is shown stays till the newer one comes.
    plan = { world, sentAt, view: plan?.world === world ? plan.view : null };
    const mine = plan;
    mine.view = await runtime.sendMessage({ type: 'next', world }).catch(() => null) ?? null;
    if (plan === mine && mine.view) await draw();
  }

  /** When the next harvest is, or how far the one going on is, and what the season is to come to. */
  function toNext({ steps = [], wait, done, total, error, forecast }) {
    const now = Date.now() / 1000;
    const left = (wait?.at ?? 0) - now;
    const line = (picture, text, more) => el('p', { class: 'line' }, icon(picture), el('span', {}, text, ...(more ? [el('span', { class: 'aside' }, more)] : [])));
    const harvest = !steps.length ? error && line('harvest', render(error))
      : done ? line('harvest', t('menu-next-going', { done, total }))
        : left > 0 ? line('time', t('window-wait', { left: lasting(left) }), clockAt(wait.at)) : line('harvest', t('window-due'));
    return [el('section', { class: 'next' }, harvest, forecast && line('points', number(forecast.progress), t('window-forecast')))];
  }

  /** Opens the window from the game's tab. The message goes at once: it carries the press. */
  async function open(game) {
    const said = await tabs.sendMessage(game.id, { type: 'open' }).catch(() => null);
    if (!said?.open) {
      failed = 'menu-open-failed';
      return draw();
    }
    await showGame({ tabs, windows }, game);
    return win.close();
  }

  /** What is sent, what for and what is not, then the button that agrees to it: before it nothing is read, and the worker
   * takes no token. `token`: connected already, only what is told here has changed since. */
  function toAgree({ token }) {
    async function agree() {
      await runtime.sendMessage({ type: 'agree' });
      if (token) return;
      await tabs.create({ url: `${SITE}/app/extension#pair` });
      win.close();
    }
    const items = ['city', 'actions', 'points', 'pass'].map(what => el('li', {}, t(`menu-data-${what}`)));
    return [
      el('h1', {}, t(token ? 'menu-changed' : 'menu-off')),
      el('p', {}, t('menu-data')), el('ul', {}, ...items),
      ...['not', 'failed'].map(what => el('p', {}, t(`menu-data-${what}`))),
      el('a', { href: `${SITE}/${lang()}/privacy/`, target: '_blank' }, t('menu-data-more')),
      el('button', { class: 'primary', onclick: agree }, t(token ? 'menu-agree-again' : 'menu-agree')),
      ...(token ? [el('button', { class: 'quiet', onclick: disconnect }, t('menu-disconnect'))] : []),
    ];
  }

  const disconnect = () => runtime.sendMessage({ type: 'disconnect' });

  /** What to do with the game, or the button that opens the window; `here`: what the game's tab said of it,
   * `need`: what the server asks for in its world. */
  function toGame({ game, here, need }) {
    const say = (title, how) => [el('h1', {}, t(title)), el('p', {}, t(how))];
    if (need === 'update') return say('window-need-update', 'window-need-update-how');
    if (!game) return say('menu-no-game', 'menu-no-game-how');
    // Opened before the extension was there: its scripts are not in the page.
    if (!here) return say('window-need-reload', 'menu-not-seen-how');
    return [
      here.open ? el('p', {}, t('menu-is-open')) : el('button', { class: 'primary', onclick: () => open(game) }, t('menu-open')),
      ...(shortcut && !here.open ? [el('p', { class: 'aside' }, t('menu-hotkey', { keys: shortcut }))] : []),
      ...(need ? [el('p', { class: 'note' }, `${t(`window-need-${need}`)}. ${t(`window-need-${need}-how`)}`)] : []),
    ];
  }

  /** The theme and the language, chosen here for the window too. */
  const choice = (what, pick) => el('select', { onchange: ({ target }) => runtime.sendMessage({ type: 'choose', [what]: pick(target.value) }) });
  const themes = choice('theme', value => (value === 'system' ? null : value));
  const langs = choice('lang', value => value);
  doc.querySelector('.choices').replaceChildren(themes, langs);

  function drawChoices(theme = 'system') {
    const options = (select, label, values, text, value) => {
      select.setAttribute('aria-label', t(label));
      // An open list is not taken from under the player's hand: made anew in another language only.
      if (select.textContent !== values.map(text).join('')) select.replaceChildren(...values.map(one => el('option', { value: one }, text(one))));
      select.value = value;
    };
    options(themes, 'menu-theme', ['system', 'light', 'dark'], one => t(`menu-theme-${one}`), theme);
    options(langs, 'menu-lang', LANGS, one => t(`lang-name-${one}`), lang());
  }

  async function draw() {
    const { token, account, worlds = {}, old, agreed, theme, lang: chosen } = await local.get(['token', 'account', 'worlds', 'old', 'agreed', 'theme', 'lang']);
    turn(theme);
    useTexts(pickLang({ saved: chosen ?? account?.lang, browser: win.navigator.languages }), { ru, en });
    doc.documentElement.lang = lang();
    drawChoices(theme);
    const main = doc.querySelector('main');
    if (!token || agreed?.version !== AGREEMENT) {
      main.replaceChildren(...toAgree({ token }));
      return;
    }
    const game = await findGame(tabs);
    const here = game && await tabs.sendMessage(game.id, { type: 'here' }).catch(() => null);
    // With no game open, the world read last.
    const world = game ? new URL(game.url).host : Object.keys(worlds).sort((a, b) => worlds[b].sentAt - worlds[a].sentAt)[0];
    const status = worlds[world] ?? { need: game && await isLate(session, game.id) ? 'reload' : 'enter', sentAt: null };
    // Asked for of the version before this one, the update is made.
    const need = old === runtime.getManifest().version ? 'update' : status.need === 'update' ? null : status.need;
    // With something asked of the player the city is not known as it is now: a time would say it is.
    const said = !status.sentAt ? t('menu-not-read') : !need && t('menu-read', { at: clockAt(status.sentAt / 1000) });
    // Who plays several worlds is to know which one it is of.
    const several = Object.keys({ ...worlds, [world]: status }).length > 1;
    // What was read a moment ago changes under the keyboard: it stays on its button.
    const held = main.contains(doc.activeElement) ? doc.activeElement.textContent : null;
    const known = !need && plan?.world === world ? plan.view : null;
    main.replaceChildren(
      ...(known ? toNext(known) : []),
      ...toGame({ game, here, need }),
      ...(failed ? [el('p', { class: 'note', role: 'status' }, t(failed))] : []),
      el('footer', {},
        el('div', {}, el('p', { class: 'login' }, account.login), 
          ...(several ? [el('p', { class: 'aside' }, titleOf(world, worlds))] : []), ...(said ? [el('p', { class: 'aside' }, said)] : [])),
        el('button', { class: 'quiet', onclick: disconnect }, t('menu-disconnect'))),
    );
    if (!need && status.sentAt) askNext(world, status.sentAt);
    if (held) [...main.querySelectorAll('button')].find(button => button.textContent === held)?.focus();
  }

  local.onChanged.addListener(draw);
  await draw();
}

// In the tests there is no Chrome.
if (globalThis.chrome?.runtime) show(globalThis.chrome, globalThis);
