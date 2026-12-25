// "Đậu phụ né dao" as a table: one person holds the knives, everyone else is a block of tofu on the same board. Pure rules,
// like lift.js: the server owns the clock and every blade, each screen says where its own block was when a blade came down.
const crypto = require('node:crypto');
const { ArcadeError } = require('./arcade');
const R = require('../../public/tea/tofu-rules').TeaTofuRules;

const READY_MS = 4500, ROUND_MS = 35_000, SHOW_MS = 6000;
const GRACE_MS = 700;       // how long a landed blade waits to hear where a block was
const AWAY_MS = 12_000;     // gone this long and you are out of the game
const ROUNDS_BIG = 4;       // five or more players: this many rounds, cooks drawn by lot
// How long the mark is there before the blade, and how long before the same thing can be done again.
const TOOLS = Object.freeze({ cut: { warn: 800, rest: 900 }, grid: { warn: 1100, rest: 12_000 }, dark: { warn: 900, rest: 15_000, seen: 260 } });
const SLOPE = .8, LANE = R.SIDE + .8, STEP = 3.4;
const short = value => Math.round(value * 1000) / 1000;


function shuffled(list, rng) { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; }

function create({ players, names, tableId, at, rng = Math.random }) {
  if (players.length < 2) throw new ArcadeError(409, 'Someone has to be the tofu.', 'need_players');
  const row = {
    id: crypto.randomUUID(), version: 0, status: 'active', tableId, names, result: null, finishedAt: 0,
    cooks: shuffled(players, rng).slice(0, players.length > 4 ? ROUNDS_BIG : players.length), round: -1,
    players: players.map(id => ({ id, score: 0, last: 0, away: 0, x: 0, at, shape: null, left: 0 })), hits: [], cuts: [], used: {}, voided: false,
  };
  begin(row, at);
  return row;
}
const find = (row, id) => row.players.find(player => player.id === id);
const cookOf = row => row.cooks[row.round];
const tofus = row => row.players.filter(player => player.id !== cookOf(row));

function begin(row, at) {
  // A cook who has left is passed over.
  do row.round++; while (row.round < row.cooks.length && !find(row, cookOf(row)));
  if (row.round >= row.cooks.length) return finish(row, 'done', at);
  Object.assign(row, { phase: 'ready', startAt: at + READY_MS, phaseUntil: at + READY_MS, hits: [], cuts: [], used: {}, voided: false });
  row.players.forEach((player, n) => Object.assign(player, { x: 0, at, last: 0, shape: player.id === cookOf(row) ? null : R.block(), left: player.id === cookOf(row) ? 0 : 100 }));
  row.version++;
}
function finish(row, reason, at) {
  if (row.status !== 'active') return false;
  const best = Math.max(0, ...row.players.map(player => player.score));
  Object.assign(row, { status: 'finished', phase: 'over', hits: [], result: { reason, winners: reason === 'done' && best > 0 ? row.players.filter(player => player.score === best).map(player => player.id) : [], at } });
  row.version++;
  return true;
}
function endRound(row, at, voided = false) {
  const blocks = tofus(row), cook = find(row, cookOf(row));
  if (!voided && blocks.length) {
    for (const player of blocks) player.score += player.last = Math.round(player.left);
    if (cook) cook.score += cook.last = Math.round(100 - blocks.reduce((sum, player) => sum + player.left, 0) / blocks.length);
  }
  Object.assign(row, { phase: 'show', phaseUntil: at + SHOW_MS, hits: [], voided }); row.version++;
}

function strike(row, walletId, input, at) {
  if (row?.status !== 'active' || !find(row, walletId)) throw new ArcadeError(409, 'This is not your game.', 'not_in_tofu');
  if (cookOf(row) !== walletId) throw new ArcadeError(403, 'Someone else holds the knives.', 'not_cook');
  if (row.phase !== 'play') throw new ArcadeError(409, 'Not yet.', 'tofu_wait');
  const tool = Object.hasOwn(TOOLS, input?.tool) ? input.tool : '', x = Number(input?.x), s = Number(input?.s || 0);
  if (!tool || !Number.isFinite(x) || !Number.isFinite(s)) throw new ArcadeError(400, 'That is not a cut.', 'bad_cut');
  // A little early is the network bunching two presses together, not a cheat.
  if (at < (row.used[tool] || 0) - 60) throw new ArcadeError(409, 'That knife is not ready.', 'tofu_wait');
  if (at + TOOLS[tool].warn > row.phaseUntil) throw new ArcadeError(409, 'Too late.', 'tofu_wait');
  const middle = short(Math.max(-R.LIMIT, Math.min(R.LIMIT, x))), lines = [];
  if (tool === 'grid') {
    // Blades everywhere but in the lane that was pointed at.
    for (let to = middle - LANE; to > -R.HALF; to -= STEP) lines.push({ x: short(to), s: 0, side: 0 });
    for (let to = middle + LANE; to < R.HALF; to += STEP) lines.push({ x: short(to), s: 0, side: 0 });
  } else lines.push({ x: middle, s: short(Math.max(-SLOPE, Math.min(SLOPE, s))), side: 0 });
  row.used[tool] = Math.max(at, row.used[tool] || 0) + TOOLS[tool].rest;
  row.hits.push({ id: `${row.round}-${++row.version}`, kind: tool, at, landAt: at + TOOLS[tool].warn, seen: TOOLS[tool].seen || 0, lines, spots: {} });
}

// As far as a block can have slid since it was last heard of, with a little slack for a bumpy connection.
function place(player, x, at) {
  if (!Number.isFinite(x)) return player.x;
  const far = R.TOP * R.TICKS * (Math.max(0, at - player.at) + 120) / 1000;
  return Math.max(-R.LIMIT, Math.min(R.LIMIT, Math.max(player.x - far, Math.min(player.x + far, x))));
}
// Returns the new place to pass on to the others, or null when it is of no use.
function move(row, walletId, input, at) {
  const player = row?.status === 'active' && find(row, walletId);
  if (!player || !player.shape || (row.phase !== 'play' && row.phase !== 'ready')) return null;
  const hit = input?.hit && row.hits.find(item => item.id === input.hit);
  if (hit) {
    if (at < hit.landAt - 250 || Object.hasOwn(hit.spots, walletId)) return null;
    hit.spots[walletId] = short(place(player, Number(input.x), at));
    resolve(row, at);
    return null;
  }
  player.x = short(place(player, Number(input?.x), at)); player.at = at;
  return { id: walletId, x: player.x };
}
function resolve(row, at) {
  let changed = false;
  while (row.hits.length) {
    const hit = row.hits.reduce((first, item) => item.landAt < first.landAt ? item : first);
    const waiting = tofus(row).some(player => player.shape && !player.away && !Object.hasOwn(hit.spots, player.id));
    if (at < hit.landAt || (waiting && at < hit.landAt + GRACE_MS)) break;
    for (const player of tofus(row)) {
      if (!player.shape) continue;
      const x = Object.hasOwn(hit.spots, player.id) ? hit.spots[player.id] : player.x, { shape, fell } = R.chop(player.shape, x, hit.lines);
      if (!fell.length) continue;
      player.left = R.percent(shape);
      // Too little left to be tofu any more: all of it goes.
      if (player.left < R.DEAD) { if (shape) fell.push({ shape, line: hit.lines[0] }); player.shape = null; player.left = 0; } else player.shape = shape;
      row.cuts.push({ id: player.id, hit: hit.id, at: hit.landAt, x, left: player.left, fell });
    }
    row.hits.splice(row.hits.indexOf(hit), 1); row.version++; changed = true;
  }
  return changed;
}

function step(row, at) {
  if (row.status !== 'active') return false;
  const version = row.version;
  for (const player of [...row.players]) if (player.away && at - player.away >= AWAY_MS) leave(row, player.id, at);
  if (row.status !== 'active') return true;
  if (row.phase === 'ready' && at >= row.phaseUntil) { Object.assign(row, { phase: 'play', phaseUntil: row.startAt + ROUND_MS }); row.version++; }
  if (row.phase === 'play') {
    resolve(row, at); row.cuts = row.cuts.filter(cut => at - cut.at < 2500);
    if (tofus(row).every(player => !player.shape) || (at >= row.phaseUntil && !row.hits.length)) endRound(row, at);
  } else if (row.phase === 'show' && at >= row.phaseUntil) begin(row, at);
  return row.version !== version;
}
function leave(row, walletId, at) {
  if (row?.status !== 'active' || !find(row, walletId)) return false;
  const cooking = cookOf(row) === walletId;
  row.players = row.players.filter(player => player.id !== walletId); row.version++;
  if (row.players.length < 2) return finish(row, 'left', at);
  if (cooking && row.phase !== 'show') endRound(row, at, true);
  return true;
}
function away(row, walletId, at) { const player = row && find(row, walletId); if (!player || player.away) return false; player.away = at; row.version++; return true; }
function back(row, walletId) { const player = row && find(row, walletId); if (!player?.away) return false; player.away = 0; row.version++; return true; }

const wire = shape => shape && shape.map(([x, y, cut]) => [short(x), short(y), cut]);
function view(row, at) {
  if (!row) return null;
  return {
    id: row.id, version: row.version, status: row.status, tableId: row.tableId, phase: row.phase, phaseUntil: row.phaseUntil, startAt: row.startAt,
    roundMs: ROUND_MS, round: row.round, rounds: row.cooks.length, cook: cookOf(row) || null, voided: row.voided, used: row.used, result: row.result, serverNow: at,
    players: row.players.map(player => ({ id: player.id, name: row.names[player.id], away: Boolean(player.away), x: player.x, shape: wire(player.shape), left: short(player.left), last: player.last, score: player.score })),
    hits: row.hits.map(({ spots, ...hit }) => hit),
    cuts: row.cuts.map(cut => ({ ...cut, left: short(cut.left), fell: cut.fell.map(part => ({ shape: wire(part.shape), line: part.line })) })),
  };
}

const input = (row, walletId, said, at) => said?.tool ? strike(row, walletId, said, at) : move(row, walletId, said, at);

module.exports = { create, step, input, strike, move, leave, away, back, finish, view, cookOf, TOOLS, READY_MS, ROUND_MS, SHOW_MS, GRACE_MS, AWAY_MS };
