// The tab of the game the window opens from: found by its address, which the host permission lets the extension see. And how
// a game world is named to the player.
import { GAME } from './config.js';

/** The game's tab (`url`: of one world): the one in front, else any; undefined: the game is not open. */
export async function findGame(tabs, url = GAME) {
  const [front] = await tabs.query({ url, active: true, lastFocusedWindow: true });
  return front ?? (await tabs.query({ url, active: true }))[0] ?? (await tabs.query({ url }))[0];
}

/** A world as the player is told of it, of the `worlds` kept (background.js): `Name (ru4)`, `ru4` with no name known; of
 * two alike in short the host. The site names them the same (`Names::title` in world.rs). */
export function titleOf(host, worlds) {
  const short = of => of.split('.')[0];
  const alike = Object.keys(worlds).some(other => other !== host && short(other) === short(host));
  const place = alike ? host : short(host);
  const name = worlds[host]?.name;
  return name ? `${name} (${place})` : place;
}

/** Whether the page in the tab was not read from its beginning (background.js keeps it): only loaded again does it tell all
 * the server needs. */
export async function isLate(session, tab) {
  return Object.values(await session.get(null)).some(page => page.tab === tab && !page.gone && !!page.late);
}

/** Brings the game's tab, and its browser window, to the front. */
export async function showGame({ tabs, windows }, game) {
  await tabs.update(game.id, { active: true });
  await windows.update(game.windowId, { focused: true });
}
