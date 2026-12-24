// Writes the knife's part for one run of "Đậu phụ né dao". Every beat leaves a place where a whole block is safe, and the
// next safe place can always be reached by someone who starts moving a quarter of a second after seeing the mark.
const { TICKS, LIMIT, SIDE, follow } = require('../../public/tea/tofu-rules').TeaTofuRules;

const STAGE = 11 * TICKS, LEAD = 1.4 * TICKS, END = 5 * STAGE;      // 55 seconds
const REACT = 15;                                                    // ticks before a hand moves
const STAGES = ['chop', 'cross', 'scissors', 'dark', 'mince'];
const lerp = (a, b, t) => a + (b - a) * t;
const short = value => Math.round(value * 100) / 100;

// How far a block gets in so many ticks when it starts from rest.
const REACH = [0];
{ let x = -LIMIT; for (let n = 1; n < 90; n++) { x = follow(x, LIMIT); REACH.push(x + LIMIT); } }
const reach = ticks => REACH[Math.max(0, Math.min(REACH.length - 1, Math.floor(ticks)))] * .96;

function write(rng = Math.random) {
  const beats = [], pick = (low, high) => low + (high - low) * rng(), coin = () => rng() < .5 ? -1 : 1;
  let safe = 0, free = 0;          // where a whole block is safe now, and from which tick it may leave
  const clear = (x, line, room) => Math.abs(x - line.x) >= SIDE + Math.abs(line.s) * SIDE + room;
  const add = (at, warn, stage, kind, lines, to, more = {}) => {
    beats.push({ at: Math.round(at), warn: Math.round(warn), stage, kind, lines: lines.map(({ x, s = 0, side = 0 }) => ({ x: short(x), s: short(s), side })), safe: short(to), ...more });
    safe = short(to); free = Math.round(at);
  };
  const time = (at, warn) => Math.round(at) - Math.max(free, Math.round(at) - Math.round(warn) + REACT);
  // One blade through or near the place that was safe until now, and the nearest place that is safe from it.
  function blade(at, warn, slope, room) {
    const far = reach(time(at, warn));
    for (let tries = 0; tries < 60; tries++) {
      const line = { x: short(Math.max(-LIMIT - 2, Math.min(LIMIT + 2, safe + pick(-4, 4) * (tries < 40 ? 1 : 2)))), s: short(pick(-slope, slope)), side: 0 };
      const gap = SIDE + Math.abs(line.s) * SIDE + room, options = [line.x - gap, line.x + gap].filter(x => Math.abs(x) <= LIMIT && Math.abs(x - safe) <= far);
      if (!options.length) continue;
      const to = options.length > 1 && rng() < .5 ? options[1] : options[0];
      // Not always the bare minimum: leaving some beats wide keeps the middle and the edges both dangerous.
      const push = to + Math.sign(to - line.x) * pick(0, 2.5), end = Math.abs(push) <= LIMIT && Math.abs(push - safe) <= far ? push : to;
      return { line, to: end };
    }
    return { line: { x: safe > 0 ? safe - SIDE - room - 1 : safe + SIDE + room + 1, s: 0, side: 0 }, to: safe };
  }

  for (let stage = 0; stage < 5; stage++) {
    const from = stage * STAGE + (stage ? .5 * TICKS : LEAD), until = (stage + 1) * STAGE - (stage === 4 ? 1.1 * TICKS : .2 * TICKS);
    const kind = STAGES[stage], along = at => (at - from) / (until - from);
    if (kind === 'chop') for (let at = from + 40; at < until; at += lerp(56, 38, along(at))) {
      const warn = lerp(54, 36, along(at)), { line, to } = blade(at, warn, .5, .25);
      add(at, warn, stage, kind, [line], to);
    }
    if (kind === 'cross') for (let at = from + 40; at < until; at += lerp(68, 50, along(at))) {
      // The left knife, and the right one a breath later from the other slant.
      const warn = lerp(48, 35, along(at)), turn = coin();
      for (const [late, way] of [[0, turn], [21, -turn]]) {
        const { line, to } = blade(at + late, warn, .1, .25), slope = way * pick(.35, .8), room = SIDE + Math.abs(slope) * SIDE + .25;
        const want = line.x + Math.sign(to - line.x || 1) * room, fits = Math.abs(want) <= LIMIT && Math.abs(want - safe) <= reach(time(at + late, warn));
        add(at + late, warn, stage, kind, [fits ? { ...line, s: slope } : line], fits ? want : to);
      }
    }
    if (kind === 'scissors') for (let at = from + 46; at < until; at += lerp(56, 42, along(at))) {
      const warn = lerp(46, 34, along(at)), room = lerp(1, .5, along(at)), far = Math.min(13, reach(time(at, warn)));
      let to = safe + coin() * pick(4, far); if (Math.abs(to) > LIMIT - .5) to = safe - Math.sign(to) * pick(4, far);
      to = Math.max(-LIMIT + .5, Math.min(LIMIT - .5, to));
      add(at, warn, stage, kind, [{ x: to - SIDE - room, side: -1 }, { x: to + SIDE + room, side: 1 }], to);
    }
    if (kind === 'dark') for (let at = from + 60; at < until; at += lerp(54, 40, along(at))) {
      const warn = lerp(58, 46, along(at)), { line, to } = blade(at, warn, .4, .4);
      add(at, warn, stage, kind, [line], to, { seen: Math.round(lerp(18, 12, along(at))) });
    }
    if (kind === 'mince') {
      // Blades everywhere but in one lane, and the lane wanders: along, back, and now and then a feint.
      let way = safe > 0 ? -1 : 1;
      for (let at = from + 40; at < until; at += lerp(28, 19, along(at))) {
        const warn = lerp(44, 27, along(at)), far = Math.min(6, reach(time(at, warn)));
        if (rng() < .18) way = -way;
        let to = safe + way * pick(Math.min(2.4, far), far);
        if (Math.abs(to) > LIMIT - .2) { way = -way; to = Math.max(-LIMIT + .2, Math.min(LIMIT - .2, safe + way * pick(Math.min(2.4, far), far))); }
        const lines = [];
        for (let x = to - SIDE - .7; x > -LIMIT - SIDE; x -= 3.4) lines.push({ x });
        for (let x = to + SIDE + .7; x < LIMIT + SIDE; x += 3.4) lines.push({ x });
        add(at, warn, stage, kind, lines, to);
      }
    }
  }
  return beats;
}

module.exports = { write, STAGES, STAGE, END, REACT, reach };
