// What the window over the game shows: the harvest's step to make now on the city's plan, the steps around it, the
// season's forecast, and what is asked of the player. It decides nothing: the plan and the texts are the server's.
//
// The game's page can reach this document: nothing secret is in it. Texts go in as text, never as markup.
import { lang, render, t, useTexts } from '../server/web/i18n.js';
import { clockAt, el, number } from '../server/web/lib.js';
import { entityColour } from '../server/web/quantum/plan.js';
import { icon, stepIcon } from './icons.js';
import en from './locales/en.ftl';
import ru from './locales/ru.ftl';
import { MOST_ARROWS, drawStep } from './plan.js';
import { momentOf } from './reminder.js';
import { lasting } from './time.js';
import { EMPTY, follow, move, shown } from './trail.js';

/** How often the time left is told anew. */
const TICK_MS = 10_000;
/** The colours of a step on the plan: to make now, to wait for now, made, ahead (window.css has the same). */
const COLOURS = { now: '#f4a73b', wait: '#a596ff', done: '#3fcf8e', ahead: '#a596ff' };

/** Puts `children` into `node` unless the same are there: what is read aloud is not read again, a button keeps its focus. */
function fill(node, ...children) {
  const fresh = node.cloneNode();
  fresh.append(...children);
  if (!fresh.isEqualNode(node)) node.replaceChildren(...fresh.childNodes);
}

/** The building a step names, as the plan draws it, a wait's too; undefined: it names none. */
const typeOf = ({ label: { args } }) => (args?.building ?? args?.what?.args?.building)?.key?.replace(/^building-/, '');

/** The seconds left of a wait; 0: its buildings are to stand by now. */
const pauseLeft = ({ until, minutes }) => (until ? Math.max(0, until - Date.now() / 1000) : minutes * 60);

/** Whether what a wait's buildings produce begins by itself once they stand; a goods building makes what it is told to. */
const producesAfter = ({ label }) => label.args.what.key !== 'extension-wait-goods-building';

/** A step's words; a wait's with the time it is over, once that is known, and without it once it has passed. */
function wordsOf({ label, wait }) {
  if (!wait?.until) return render(label).replace(' × ', '\u00a0×\u00a0');
  const at = new Date(wait.until * 1000).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const what = render(label.args.what).replace(' × ', '\u00a0×\u00a0');
  return pauseLeft(wait) ? t('window-wait-until', { at, what }) : t('window-wait-check', { what });
}

/** Draws the window's content in the document of `win`: `take(answer)` — an answer of the server's (`lang` with it),
 * `say(trouble)` — why there is none: 'lost' (no server), 'many' (too many windows), 'off' (not connected), 'gone' (the extension itself is
 * another one now). `ask(message)` asks the worker: a reminder of the wait. */
export function openView(win, { ask: askWorker }) {
  const doc = win.document;
  let view = null;
  let need = null;
  let trouble = null;
  let trail = EMPTY;
  /** The QA city that stands as a step with nothing to light; null: there is none. */
  let city = null;
  /** The moment (s) the player is to be reminded of, and whether Chrome was not let to. */
  let reminder = null;
  let refused = false;
  /** What the canvas shows: the step, its state, the language of the legend and the room it was drawn for. */
  let drawn = [];

  const box = (tag, name, ...children) => el(tag, { class: name }, ...children);
  const alert = box('p', 'alert');
  alert.setAttribute('role', 'status');
  const ask = box('section', 'ask');
  ask.setAttribute('role', 'status');
  const head = box('header', 'head');
  const bar = box('div', 'bar');
  bar.setAttribute('role', 'progressbar');
  const remind = box('div', 'remind');
  const notice = box('p', 'notice');
  const strayed = box('p', 'note');
  const what = box('h1', 'what');
  what.setAttribute('aria-live', 'polite');
  // What a building put up produces begins with the player's coming only.
  const hint = box('p', 'aside');
  const canvas = el('canvas');
  const map = box('div', 'map', canvas);
  const legend = box('div', 'legend');
  const colours = el('summary');
  const back = el('button', { class: 'arrow', onclick: () => go(-1) }, '‹');
  const next = el('button', { class: 'arrow', onclick: () => go(1) }, '›');
  const said = box('span', 'said');
  const toNow = el('button', { class: 'now', onclick: () => { trail = { ...trail, picked: null }; drawTrail(); } });
  const place = box('div', 'place', said, toNow);
  const nav = box('nav', 'steps', back, place, next);
  const season = box('p', 'season');
  const totals = box('div', 'totals');
  const rest = el('dl', { class: 'rest' });
  const restName = el('summary');
  const restBox = el('details', {}, restName, rest);
  const forecast = box('footer', 'forecast');
  const world = box('p', 'aside world');
  const step = box('section', 'step', strayed, what, hint, map, nav);
  const key = el('details', {}, colours, legend);
  const main = box('main', '', season, head, notice, bar, remind, step, box('div', 'more', totals, restBox, forecast, key, world));
  doc.body.replaceChildren(alert, ask, main);

  const now = () => Date.now() / 1000;
  /** The seconds until the harvest's moment; 0: it is due. */
  const ahead = () => Math.max(0, (view.wait?.at ?? 0) - now());

  /** The wait the harvest is in: the step to make now is one. */
  const pause = () => trail.left[0]?.wait;

  function pauseSaid(wait) {
    const left = pauseLeft(wait);
    return t(!left ? 'window-wait-over' : wait.until ? 'window-wait-left' : 'window-wait-for', { left: lasting(left) });
  }

  function go(by) {
    const moved = move(trail, by);
    if (!moved) return;
    trail = moved;
    drawTrail();
  }

  function drawAsk() {
    // The server asks for it in the middle of a harvest too: it does not see some of the player's actions, buildings moved
    // among them. The plan is still the one to follow.
    const later = need === 'enter' && !!view?.steps.length;
    // Without the worker or the account nothing the server asked for before counts.
    const key = ['off', 'gone'].includes(trouble) ? `window-${trouble}` : need && !later ? `window-need-${need}` : null;
    ask.hidden = !key;
    fill(ask, ...(key ? [el('h2', {}, t(key)), el('p', {}, t(`${key}-how`))] : []));
    const line = trouble === 'lost' ? (view?.at ? 'window-lost' : 'window-lost-first') : trouble === 'many' ? 'window-many' : later && !key ? 'window-need-enter-later' : null;
    alert.hidden = !line;
    fill(alert, line ? t(line) : '');
    // Asked for something else, the plan shown is of a city that may be another one by now.
    main.classList.toggle('stale', !!key);
  }

  function drawHead() {
    const seconds = ahead();
    const { done, total } = view;
    const at = () => clockAt(view.wait.at);
    const count = box('p', 'count', t('window-done', { done, total }));
    const lines = !view.steps.length ? [box('p', 'message', view.error ? render(view.error) : t('window-no-steps'))]
      : pause() ? [count, box('p', 'left', icon('time'), pauseSaid(pause()))]
      : !seconds ? [done ? count : box('p', 'due', t('window-due'))]
        : done ? [count, box('p', 'aside', t('window-rest', { at: at(), left: lasting(seconds) }))]
          : [box('p', 'when', icon('time'), t('window-wait', { left: lasting(seconds) })),
            box('p', 'aside', t(view.wait.reason === 'ready' ? 'window-wait-ready' : 'window-wait-schedule', { at: at() }))];
    fill(head, ...lines);
  }

  async function setReminder({ at, what }) {
    // Sent at once: the message carries the press, without which Chrome does not ask the player.
    const set = await askWorker({ type: 'remind', at, what, title: t(`window-reminder-${what}`), message: t(`window-reminder-${what}-how`) }).catch(() => false);
    refused = !set;
    reminder = set ? at : null;
    drawRemind();
  }

  function dropReminder() {
    askWorker({ type: 'unremind' }).catch(() => {});
    reminder = null;
    drawRemind();
  }

  /** The wait's reminder: the button that sets it, or when it comes. */
  function drawRemind() {
    const moment = momentOf(view);
    // Without the worker or the account there is nobody to remind.
    remind.hidden = !moment || ['off', 'gone'].includes(trouble);
    if (remind.hidden) return;
    if (reminder) fill(remind, el('span', {}, t('window-remind-set', { at: clockAt(reminder) })), el('button', { class: 'quiet' }, t('window-remind-drop')));
    else fill(remind, el('button', {}, t(`window-remind-${moment.what}`)), ...(refused ? [box('p', 'note', t('window-remind-refused'))] : []));
    // The button may be the one that stood here: it is given its work anew.
    remind.querySelector('button').onclick = reminder ? dropReminder : () => setReminder(moment);
  }

  /** How a step stands: 'done', 'now' (to make now), 'wait' (to wait for now) or 'ahead'. A harvest begun early goes on
   * before its moment. */
  const stateOf = one => (trail.made.includes(one) ? 'done'
    : one !== trail.left[0] || (!view.done && ahead()) ? 'ahead'
      : one.wait ? 'wait' : 'now');

  /** What is to know about a step beside its words; null: nothing. */
  function hintOf(one, state) {
    if (state === 'wait' && producesAfter(one) && pauseLeft(one.wait)) return 'window-wait-hint';
    return one.moves?.length > MOST_ARROWS && state !== 'done' ? 'window-move-hint' : null;
  }

  function nameMap(text) {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', t(text));
  }

  function drawTrail() {
    const one = shown(trail);
    step.hidden = !one && !city;
    for (const node of [bar, what, hint, nav]) node.hidden = !one;
    if (!one) {
      step.className = 'step';
      if (city) {
        drawMap(city, 'done');
        nameMap('window-city');
      }
      return;
    }
    const state = stateOf(one);
    step.className = `step ${state}`;
    const type = typeOf(one);
    fill(what, ...stepIcon(one.label), ...(type ? [el('i', { style: `background:${entityColour({ type })}` })] : []), wordsOf(one));
    const told = hintOf(one, state);
    hint.hidden = !told;
    fill(hint, told ? t(told) : '');
    drawMap(one, state);
    nameMap('window-map');
    back.disabled = !move(trail, -1);
    next.disabled = !move(trail, 1);
    const left = () => t('window-step-now', { n: trail.left.length });
    const further = () => (one.wait ? t('window-step-ahead-wait', { left: lasting(pauseLeft(one.wait)) }) : t('window-step-ahead'));
    const words = { done: () => t('window-step-done'), now: left, wait: left, ahead: () => (trail.picked ? further() : t('window-step-first')) };
    fill(said, words[state]());
    toNow.hidden = !trail.picked;
    fill(toNow, t('window-to-now'));
    drawBar(one);
  }

  function drawMap(one, state) {
    const room = { width: map.offsetWidth, height: map.offsetHeight, density: win.devicePixelRatio || 1 };
    const now = [one, state, lang(), ...Object.values(room)];
    if (now.some((part, i) => part !== drawn[i])) drawStep(canvas, legend, one, COLOURS[state], room);
    drawn = now;
  }

  /** The harvest as a line: what is made, then the steps left, each as long as it has actions, a wait as one. */
  function drawBar(one) {
    // Made of the steps not made whole yet.
    const begun = view.done - trail.made.reduce((n, s) => n + s.count, 0);
    const part = (count, name) => el('i', { class: name, style: `flex-grow:${count}` });
    const parts = steps => steps.map(s => part(s.count || 1, `${stateOf(s)}${s === one ? ' at' : ''}`));
    fill(bar, ...parts(trail.made), ...(begun ? [part(begun, 'done')] : []), ...parts(trail.left));
    bar.setAttribute('aria-valuemax', view.total);
    bar.setAttribute('aria-valuenow', view.done);
    bar.setAttribute('aria-label', t('window-done', { done: view.done, total: view.total }));
  }

  /** The season's numbers beside the QA city that stands: those looked at most as tiles, the rest under «More». */
  function drawTotals() {
    const of = view.totals;
    for (const node of [totals, restBox]) node.hidden = !of;
    if (!of) return;
    const { qa, resources } = city.frame;
    const tile = (name, key, value, more) => box('div', 'tile', box('span', 'name', icon(name), t(key)), el('strong', {}, value), ...(more ? [box('span', 'aside', more)] : []));
    const row = (name, key, value) => [el('dt', {}, icon(name), t(key)), el('dd', {}, value)];
    const full = view.at + (qa.capacity - resources.qa) / qa.perHour * 3600;
    fill(totals,
      ...(of.points === null ? [] : [tile('points', 'window-points', number(of.points))]),
      tile('qaCapacity', 'window-qa', number(resources.qa), t('window-qa-of', { most: number(qa.capacity) })),
      ...(of.fights ? [tile('fights', 'window-fights', number(of.fights))] : []),
      ...(of.donations ? [tile('donations', 'window-donations', number(of.donations))] : []),
    );
    /** The shards got or spent; an estimate is told as one. */
    const shards = (key, i) => (of.shards?.[i] ? row('shards', key, `${of.about?.[i] ? '≈\u00a0' : ''}${number(of.shards[i])}`) : []);
    fill(rest,
      ...(of.ends > now() ? row('time', 'window-ends', lasting(of.ends - now())) : []),
      ...row('qaPerHour', 'window-qa-hour', number(qa.perHour)),
      ...(full > now() && full < of.ends ? row('qaCapacity', 'window-qa-full', clockAt(full)) : []),
      ...shards('window-shards-got', 0),
      ...shards('window-shards-spent', 1),
    );
  }

  /** The season's points in sight at once, how they are made up of under the plan. */
  function drawForecast() {
    const { forecast: told, strategy } = view;
    for (const node of [season, forecast]) node.hidden = !told;
    if (!told) return;
    // A name the player gave says by itself nothing of what it is: «3» (player, 2026-12-30).
    const by = strategy?.key === 'strategy-own' ? t('window-strategy-own', strategy.args) : render(strategy);
    fill(season, icon('points'), el('strong', {}, number(told.progress)), box('span', 'aside', t('window-forecast')));
    fill(forecast,
      el('p', { class: 'aside' }, told.left === told.progress ? by : t('window-forecast-left', { left: number(told.left), strategy: by })),
      ...(told.note ? [el('p', { class: 'note' }, render(told.note))] : []),
    );
  }

  function draw() {
    doc.documentElement.lang = lang();
    doc.title = t('window-title');
    drawAsk();
    fill(colours, t('window-colours'));
    fill(restName, t('window-more'));
    back.title = t('window-back');
    next.title = t('window-next');
    back.setAttribute('aria-label', back.title);
    next.setAttribute('aria-label', next.title);
    // Nothing computed yet: with something asked of the player, that alone is said.
    const empty = !view?.at;
    world.hidden = empty || !view.title;
    fill(world, view?.title ?? '');
    main.hidden = empty && !ask.hidden;
    key.hidden = empty || !(trail.left.length || city);
    if (empty) {
      fill(head, box('p', 'when wait', t('window-counting')));
      for (const node of [season, notice, remind, bar, step, totals, restBox, forecast]) node.hidden = true;
      return;
    }
    drawHead();
    drawRemind();
    notice.hidden = !view.notice;
    fill(notice, view.notice ? render(view.notice) : '');
    strayed.hidden = !view.strayed;
    fill(strayed, view.strayed ? render(view.strayed) : '');
    drawTrail();
    drawTotals();
    drawForecast();
  }

  doc.addEventListener('keydown', event => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by || !view?.at) return;
    event.preventDefault();
    go(by);
  });
  // The wait goes on without the server; its end turns the first step into the one to make now.
  const tick = setInterval(() => { if (view?.wait || pause()) { drawHead(); drawRemind(); drawTrail(); } else if (city) drawTotals(); }, TICK_MS);
  win.addEventListener('pagehide', () => clearInterval(tick));
  // The plan is drawn for its room: what is above it takes more or less, the window is resized or goes to another screen.
  const fit = () => {
    const one = view?.at && shown(trail);
    if (one) drawMap(one, stateOf(one));
    else if (view?.at && city) drawMap(city, 'done');
  };
  new win.ResizeObserver(fit).observe(map);
  win.addEventListener('resize', fit);

  const speak = language => useTexts(language, { ru, en });
  speak('en');

  return {
    take(answer) {
      speak(answer.lang);
      need = answer.need ?? null;
      trouble = null;
      // Without steps nothing is new: what is shown stays.
      if (answer.steps) {
        view = answer;
        city = answer.city ? { frame: answer.city, at: [] } : null;
        reminder = answer.reminder ?? null;
        refused = false;
        trail = follow(trail, answer);
      }
      draw();
    },
    say(what, language = lang()) {
      speak(language);
      trouble = what;
      if (what === 'off') reminder = null;
      draw();
    },
  };
}
