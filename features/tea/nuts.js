// "Lạc với hạt dưa" as a table: everyone has a tray of their own, filled alike, on one clock, and the last one she has not
// thrown out wins. A tap counts at the moment it was made; ten right in a row throw shells over the leader's tray.
const crypto = require('node:crypto');
const { ArcadeError } = require('./arcade');
const R = require('../../public/tea/nuts-rules').TeaNutsRules;

const READY_MS = 4500;
const GRACE_MS = 2500;      // how long a touch may be on its way before silence counts as doing nothing
const COVER_MS = 2000, COVERED = 3;
const AHEAD_MS = 250;       // a phone's idea of the time may be this much early

function create({ players, names, tableId, at, rng = Math.random }) {
  if (players.length < 2) throw new ArcadeError(409, 'You need someone to play against.', 'need_players');
  const seed = Math.floor(rng() * 2 ** 31);
  return {
    id: crypto.randomUUID(), version: 0, status: 'active', tableId, names, result: null, finishedAt: 0, seed, startAt: at + READY_MS, throws: [], thrown: 0,
    players: players.map(id => ({ id, run: R.start(seed), taps: 0, late: 0, coverUntil: 0, left: false })), rng,
  };
}
const find = (row, id) => row.players.find(player => player.id === id);
const alive = row => row.players.filter(player => !player.run.out);
// Only what the others have to see at once is worth a message to everybody.
const loud = events => events.some(event => event.type !== 'placed' && event.type !== 'shake' && event.type !== 'turn');

function throwShells(row, from, at) {
  const [target] = alive(row).filter(player => player !== from && player.coverUntil <= at).sort((a, b) => b.run.placed - a.run.placed || a.run.scolds - b.run.scolds);
  if (!target) return;
  target.coverUntil = at + COVER_MS;
  const slots = [0, 1, 2, 3, 4, 5]; while (slots.length > COVERED) slots.splice(Math.floor(row.rng() * slots.length), 1);
  row.throws.push({ n: ++row.thrown, from: from.id, to: target.id, at, slots }); row.throws = row.throws.slice(-6); row.version++;
}
// said: { taps: [[ms, slot], …], at: ms }. at says "this is my time, and you have had all my touches until now".
function input(row, walletId, said, at) {
  const player = row?.status === 'active' ? find(row, walletId) : null; if (!player) throw new ArcadeError(409, 'This is not your game.', 'not_in_nuts');
  const now = at - row.startAt; if (now < -AHEAD_MS) throw new ArcadeError(409, 'Not yet.', 'nuts_wait');
  const taps = said?.taps ?? [];
  if (!Array.isArray(taps) || taps.length > 60 || taps.some(item => !Array.isArray(item) || !Number.isInteger(item[0]) || !Number.isInteger(item[1]) || item[1] < 0 || item[1] >= R.SLOTS) || (said.at !== undefined && !Number.isInteger(said.at))) throw new ArcadeError(400, 'That is not a nut.', 'bad_tap');
  const { run } = player;
  for (const [t, slot] of taps) {
    if (run.out) break;
    // Too late to count when it was made: it counts now, and the page is told that its picture is not the right one any more.
    const when = Math.max(run.now, Math.min(t, now + AHEAD_MS)); if (when !== t) { player.late++; row.version++; }
    player.taps++; const events = R.tap(run, slot, when); if (loud(events)) row.version++;
    if (events.some(event => event.type === 'placed' && event.streak % R.STREAK === 0)) throwShells(row, player, at);
  }
  if (said?.at !== undefined && loud(R.advance(run, Math.min(said.at, now + AHEAD_MS)))) row.version++;
  settle(row, at);
  return { id: walletId, run, taps: player.taps };
}
// Over once one is left, and nobody else can still turn out to have lasted longer.
function settle(row, at) {
  if (row.status !== 'active') return;
  const left = alive(row); if (left.length > 1) return;
  const last = Math.max(0, ...row.players.filter(player => player.run.out).map(player => player.run.outAt));
  if (left.length && left[0].run.now < last) return;
  const lasted = row.players.filter(player => !player.left), end = Math.max(...lasted.map(player => player.run.out ? player.run.outAt : R.END)), best = lasted.filter(player => (player.run.out ? player.run.outAt : R.END) === end), most = Math.max(...best.map(player => player.run.placed));
  finish(row, 'last', at, best.filter(player => player.run.placed === most).map(player => player.id));
}
function step(row, at) {
  if (row.status !== 'active') return false;
  const { version } = row, now = at - row.startAt - GRACE_MS;
  if (now > 0) { for (const { run } of row.players) if (!run.out && loud(R.advance(run, now))) row.version++; settle(row, at); }
  return row.version !== version;
}
function leave(row, walletId, at) {
  const player = row?.status === 'active' ? find(row, walletId) : null; if (!player || player.left) return false;
  player.left = true; if (!player.run.out) { player.run.out = 'left'; player.run.outAt = player.run.now; }
  row.version++; const here = row.players.filter(item => !item.left);
  if (here.length < 2) return finish(row, 'left', at, here.map(item => item.id));
  settle(row, at); return true;
}
function finish(row, reason, at, winners = []) {
  if (row.status !== 'active') return false;
  row.status = 'finished'; row.result = { reason, winners: reason === 'server_restart' ? [] : winners }; row.version++; return true;
}
// Who is gone does nothing, and is thrown out soon enough. Nothing to keep track of.
const away = () => false, back = () => false;

function view(row, at) {
  if (!row) return null;
  return {
    id: row.id, version: row.version, status: row.status, tableId: row.tableId, startAt: row.startAt, serverNow: at, result: row.result, throws: row.throws,
    players: row.players.map(({ id, run, taps, late, coverUntil, left }) => ({ id, name: row.names[id], run, taps, late, coverUntil, left })),
  };
}

module.exports = { create, step, input, leave, away, back, finish, view, READY_MS, GRACE_MS, COVER_MS };
