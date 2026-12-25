// Shared channel. The server keeps play GRACE behind real time to sort strikes by touch
// time. The tug has its own clock, so every player gets the full two seconds.
const crypto = require('node:crypto');
const { ArcadeError } = require('./arcade');
const R = require('../../public/tea/chopsticks-rules').TeaChopsticksRules;
const READY_MS = 4500;

function create({ players, names, tableId, at, rng = Math.random }) {
  if (players.length < 2 || players.length > 8) throw new ArcadeError(409, 'Need 2–8 players.', 'need_players');
  const run = R.start(Math.floor(rng() * 2 ** 31), players);
  return { id: crypto.randomUUID(), version: 0, status: 'active', tableId, names, result: null, finishedAt: 0,
    run, players: run.players, startAt: at + READY_MS, dirty: false, sentAt: at };
}
function finish(row, reason, at) {
  if (row.status !== 'active') return false;
  const here = row.players.filter(p => !p.left), best = Math.max(...here.map(p => p.score));
  const winners = reason === 'server_restart' ? [] : here.filter(p => p.score === best).map(p => p.id);
  row.result = { winners, reason }; row.status = 'finished'; row.version++; return true;
}
function step(row, at) {
  if (row.status !== 'active') return false;
  const { run } = row, version = run.version;
  R.advance(run, at - row.startAt - R.GRACE);
  if (run.out) return finish(row, run.out, at);
  if (version === run.version && !(row.dirty && at - row.sentAt >= 100)) return false;
  row.version++; row.dirty = false; row.sentAt = at; return true;
}
function input(row, id, msg, at) {
  const p = row.players.find(p => p.id === id);
  if (!p || !R.alive(p) || row.status !== 'active' || msg?.game !== row.id) return;
  const { t, x, lane, tug } = msg, now = at - row.startAt, run = row.run;
  if (!Number.isInteger(t) || t < 0 || t > now + 80 || (tug === undefined && !R.valid(t, lane, x)))
    throw new ArcadeError(400, 'Invalid catch.', 'bad_tap');
  if (now - t > R.GRACE) { p.late = (p.late || 0) + 1; row.version++; return; }
  if (tug === undefined) {
    R.tap(run, p, t, lane, x);
    return;
  }
  const duel = run.tugs.find(c => c.item.id === tug && c.ids.includes(id));
  if (!duel || t < duel.start || t >= duel.until) return;
  const i = duel.ids.indexOf(id);
  if (t - duel.last[i] < 50) return;
  duel.last[i] = t; duel.taps[i]++; row.dirty = true;
}
function leave(row, id, at) {
  const p = row.players.find(p => p.id === id);
  if (!p || p.left || row.status !== 'active') return false;
  p.left = true; row.version++;
  if (row.players.filter(p => !p.left).length < 2) return finish(row, 'left', at);
  step(row, at); return true;
}
function view(row, at) {
  if (!row) return null;
  const { id, version, status, tableId, startAt, result, run } = row;
  const taken = {};
  for (const item of run.items) if (run.taken[item.id] && item.exit > run.now) taken[item.id] = true;
  // Keep a single claim visible while another player can still challenge it.
  for (const c of run.claims) if (c.ids.length === 1) delete taken[c.item.id];
  return {
    id, version, status, tableId, startAt, result, serverNow: at, seed: run.seed, taken,
    players: row.players.map(p => ({ ...p, name: row.names[p.id] })),
    claims: run.claims.map(c => ({ ids: c.ids, item: c.item.id })),
    tugs: run.tugs.map(({ item, ids, taps, start, until }) => ({ item: item.id, ids, taps, start, until })),
  };
}
module.exports = { create, step, input, leave, finish, view, away: () => false, back: () => false, READY_MS };
