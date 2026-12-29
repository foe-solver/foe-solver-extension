// The addresses the code knows, in one place: a local build (tools/build-extension.sh --local) puts its own SITE here and in
// the manifest.
export const SITE = 'https://foesolver.com';
/** The version of what the menu tells of the data sent (`menu-data-*` in locales/). A change of what is sent, what for or who
 * sees it raises it: every player is asked again, and nothing is sent until they agree. */
export const AGREEMENT = 4;
/** The game's pages, as the manifest's scripts match them. */
export const GAME = 'https://*.forgeofempires.com/game*';
