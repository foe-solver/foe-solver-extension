// The game's own pictures, as the site shows them. In the code itself (tools/lib/extension-build.mjs), not files of their own: the
// window belongs to the game's page, which could not load them.
import { el } from '../server/web/lib.js';
import build from '../server/web/pictures/building-time.webp';
import donations from '../server/web/pictures/donations.webp';
import expansion from '../server/web/pictures/expansion.webp';
import fights from '../server/web/pictures/fights.webp';
import goods from '../server/web/pictures/goods.webp';
import goodsBuildings from '../server/web/pictures/goods-buildings.webp';
import harvest from '../server/web/pictures/harvest.webp';
import points from '../server/web/pictures/points.webp';
import qa from '../server/web/pictures/qa.webp';
import qaCapacity from '../server/web/pictures/qa-capacity.webp';
import qaPerHour from '../server/web/pictures/qa-per-hour.webp';
import shards from '../server/web/pictures/shards.webp';
import time from '../server/web/pictures/time.webp';
import move from './pictures/move.webp';
import remove from './pictures/remove.webp';
import sell from './pictures/sell.webp';

const PICTURES = { build, donations, expansion, fights, goods, goodsBuildings, harvest, points, qa, qaCapacity, qaPerHour, shards, time, move, remove, sell };

/** A picture beside the words that say the same. */
export const icon = name => el('img', { class: 'icon', src: PICTURES[name], alt: '' });

/** What is done in a step, by its words (`extension-step-*` of the server's). */
const STEPS = {
  collect: 'harvest', sell: 'sell', 'sell-ready': 'sell', build: 'build', finish: 'shards', 'build-finish': 'build', rush: 'shards',
  'rush-collect': 'shards', move: 'move', goods: 'goods', 'goods-new': 'goodsBuildings', 'goods-finish': 'goodsBuildings',
  'goods-building': 'goodsBuildings', 'sell-goods-building': 'sell', 'expand-goods': 'expansion', 'expand-shards': 'expansion', remove: 'remove',
  'qa-packs': 'qa', wait: 'time',
};
/** The picture of a step's action; of one this version does not know, none. */
export const stepIcon = ({ key }) => {
  const name = STEPS[key.replace('extension-step-', '')];
  return name ? [icon(name)] : [];
};
