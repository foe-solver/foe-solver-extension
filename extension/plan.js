// The city's plan with a step's own places lit: the site's drawing (drawFrame), a veil over it but for the tiles the step
// touches, their outline, and an arrow for each building moved, of a few. Of the land only the part in use is shown, as large as it
// goes.
import { GRID, drawFrame, turn } from '../server/web/quantum/plan.js';

/** The screen's pixels a tile takes at most and at least, and where there is no room yet. */
const LARGEST = 64, SMALLEST = 6, CELL = 32;
/** The outline's thickness, its dark edge with it, in tiles. */
const LINE = 12 / 32;
/** Of more buildings moved than this no arrows are drawn: they are alike, and any of them goes to any of the places
 * (2026-12-29, player: fourteen healers' arrows told nothing). */
export const MOST_ARROWS = 3;
const VEIL = 'rgba(10, 15, 25, .62)';
const EDGE = 'rgba(10, 15, 25, .9)';

const tilesOf = ({ x, y, w, h }) => Array.from({ length: w * h }, (_, i) => [x + (i % w), y + Math.floor(i / w)]);

/** The sides of the tiles that no other of them shares, as [x, y, x, y] in tiles. */
function edges(tiles) {
  const known = new Set(tiles.map(String));
  return tiles.flatMap(([x, y]) => [
    [x, y - 1, x, y, x + 1, y], [x, y + 1, x, y + 1, x + 1, y + 1], [x - 1, y, x, y, x, y + 1], [x + 1, y, x + 1, y, x + 1, y + 1],
  ].filter(([nx, ny]) => !known.has(`${nx},${ny}`)).map(([, , ...edge]) => edge));
}

/** The land shown, in tiles from the grid's corner (`to` not included): the player's own and the tiles `lit`, a tile
 * around them. */
function inUse({ blocks }, lit) {
  const { x0, y0, size, block } = GRID;
  const own = blocks.flatMap((row, by) => [...row].flatMap((c, bx) => ('SX'.includes(c) ? [[bx * block, by * block], [(bx + 1) * block - 1, (by + 1) * block - 1]] : [])));
  const all = [...own, ...lit.map(([x, y]) => [x - x0, y - y0])];
  const range = i => [Math.max(0, Math.min(...all.map(tile => tile[i])) - 1), Math.min(size, Math.max(...all.map(tile => tile[i])) + 2)];
  return { x: range(0), y: range(1) };
}

/** The tiles a step touches: where it is made and where the buildings it moves go. */
const litBy = ({ at, moves = [] }) => (at.length
  ? [...new Map([...at, ...moves.flatMap(([, to]) => tilesOf(to))].map(tile => [String(tile), tile])).values()] : []);

/** Draws the city after `step`, what the step touches lit with `colour`; the legend goes to `legend`. As large as `room`
 * {width, height} (the page's px, `density` of the screen's in each) takes with a whole number of pixels a tile, and shown
 * so: shrunk by the browser, a plan loses some of the lines between its buildings. Around the land there is a margin for the
 * outline of what stands at its edge (2026-12-27, player). */
export function drawStep(canvas, legend, step, colour, { width, height, density }) {
  const lit = litBy(step);
  const { x: [left, right], y: [top, bottom] } = inUse(step.frame, lit);
  // The plan is drawn turned: its rows are x, its columns y from the last one.
  const [across, down] = [bottom - top, right - left];
  // Half the outline's line on each side, and a pixel for its rounding.
  const fits = Math.floor(Math.min((width * density - 2) / (across + LINE), (height * density - 2) / (down + LINE)));
  const cell = fits > 0 ? Math.min(LARGEST, Math.max(SMALLEST, fits)) : CELL;
  const whole = canvas.cloneNode();
  drawFrame(whole, legend, step.frame, { cell, numbers: false, density: 1 });
  veil(whole, step, colour, lit, cell);
  const margin = Math.ceil(cell * LINE / 2);
  const part = [(GRID.size - bottom) * cell, left * cell, across * cell, down * cell];
  [canvas.width, canvas.height] = part.slice(2).map(px => px + 2 * margin);
  canvas.style.width = `${canvas.width / density}px`;
  canvas.style.height = `${canvas.height / density}px`;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(whole, ...part, margin, margin, ...part.slice(2));
  ctx.save();
  ctx.translate(margin - part[0], margin - part[1]);
  outlines(ctx, step, colour, cell);
  ctx.restore();
}

/** A tile's corner on the plan before it is turned, `cell` pixels a tile. */
const places = cell => [tile => (tile - GRID.x0) * cell, tile => (tile - GRID.y0) * cell];
/** A thickness or a length on it, told for a tile of 32 pixels. */
const scaled = cell => n => Math.max(1, n * cell / 32);

function line(ctx, x, y, ...to) {
  ctx.moveTo(x, y);
  for (let i = 0; i < to.length; i += 2) ctx.lineTo(to[i], to[i + 1]);
}

/** Veils the plan drawn with `cell` pixels a tile but for the tiles `lit`; those where nothing stands after the step are
 * hatched, as cleared. */
function veil(canvas, { frame, at }, colour, lit, cell) {
  if (!lit.length) return;
  const size = GRID.size * cell;
  const ctx = canvas.getContext('2d');
  const [px, py] = places(cell);
  ctx.save();
  turn(ctx, size);
  ctx.fillStyle = VEIL;
  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  for (const [x, y] of lit) ctx.rect(px(x), py(y), cell, cell);
  ctx.fill('evenodd');
  const built = new Set(frame.entities.flatMap(tilesOf).map(String));
  ctx.strokeStyle = colour;
  ctx.lineWidth = scaled(cell)(3);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x, y] of at.filter(tile => !built.has(String(tile)))) {
    line(ctx, px(x), py(y) + cell / 2, px(x) + cell / 2, py(y));
    line(ctx, px(x), py(y + 1), px(x + 1), py(y));
    line(ctx, px(x) + cell / 2, py(y + 1), px(x + 1), py(y) + cell / 2);
  }
  ctx.stroke();
  ctx.restore();
}

/** Outlines a step's places, with an arrow for each building moved: the ones left dashed, the ones to take whole. */
function outlines(ctx, { at, moves = [] }, colour, cell) {
  if (!at.length) return;
  const [px, py] = places(cell);
  const of = scaled(cell);
  /** Strokes twice: a dark line under the coloured one stands out on any building. */
  const stroke = path => {
    for (const [style, width] of [[EDGE, 32 * LINE], [colour, 7]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = of(width);
      ctx.beginPath();
      path();
      ctx.stroke();
    }
  };
  const outline = tiles => stroke(() => edges(tiles).forEach(([x, y, u, v]) => line(ctx, px(x), py(y), px(u), py(v))));
  turn(ctx, GRID.size * cell);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!moves.length) {
    outline(at);
    return;
  }
  ctx.setLineDash([of(14), of(14)]);
  outline(at);
  ctx.setLineDash([]);
  outline(moves.flatMap(([, to]) => tilesOf(to)));
  if (moves.length > MOST_ARROWS) return;
  const middle = ({ x, y, w, h }) => [px(x + w / 2), py(y + h / 2)];
  for (const [from, to] of moves) {
    const [x, y] = middle(from), [u, v] = middle(to);
    const angle = Math.atan2(v - y, u - x);
    const wing = turned => [u - of(26) * Math.cos(angle + turned), v - of(26) * Math.sin(angle + turned)];
    stroke(() => {
      line(ctx, x, y, u, v);
      line(ctx, ...wing(0.5), u, v, ...wing(-0.5));
    });
  }
}
