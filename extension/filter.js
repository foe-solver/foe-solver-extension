// What of the game's traffic leaves the player's computer: the quantum settlement, the account's resources and boosts
// that are the settlement's, the player's own row of the guild's ranking, the quantum pass's free lane. Everything not named here stays: the other services, methods and fields, the other cities, the
// player's id. What the player does is told only while the settlement is shown: every city uses the same calls.
//
// A classic script (a content script is no module): page.js, run right after it and before any script of the game,
// takes `foeSolver` and removes it.
(() => {
  const GRID = 'guild_raids';
  /** Calls of an exchange at most, as the server takes them. */
  const MOST_CALLS = 100;

  // A shape copies what it names of a value; undefined: nothing of it.
  const scalar = type => v => (typeof v === type ? v : undefined);
  const [num, str, flag] = ['number', 'string', 'boolean'].map(scalar);
  const list = shape => v => (Array.isArray(v) ? v.map(x => shape(x)).filter(x => x !== undefined) : undefined);
  const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const fields = shapes => v => {
    if (!isObject(v)) return undefined;
    const sent = Object.entries(shapes).map(([key, shape]) => [key, shape(v[key])]);
    return Object.fromEntries(sent.filter(([, x]) => x !== undefined));
  };
  /** The numbers under the keys of one kind. */
  const numbers = keys => v =>
    (isObject(v) ? Object.fromEntries(Object.entries(v).filter(([key, n]) => keys.test(key) && typeof n === 'number')) : undefined);
  /** That there was a list, not what was in it. */
  const emptied = list(() => undefined);

  const resources = fields({ resources: numbers(/^guild_raids_/), __class__: str });
  /** An account's amounts; nothing when none of them is the settlement's. */
  const stock = v => {
    const sent = resources(v);
    return Object.keys(sent?.resources ?? {}).length ? sent : undefined;
  };
  const words = list(str);

  const product = fields({ type: str, flags: emptied, playerResources: resources, __class__: str });
  const entityFields = fields({
    id: num, cityentity_id: str, type: str, x: num, y: num, connected: num, level: num, bonuses: emptied, __class__: str,
    state: fields({
      next_state_transition_in: num, next_state_transition_at: num, __class__: str,
      current_product: fields({ name: str, production_time: num, asset_name: str, product: resources, __class__: str }),
      productionOption: fields({
        asset: str, name: str, time: num, products: list(product), instantFinishAllowed: flag, instantFinishCost: resources, __class__: str,
      }),
    }),
  });
  /** A building of the settlement: every city's come by the same calls, its own are told by their type. */
  const isOurs = v => typeof v?.cityentity_id === 'string' && v.cityentity_id.includes('_GuildRaids');
  const entities = list(v => (isOurs(v) ? entityFields(v) : undefined));
  const someEntities = v => {
    const ours = entities(v);
    return ours?.length ? ours : undefined;
  };

  const placement = fields({ gridId: str, content: str, sector: fields({ __enum__: str, value: str }), __class__: str });
  const settlement = fields({
    gridId: str, __class__: str, entities,
    unlocked_areas: list(fields({ x: num, y: num, width: num, length: num, __class__: str })),
    blocked_areas: list(fields({ x: num, y: num, __class__: str })),
    timeReductionConfig: fields({ __class__: str }),
    tilesets: list(fields({
      id: str, asset_id: str, type: str, width: num, length: num, available: flag, entity_levels: emptied, __class__: str,
      requirements: fields({ cost: resources, min_era: str, __class__: str }),
      abilities: list(fields({ allowedPlacements: list(placement), __class__: str })),
    })),
  });

  const boostFields = fields({ id: num, type: str, value: num, expireTime: num });
  const boost = v => (typeof v?.type === 'string' && v.type.startsWith('guild_raids_') ? boostFields(v) : undefined);

  const outpost = fields({
    id: num, content: str, name: str, gridId: str, __class__: str,
    populationResourceId: str, primaryResourceId: str, secondaryResourceId: str, goodsResourceIds: words,
    unlockedBuildings: words, impedimentRemovalCost: resources,
    moodLevels: list(fields({ id: str, name: str, threshold: num, productionFactor: num, affectedResourceProductions: words, __class__: str })),
    buildingSelectionOptions: fields({
      guildParticipantsAmount: num, __class__: str,
      buildingSelectionOptions: list(fields({
        id: str, buildingIds: words, selectableAmount: num, selectedBuildings: numbers(/^[A-Z]_GuildRaids/), __class__: str,
      })),
      selectionOptions: list(fields({
        groupId: str, selectableAmount: num, selectedSlots: list(num), __class__: str,
        slots: list(fields({ slotId: num, type: str, buildingIds: words, __class__: str })),
      })),
    }),
  });

  const bag = fields({ type: fields({ __enum__: str, value: str }), resources: stock });
  /** The buildings a collection or a started production has changed. */
  const updated = v => {
    const sent = fields({ updatedEntities: someEntities, militaryProducts: emptied, __class__: str })(v);
    return sent?.updatedEntities && sent;
  };
  /** Where an expansion was put and for what kind of price; not what it was paid with. */
  const expansions = list(fields({ type: str, expansion: fields({ x: num, y: num, width: num, length: num }) }));
  const ranking = fields({ rows: list(fields({ actionPoints: num, progressContribution: num, __class__: str })), __class__: str });

  /** The quantum pass: how far it is, and the free lane's steps. */
  const pass = fields({
    totalProgress: num, __class__: str,
    prizes: fields({
      __class__: str,
      grandPrizes: list(v => (v?.type === 'grand_prize'
        ? fields({ prizeId: num, totalNeedPoints: num, claimed: flag, type: str, reward: fields({ subType: str, amount: num, __class__: str }), __class__: str })(v)
        : undefined)),
    }),
  });

  /** The game's other events have passes of their own. */
  const isPass = context => /^guild_raids_\w*pass$/.test(context);
  /** A claim was answered, and by no error. */
  const claimed = (v, { claims }, id) => (claims.has(id) && !/error|exception/i.test(v?.__class__ ?? '') ? true : undefined);

  /** What the exchanges told so far (`pick` keeps it), of a page nothing is known of: `me`, the player's id, never sent;
   * `here`, whether the settlement is the city shown; `boosts`, the ids of the settlement's boosts, null from an answer in
   * the settlement that could not be read until they come whole; `steps`, the ids of the pass's free lane; `claims`, the
   * exchange's claims of it. */
  const unknown = () => ({ me: null, here: false, boosts: new Set(), steps: new Set(), claims: new Set() });

  /** The answers sent: what of the data of each. */
  const ANSWERS = new Map(Object.entries({
    'CityMapService.getCityMap': (v, known) => {
      known.here = v?.gridId === GRID;
      // Of another map its name alone: the settlement is left.
      return known.here ? settlement(v) : fields({ gridId: str })(v);
    },
    'CityMapService.placeBuilding': someEntities,
    'CityMapService.updateEntity': someEntities,
    'CityMapService.moveEntities': someEntities,
    'CityMapService.placeExpansion': (v, { here }) => (here ? flag(v) : undefined),
    'CityMapService.removeBuilding': (v, { here }) => (here ? emptied(v) : undefined),
    'CityProductionService.pickupProduction': updated,
    'CityProductionService.startProduction': updated,
    'GuildRaidsOutpostService.getOutpost': v => (v?.gridId === GRID ? outpost(v) : undefined),
    'GuildRaidsOutpostService.updateImpedimentRemovalCost': (v, { here }) => (here ? resources(v) : undefined),
    // The season's choice of buildings, made in the settlement.
    'GuildRaidsOutpostService.updateUnlockedBuildings': (v, { here }) => (here ? words(v) : undefined),
    'GuildRaidsService.getState': fields({
      endsAt: num, guildRaidsType: str, raidInstance: fields({ difficultyLevel: num, eraContext: str, expiresAt: num, __class__: str }), __class__: str,
    }),
    'GuildRaidsService.getMemberActivityOverview': (v, { me }) => {
      if (typeof me !== 'number' || !Array.isArray(v?.rows)) return undefined;
      const rows = v.rows.filter(row => row?.player?.player_id === me);
      return rows.length === 1 ? ranking({ ...v, rows }) : undefined;
    },
    'EventPassService.getOverview': (v, known) => {
      if (!isPass(v?.context)) return undefined;
      const sent = pass(v);
      known.steps = new Set(sent.prizes?.grandPrizes?.map(prize => prize.prizeId));
      return sent;
    },
    'EventPassService.claim': claimed,
    'EventPassService.claimAll': claimed,
    'ResourceService.getPlayerResourceBag': v => {
      const sent = v?.type?.value === 'PlayerMain' ? bag(v) : undefined;
      return sent?.resources && sent;
    },
    'ResourceService.getPlayerAutoRefills': stock,
    // They come with the page's load, and the main city with it. An empty list is sent too: there are none.
    'BoostService.getAllBoosts': (v, known) => {
      const sent = list(boost)(v);
      known.here = false;
      known.boosts = new Set(sent?.map(b => b.id));
      return sent;
    },
    'BoostService.addBoost': (v, known) => {
      const sent = boost(v);
      if (sent) known.boosts?.add(sent.id);
      return sent;
    },
    // An id alone: whose boost it was is known by the ones before.
    'BoostService.removeBoost': (v, known) => (known.boosts?.delete(v) ? v : undefined),
  }));

  /** The services that change a city: any call of theirs in the settlement but a question is told by its name, read or
   * not, so that the server knows the map it has is no longer right. */
  const CHANGING = ['CityMapService', 'CityProductionService', 'ImpedimentRemovalService'];
  const isChange = ({ requestClass, requestMethod }) =>
    CHANGING.includes(requestClass) && typeof requestMethod === 'string' && /^(?!get)\w{1,64}$/.test(requestMethod);

  const nameOf = call => `${call.requestClass}.${call.requestMethod}`;
  const named = ({ requestClass, requestMethod, requestId }) => ({ requestClass, requestMethod, requestId: num(requestId) });

  /** What was asked goes only where no answer tells it. */
  const ASKED = new Map(Object.entries({
    'CityMapService.removeBuilding': list(num),
    'CityMapService.placeExpansion': expansions,
    'ImpedimentRemovalService.remove': list(num),
    // Which were to be moved: the answer may have fewer.
    'CityMapService.moveEntities': list(list(fields({ entityId: num }))),
  }));

  /** A call as it is sent, if it is: by its name, some with what was asked. */
  function asked(call, known) {
    if (!isObject(call)) return undefined;
    if (nameOf(call) === 'CityMapService.getEntities' && Array.isArray(call.requestData) && call.requestData.includes('main')) {
      known.here = false;
      return { ...named(call), requestData: ['main'] };
    }
    if (call.requestClass === 'EventPassService' && ['claim', 'claimAll'].includes(call.requestMethod)) {
      const [context, prize] = Array.isArray(call.requestData) ? call.requestData : [];
      // A step of the other lane is not told of; the pass's window has shown whose each is.
      if (!isPass(context) || (call.requestMethod === 'claim' && !known.steps.has(prize))) return undefined;
      known.claims.add(call.requestId);
      return { ...named(call), requestData: list(num)([prize]) };
    }
    if (!known.here || !isChange(call)) return undefined;
    const requestData = ASKED.get(nameOf(call))?.(call.requestData);
    return { ...named(call), ...(requestData && { requestData }) };
  }

  function answered(answer, known) {
    if (!isObject(answer)) return undefined;
    const responseData = ANSWERS.get(nameOf(answer))?.(answer.responseData, known, answer.requestId);
    return responseData === undefined ? undefined : { ...named(answer), responseData };
  }

  /** The calls of a request that could not be read, as its answers name them. */
  function told(response) {
    const calls = response.filter(isObject).map(({ responseData, ...answer }) => {
      // Which city was asked for is told by its buildings alone.
      const main = nameOf(answer) === 'CityMapService.getEntities' && !someEntities(responseData);
      return { ...named(answer), ...(main && { requestData: ['main'] }) };
    });
    return calls.filter((c, i) => calls.findIndex(d => d.requestId === c.requestId && nameOf(d) === nameOf(c)) === i);
  }

  /** The player's id, by the settlement's own buildings in a response; null: it has none. */
  function owner(response) {
    const maps = response.filter(a => isObject(a) && nameOf(a) === 'CityMapService.getCityMap' && a.responseData?.gridId === GRID);
    const ids = new Set(maps.flatMap(a => list(e => (isOurs(e) ? num(e.player_id) : undefined))(a.responseData.entities) ?? []));
    return ids.size === 1 ? [...ids][0] : null;
  }

  /** What is sent of an exchange (`request` null: its body could not be read); null: nothing. `known` (`unknown`) goes on
   * with it, which city is shown as it does for the server (`City::apply` of its `traffic.rs`): by the
   * calls in their order, then by the answers in theirs. */
  function pick(request, response, known) {
    known.me = owner(response) ?? known.me;
    known.claims = new Set();
    const sent = {
      request: list(call => asked(call, known))(request ?? told(response)),
      response: list(answer => answered(answer, known))(response),
    };
    return sent.request.length || sent.response.length ? sent : null;
  }

  /** The answer that tells what a call did, where it is not the call's own (`is_told` of the server's `traffic.rs`). */
  const TOLD_BY = { completeProduction: 'updateEntity', instantFinish: 'updateEntity' };

  /** An exchange as exchanges of at most MOST_CALLS calls and answers each. Every call is in one of them, beside the
   * answer that tells what it did; one without such an answer goes with the call before it. */
  function parts({ request, response }) {
    if (Math.max(request.length, response.length) <= MOST_CALLS) return [{ request, response }];
    const chunks = all => Array.from({ length: Math.max(1, Math.ceil(all.length / MOST_CALLS)) }, (_, i) => all.slice(i * MOST_CALLS, (i + 1) * MOST_CALLS));
    const called = new Set(request.map(call => call.requestId));
    return chunks(request).flatMap((calls, i) => {
      const ids = new Set(calls.map(call => call.requestId));
      const theirs = response.filter(a => ids.has(a.requestId) || (i === 0 && !called.has(a.requestId)));
      const pieces = chunks(theirs).map(answers => ({ request: [], response: answers }));
      let at = 0;
      for (const call of calls) {
        const by = TOLD_BY[call.requestMethod] ?? call.requestMethod;
        const own = pieces.findIndex(({ response }) => response.some(a => a.requestId === call.requestId && a.requestMethod === by));
        if (own >= 0) at = own;
        pieces[at].request.push(call);
      }
      return pieces;
    });
  }

  globalThis.foeSolver = { pick, parts, unknown };
})();
