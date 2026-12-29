// The reminder of a wait: Chrome's own notification at the moment the player waits for. Asked for in the window over the
// game (view.js), kept and shown by the worker: the window may be closed by then. Nothing of it goes to the server.
//
// chrome.storage.local: `reminders` {[world]: {at (s), what, title, message, several}}, a world being its host;
// `several`: there was one of another world beside it. One at a time in each: the harvest has one wait. Each has an alarm
// of its own.
import { findGame, showGame, titleOf } from './game.js';

const NAME = 'reminders';
/** The name of a world's alarm. */
const ALARM = 'reminder:';
const PERMISSION = { permissions: ['notifications'] };
/** Chrome was closed at the moment: told later than this, it is no news any more. */
const LATE_S = 3600;
/** The player's clock is this far behind the server's at most: a moment so near may have come by the server's. */
const BEHIND_S = 120;

const now = () => Date.now() / 1000;

/** The moment the player waits for in a view of the server's: a construction in the harvest ('built'), or the harvest
 * itself ('harvest'); null: there is none ahead. */
export function momentOf({ steps = [], wait }) {
  const until = steps[0]?.wait?.until;
  if (until > now()) return { at: until, what: 'built' };
  return !steps[0]?.wait && steps.length && wait?.at > now() ? { at: wait.at, what: 'harvest' } : null;
}

/** `inTurn(work)`: one change of the storage at a time (background.js); `drop` and `dropAll` are called in its turn already. */
export function reminders(chrome, inTurn) {
  const { runtime, storage: { local }, alarms, permissions, tabs, windows, action } = chrome;
  // Chrome gives `notifications` to a worker that runs already as the player allows them: looked for each time.
  let listening = false;
  function listen() {
    if (listening || !chrome.notifications) return;
    listening = true;
    chrome.notifications.onClicked.addListener(open);
  }

  const all = async () => (await local.get(NAME))[NAME] ?? {};

  async function drop(world) {
    const reminders = await all();
    delete reminders[world];
    await alarms.clear(ALARM + world);
    await local.set({ [NAME]: reminders });
  }

  async function dropAll() {
    for (const world of Object.keys(await all())) await alarms.clear(ALARM + world);
    await local.remove(NAME);
  }

  async function put(world, reminder) {
    const reminders = { ...await all(), [world]: reminder };
    const several = Object.keys(reminders).length > 1 && { several: true };
    await local.set({ [NAME]: Object.fromEntries(Object.entries(reminders).map(([host, one]) => [host, { ...one, ...several }])) });
    await alarms.create(ALARM + world, { when: reminder.at * 1000 });
  }

  /** The player's press in the window over `world`: its reminder is set once they allow notifications. Chrome is asked at once, while the press counts. */
  async function set(world, { at, what, title, message }) {
    if (!await permissions.request(PERMISSION)) return false;
    listen();
    await inTurn(() => put(world, { at, what, title, message }));
    return true;
  }

  async function ring(world) {
    const { [world]: reminder } = await all();
    if (!reminder) return;
    await drop(world);
    if (!chrome.notifications || now() - reminder.at > LATE_S) return;
    listen();
    const { title, message, several } = reminder;
    const { worlds = {} } = await local.get('worlds');
    // Who plays several is to know which one it is of.
    const named = (several || Object.keys(worlds).length > 1) && { contextMessage: titleOf(world, worlds) };
    // It stays till the player closes it: macOS takes one off the screen in seconds otherwise (2026-12-28, player).
    const icon = { type: 'basic', iconUrl: runtime.getURL('icons/128.png'), requireInteraction: true };
    // One a world: the last one's tab may have been another.
    for (const id of Object.keys(await chrome.notifications.getAll())) if (id.split('#')[0] === world) await chrome.notifications.clear(id);
    const game = await gameOf(world);
    await chrome.notifications.create(game ? `${world}#${game.id}` : world, { ...icon, title, message, ...named });
  }

  const gameOf = world => findGame(tabs, `https://${world}/game*`);

  /** The game in a new tab, its browser window in front: Chrome opens the tab behind other programs. On a Mac it may run
   * with no window at all: then in a new one. */
  async function openGame(url) {
    const tab = await tabs.create({ url }).catch(() => null);
    await (tab ? windows.update(tab.windowId, { focused: true }) : windows.create({ url, focused: true }));
  }

  /** The notification pressed: the game of its world comes to the front and the window opens over it; closed, the game is
   * opened. The message goes at once, to the tab the notification names (`world#tab`): it carries the press. Where it
   * opens no window the menu opens, as with the hotkey. */
  async function open(id) {
    const [world, tab] = id.split('#');
    const opening = tab && tabs.sendMessage(Number(tab), { type: 'open' }).catch(() => null);
    chrome.notifications.clear(id);
    const game = await gameOf(world);
    if (!game) return openGame(`https://${world}/game/index`);
    await showGame({ tabs, windows }, game);
    if (!(await opening)?.open) await action.openPopup?.({ windowId: game.windowId }).catch(() => {});
  }

  /** What the server says of the wait in `world` now: the reminder moves with it, and goes when there is nothing to wait for; an
   * answer without a plan says nothing of it. The moment it is set for, told to the window; its time come, it is the
   * alarm's alone. */
  async function follow(world, view) {
    const { [world]: reminder } = await all();
    if (!reminder || reminder.at <= now()) return undefined;
    if (!view.steps?.length) return reminder.at;
    const moment = momentOf(view);
    if (!moment && reminder.at - now() < BEHIND_S) return reminder.at;
    if (moment?.what !== reminder.what) {
      await drop(world);
      return undefined;
    }
    if (moment.at !== reminder.at) await put(world, { ...reminder, at: moment.at });
    return moment.at;
  }

  listen();
  alarms.onAlarm.addListener(alarm => { if (alarm.name.startsWith(ALARM)) inTurn(() => ring(alarm.name.slice(ALARM.length))); });
  // Chrome may lose its alarms as it, or the extension, is started anew.
  const renew = () => inTurn(async () => {
    for (const [world, reminder] of Object.entries(await all())) if (!await alarms.get(ALARM + world)) await put(world, reminder);
  });
  runtime.onStartup.addListener(renew);
  runtime.onInstalled.addListener(renew);

  return { set, drop, dropAll, follow };
}
