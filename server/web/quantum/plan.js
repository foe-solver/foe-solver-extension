// City plans: the model's frames (blocks + entities) on a canvas, and the colours and legend every city plan shares.
// A plan is drawn turned 90° clockwise, as the game's x and y run; the land not open at the start has numbers
// (`landNumber`): the logs name a bought block by its own.
import { el } from '../lib.js';
import { t } from '../i18n.js';

export const GRID = { x0: 500, y0: 500, size: 28, block: 4 };

/** The settlement's land by block (row by, column bx): 'S' open at the start, 'B' none, '.' to buy — the same every
 * season. */
const LAND = ['B....BB', '.SSS...', '.SSS...', '.SSS...', '.SSS...', 'B......', 'BBBB...'];

/** The number of each block to buy, «bx,by» → n: left to right, top to bottom as the plan is drawn (turned clockwise:
 * a drawn row is a column bx, from by 6 down to 0). */
const NUMBERS = new Map();
for (let bx = 0, n = 0; bx < 7; bx++) {
  for (let by = 6; by >= 0; by--) if (LAND[by][bx] === '.') NUMBERS.set(`${bx},${by}`, ++n);
}

const START_LINE = '#fff';

/** The block of a game tile, «bx,by». */
const blockOf = ({ x, y }) => `${Math.floor((x - GRID.x0) / GRID.block)},${Math.floor((y - GRID.y0) / GRID.block)}`;

/** Our number of the block at a game tile (x, y); null: open at the start, none or off the land. */
export function landNumber(x, y) {
  return NUMBERS.get(blockOf({ x, y })) ?? null;
}

/** The canvas `width` × `height` px on the page, drawn at the screen's own density: a phone blurred the lines and the
 * numbers (2026-12-25, player). Its context, in the page's px. */
function sized(canvas, width, height, density = Math.min(3, Math.ceil(window.devicePixelRatio || 1))) {
  canvas.width = width * density;
  canvas.height = height * density;
  canvas.style.width = `${width}px`;
  // Shrunk to a narrow screen smoothly: `pixelated` (style.css) steps the slanted lines.
  canvas.style.imageRendering = density > 1 ? 'auto' : '';
  const ctx = canvas.getContext('2d');
  if (density > 1) ctx.scale(density, density);
  return ctx;
}

/** Turns a canvas of `size` px clockwise: what is drawn at (x, y) shows at (size − y, x). */
export function turn(ctx, size) {
  ctx.translate(size, 0);
  ctx.rotate(Math.PI / 2);
}

/** The line round the land open at the start, on a plan turned with its context: dark under light, seen on any colour. */
function outlineStart(ctx, cell) {
  const side = GRID.block * cell, open = (bx, by) => LAND[by]?.[bx] === 'S';
  ctx.beginPath();
  for (let by = 0; by < 7; by++) {
    for (let bx = 0; bx < 7; bx++) {
      if (!open(bx, by)) continue;
      const [x, y] = [bx * side, by * side];
      for (const [dx, dy, from, to] of [[-1, 0, [x, y], [x, y + side]], [1, 0, [x + side, y], [x + side, y + side]],
        [0, -1, [x, y], [x + side, y]], [0, 1, [x, y + side], [x + side, y + side]]]) {
        if (open(bx + dx, by + dy)) continue;
        ctx.moveTo(...from);
        ctx.lineTo(...to);
      }
    }
  }
  ctx.lineCap = 'round';
  for (const [colour, width] of [['rgba(0,0,0,.6)', 5], [START_LINE, 2]]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** The numbers of the land to buy over a plan turned clockwise: those of `keys` («bx,by»). */
function drawNumbers(ctx, cell, keys) {
  const height = GRID.size * cell;
  ctx.save();
  ctx.font = `600 ${Math.max(10, Math.round(cell * 1.4))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  // Round joins: a miter join spikes at a glyph's sharp corners (the «2»'s tail).
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#fff';
  for (const [key, n] of NUMBERS) {
    if (!keys.has(key)) continue;
    const [bx, by] = key.split(',').map(Number);
    // The block's centre in tiles, then turned: (x, y) → (height − y, x).
    const cx = (bx + 0.5) * GRID.block * cell, cy = (by + 0.5) * GRID.block * cell;
    ctx.strokeText(String(n), height - cy, cx);
    ctx.fillText(String(n), height - cy, cx);
  }
  ctx.restore();
}

// Tiles without an entity by tile code; entities by building type, then by kind.
// The land's labels: `plan-kind-<key>` of the dictionary.
const KINDS = {
  free: '#d9e4c8',
  locked: '#5b6170',
  blocked: '#8a8f9c',
  main_building: '#90bd3b',
  impediment: '#5c3009',
  residential: '#ffd200',
  production: '#307cdb',
  goods: '#d6336c',
  military: '#000044',
  culture: '#9a63cd',
  decoration: '#27ae60',
  street: '#b0a48a',
};

// One colour per building type the model builds, by its part: houses warm, production green to blue, culture violet to
// pink. Chosen by a search (2026-12-25): any two that stand on one map differ, to colour-blind eyes too (OKLab ΔE at
// least 15, 9 under protanopia and deuteranopia) — a changed one is to be checked against the others.
const TYPES = {
  H_GuildRaidsEarlyMiddleAge_Townhall: '#90bd3b',
  W_GuildRaidsLateMiddleAge_Residential1: '#ffd200',
  W_GuildRaidsEarlyMiddleAge_Residential1: '#bd791d',
  W_GuildRaidsEarlyMiddleAge_Residential2: '#ff9fa2',
  W_GuildRaidsHighMiddleAge_Residential1: '#e8d26a',
  W_GuildRaidsEarlyMiddleAge_Residential3: '#b62d33',
  W_GuildRaidsHighMiddleAge_Residential3: '#d9483b',
  W_GuildRaidsLateMiddleAge_Residential3: '#8f2635',
  W_GuildRaidsLateMiddleAge_Brewery: '#3de3ff',
  W_GuildRaidsEarlyMiddleAge_Bakery: '#307cdb',
  W_GuildRaidsHighMiddleAge_Alchimist: '#0c9a77',
  W_GuildRaidsHighMiddleAge_Doctor: '#5e2ba5',
  W_GuildRaidsHighMiddleAge_Church: '#bf9bfd',
  W_GuildRaidsLateMiddleAge_Palace: '#e07ad8',
  W_GuildRaidsEarlyMiddleAge_Pranger: '#f0a0ef',
  W_GuildRaidsLateMiddleAge_Cartographer: '#9a63cd',
  I_GuildRaidsEarlyMiddleAge_Impediment1: '#5c3009',
  I_GuildRaidsEarlyMiddleAge_Impediment2: '#5c3009',
};

const kindKey = e => (e.kind === 'generic_building' ? e.buildingType ?? e.kind : e.kind);

function hashColour(key = 'unknown') {
  let h = 0;
  for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 55% 55%)`;
}

const kindColour = key => KINDS[key] ?? hashColour(key);
/** A building's name in the page's language by its type (the game's own name where the dictionary has none). */
export function buildingName(e) {
  const key = `building-${e.type}`;
  const name = t(key);
  return name === key ? e.name ?? e.type : name;
}

/** A building's colour on the plan by its type. */
export const entityColour = e => TYPES[e.type] ?? kindColour(kindKey(e));

/** The corner of a building under construction: dark on a light colour, light on a dark one (white alone was lost on the
 * yellow, pink and cyan: 2026-12-25, player). A colour not written `#rrggbb` (`hashColour`) is a middle one: light. */
export function cornerOn(colour) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.75)';
}

/** Marks a building `w` px wide at (x, y) as under construction: its lower right corner as the plan shows (turned
 * clockwise: its x end, its y start). Not a hatch: on a phone's small buildings any lines are noise (2026-12-25, player). */
function corner(ctx, x, y, w, side) {
  ctx.beginPath();
  ctx.moveTo(x + w - 1 - side, y + 1);
  ctx.lineTo(x + w - 1, y + 1);
  ctx.lineTo(x + w - 1, y + 1 + side);
  ctx.fill();
}

function legend(container, items) {
  container.replaceChildren(...items.map(([colour, text]) => el('span', {}, el('i', { style: `background:${colour}` }), text)));
}

function outline(ctx, e, cell) {
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect((e.x - GRID.x0) * cell + 0.5, (e.y - GRID.y0) * cell + 0.5, (e.w ?? 1) * cell - 1, (e.h ?? 1) * cell - 1);
}

/** Buildings rushed for shards on a frame's turn (`rushed`): the colour of their frame and the legend's words. */
const RUSHED = {
  construction: { colour: '#22d3ee', get label() { return t('plan-rushed-construction'); } },
  production: { colour: '#d946ef', get label() { return t('plan-rushed-production'); } },
};

/** An entity's rushes on the frame's turn, in the order their frames are drawn. */
const rushes = e => (e.rushed === 'both' ? ['construction', 'production'] : e.rushed ? [e.rushed] : []);

/**
 * A model frame (or a start plan): `blocks` (7 rows: S/X open, I impediment, . locked, B none) and `entities`
 * ({type, name, x, y, w, h, kind, buildingType, state}); `lockedImpediments` ({type, x, y, w, h}): on the land to buy.
 * `numbers`: all the land to buy numbered, or none (false), or only the blocks of a list `[{x, y}]` — the land open at the
 * start is then outlined; `density`: pixels drawn a pixel of the page's (the screen's own).
 */
export function drawFrame(canvas, legendBox, frame, { cell = 16, numbers = true, density } = {}) {
  const size = GRID.size * cell;
  const ctx = sized(canvas, size, size, density);
  ctx.save();
  turn(ctx, size);
  for (let by = 0; by < 7; by++) {
    for (let bx = 0; bx < 7; bx++) {
      const c = frame.blocks?.[by]?.[bx] ?? 'B';
      ctx.fillStyle = kindColour(c === 'S' || c === 'X' ? 'free' : c === 'B' ? 'blocked' : 'locked');
      ctx.fillRect(bx * 4 * cell, by * 4 * cell, 4 * cell, 4 * cell);
    }
  }
  ctx.strokeStyle = 'rgba(127,127,127,.6)';
  for (let i = 0; i <= 7; i++) {
    ctx.beginPath(); ctx.moveTo(i * 4 * cell, 0); ctx.lineTo(i * 4 * cell, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * 4 * cell); ctx.lineTo(size, i * 4 * cell); ctx.stroke();
  }
  const counts = new Map();
  for (const e of [...(frame.entities ?? []), ...(frame.lockedImpediments ?? [])]) {
    const x = (e.x - GRID.x0) * cell, y = (e.y - GRID.y0) * cell;
    ctx.fillStyle = entityColour(e);
    ctx.fillRect(x + 1, y + 1, e.w * cell - 2, e.h * cell - 2);
    if (e.state === 'Construction') {
      ctx.fillStyle = cornerOn(entityColour(e));
      corner(ctx, x, y, e.w * cell, cell * 0.75);
    }
    outline(ctx, e, cell);
    // Rushed for shards on this turn: a thick frame of each rush's colour (both: construction outside).
    rushes(e).forEach((kind, i) => {
      ctx.strokeStyle = RUSHED[kind].colour;
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 3 + 4 * i, y + 3 + 4 * i, e.w * cell - 6 - 8 * i, e.h * cell - 6 - 8 * i);
      ctx.lineWidth = 1;
    });
    // One legend entry per colour and name (both impediment types read «Препятствие»).
    const name = buildingName(e);
    const key = `${entityColour(e)}|${name}`;
    const c = counts.get(key) ?? { colour: entityColour(e), name, n: 0, rank: e.type?.startsWith('I_') ? 1 : 0 };
    c.n++;
    counts.set(key, c);
  }
  const listed = Array.isArray(numbers);
  if (listed) outlineStart(ctx, cell);
  ctx.restore();
  // Over everything: the numbers.
  if (numbers) drawNumbers(ctx, cell, new Set(listed ? numbers.map(blockOf) : NUMBERS.keys()));
  // The legend: the buildings, the impediments, then what the land is (2026-12-25, player).
  const items = [...counts.values()].sort((a, b) => a.rank - b.rank || b.n - a.n).map(c => [c.colour, `${c.name} ×${c.n}`]);
  items.push(...['free', 'locked', 'blocked'].map(k => [kindColour(k), t(`plan-kind-${k}`)]));
  legend(legendBox, items);
  if (listed) legendBox.append(el('span', {}, el('i', { class: 'start-land' }), t('plan-start-land')));
  for (const [kind, r] of Object.entries(RUSHED)) {
    if ((frame.entities ?? []).some(e => rushes(e).includes(kind))) legendBox.append(el('span', {}, el('i', { style: `background:transparent;outline:4px solid ${r.colour};outline-offset:-4px` }), r.label));
  }
  if ((frame.entities ?? []).some(e => e.state === 'Construction')) {
    legendBox.append(el('span', {}, el('i', { style: 'background:linear-gradient(135deg,#8a8f9c 58%,#fff 58%)' }), t('plan-construction')));
  }
}
