// "Ca đêm nhà B7": the night-shift lift. Pure rules, like brawl.js: the server owns time and decides everything.
// A night is 14 calls. The doors open, people walk up the corridor, and whoever runs the lift decides when to close.
// Real neighbours are worth saving; one ghost aboard ends the night.
const crypto = require('node:crypto');

const ROUNDS = 14;
const BRIEF_MS = 8000;      // memorising the rule sheet: it is not shown again
const TRAVEL_MS = 3000;     // doors closing, the lift moving, the next floor
const CHANGE_MS = 6000;     // the one floor where the rules change and must be read again
const CHANGE_ROUND = 7;     // one sign is swapped before this call
const TELLS_PER_NIGHT = 4;
const LEFT_MAX = 2;         // leave a third neighbour behind and the block comes for you
const EMPTY_CLOSE_MS = 3000; // everyone is in and nobody else is coming
const PAUSE_LIMIT_MS = 45_000;
// Least time between the last neighbour and a ghost behind them: [first call, last call].
// The floor is what a phone on a slow line can still react to.
const GAP_MS = Object.freeze({ solo: [700, 420], table: [1300, 900] });
// Everything tightens as the night goes on: [first call, last call].
const FIRST_MS = [4600, 2900], WALK_MS = [4400, 2600], SPACING_MS = [850, 450], SHOW_MS = [1700, 800];
const RESIDENTS = Object.freeze(['xoi', 'shipper', 'congnhan', 'totruong', 'sinhvien', 'laocong', 'yta', 'baove', 'vanphong', 'banhmi']);
const CAST = 7; // how many of them live on tonight's floors
const TELLS = Object.freeze(['eyes', 'smile', 'neck', 'backwards', 'noshadow', 'floating', 'faceless', 'longneck', 'veil']);
const KILLS = Object.freeze(['lunge', 'ceiling', 'behind']);
// Frights between floors that cost nothing but your nerves.
const SCARES = Object.freeze(['window', 'flash', 'bang']);
const MAX_SCARES = 4;
const killOf = resident => KILLS[RESIDENTS.indexOf(resident) % KILLS.length];

class LiftError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; this.liftError = true; }
}

const between = (row, min, max) => min + Math.floor(row.rng() * (max - min + 1));
function take(row, list) { return list.splice(Math.floor(row.rng() * list.length), 1)[0]; }
const ramp = ([from, to], index) => Math.round(from + (to - from) * Math.min(1, index / (ROUNDS - 1)));
const clockAt = index => { const minutes = (23 * 60 + Math.round(index * 360 / ROUNDS)) % (24 * 60); return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`; };

function create({ players, names, tableId, at, rng = Math.random }) {
  const pool = [...TELLS];
  const row = {
    id: crypto.randomUUID(), tableId, players: [...players], names, mode: players.length === 1 ? 'solo' : 'table',
    voters: new Set(players), away: new Set(), rng, status: 'active', phase: 'brief', phaseUntil: at + BRIEF_MS,
    round: -1, floor: 1, people: [], votes: new Map(), lost: new Set(), returns: [], saved: 0, version: 1,
    openAt: 0, closedAt: 0, pausedAt: 0, result: null, createdAt: at, scare: null, scares: 0,
  };
  row.tells = Array.from({ length: TELLS_PER_NIGHT }, () => take(row, pool));
  row.spare = pool; row.notice = null; row.slam = null;
  const neighbours = [...RESIDENTS];
  row.cast = Array.from({ length: CAST }, () => take(row, neighbours));
  return row;
}

// Who walks up this time. Neighbours come first; anything that is not one of them walks behind.
function cast(row, index) {
  const alive = row.cast.filter(id => !row.lost.has(id));
  const due = row.returns.findIndex(entry => entry.round <= index);
  const returnee = due >= 0 ? row.returns.splice(due, 1)[0].resident : null;
  let ghost, reals;
  if (index === 0) { ghost = false; reals = 1; }
  else if (index === 1) { ghost = true; reals = 1; }
  else {
    ghost = !returnee && row.rng() < .55 + .3 * index / (ROUNDS - 1);
    reals = returnee ? between(row, 0, 1) : ghost ? between(row, 0, 2) : between(row, 1, 3);
  }
  const neighbours = [];
  while (neighbours.length < reals && alive.length) neighbours.push({ resident: take(row, alive), look: 'normal', ghost: false });
  const ghosts = [];
  if (returnee) ghosts.push({ resident: returnee, look: 'normal', ghost: true }); // left behind earlier: no tell, only memory
  if (ghost || (!neighbours.length && !ghosts.length)) {
    const faces = row.cast.filter(id => ![...neighbours, ...ghosts].some(person => person.resident === id));
    ghosts.push({ resident: take(row, faces), look: row.tells[between(row, 0, row.tells.length - 1)], ghost: true });
  }
  return [...neighbours, ...ghosts];
}

function startRound(row, at) {
  row.round++;
  const k = row.round, gap = ramp(GAP_MS[row.mode], k);
  let floor = between(row, 1, 8); if (floor >= row.floor) floor++;
  row.floor = floor; row.phase = 'open'; row.openAt = at; row.closedAt = 0; row.votes = new Map();
  let arrive = 0;
  row.people = cast(row, row.round).map((person, position, all) => {
    const behind = person.ghost && position > 0 && !all[position - 1].ghost;
    arrive = position === 0 ? at + ramp(FIRST_MS, k) + between(row, -300, 300)
      : arrive + (behind ? gap + between(row, 0, ramp([600, 150], k)) : ramp(SPACING_MS, k) + between(row, 0, 200));
    const walk = Math.min(ramp(WALK_MS, k) + between(row, -250, 250), arrive - at);
    // A ghost wears a neighbour's face until it is close: the sign only shows from revealAt.
    const revealAt = person.look === 'normal' ? arrive - walk : Math.max(arrive - walk, arrive - ramp(SHOW_MS, k));
    return { ...person, key: `${row.round}-${position}`, appearsAt: arrive - walk, revealAt, arriveAt: arrive, aboard: false };
  });
}

function finish(row, outcome, at, extra = {}) {
  if (row.status === 'finished') return false;
  row.status = 'finished'; row.phase = 'finished'; row.pausedAt = 0;
  row.result = { outcome, saved: row.saved, round: Math.max(0, row.round), clock: outcome === 'survived' ? '5:00' : clockAt(Math.max(0, row.round)), floor: row.floor, at, ...extra };
  row.version++;
  return true;
}

function close(row, at) {
  // Shutting one out is safe to show: it throws itself at the glass, so the view may say who it was.
  const out = row.people.find(person => person.ghost && !person.aboard);
  row.slam = out ? { round: row.round, key: out.key, resident: out.resident } : null;
  for (const person of row.people) {
    if (person.aboard || person.ghost) continue;
    // Shut out in the stairwell: they come back, and it is not them any more.
    row.lost.add(person.resident);
    if (row.round < ROUNDS - 1) row.returns.push({ resident: person.resident, round: row.round + between(row, 1, 2) });
  }
  row.closedAt = at;
  if (row.lost.size > LEFT_MAX) {
    const killer = [...row.lost].at(-1);
    return finish(row, 'dead', at, { killer, look: 'normal', kill: killOf(killer), held: [], cause: 'abandoned' });
  }
  if (row.round >= ROUNDS - 1) return finish(row, 'survived', at);
  row.phase = 'travel'; row.phaseUntil = at + TRAVEL_MS; row.version++;
  if (row.round + 1 === CHANGE_ROUND) {
    const slot = between(row, 0, row.tells.length - 1), out = row.tells[slot];
    row.tells[slot] = take(row, row.spare);
    row.notice = { round: CHANGE_ROUND, out, in: row.tells[slot] };
    row.phaseUntil = at + CHANGE_MS;
  }
  row.scare = null;
  if (row.round >= 1 && row.round + 1 !== CHANGE_ROUND && row.scares < MAX_SCARES && row.rng() < .4) {
    row.scares++;
    row.scare = { at: at + between(row, 900, 1700), kind: SCARES[between(row, 0, SCARES.length - 1)], face: row.cast[between(row, 0, row.cast.length - 1)] };
  }
  return true;
}

function arrive(row, person) {
  person.aboard = true;
  if (!person.ghost) { row.saved++; row.version++; return; }
  const held = [...row.votes].filter(([, choice]) => choice === 'hold').map(([id]) => row.names[id]);
  finish(row, 'dead', person.arriveAt, { killer: person.resident, look: person.look, kill: killOf(person.resident), held });
}

// Applies everything that was due up to `at`, in order, however late the tick is.
function step(row, at) {
  if (!row || row.status !== 'active') return false;
  if (row.pausedAt) return at - row.pausedAt >= PAUSE_LIMIT_MS ? finish(row, 'canceled', at, { reason: 'abandoned' }) : false;
  const version = row.version;
  while (row.status === 'active') {
    if (row.phase !== 'open') {
      if (at < row.phaseUntil) break;
      startRound(row, row.phaseUntil); row.version++; continue;
    }
    const next = row.people.filter(person => !person.aboard).sort((a, b) => a.arriveAt - b.arriveAt)[0];
    if (next) { if (next.arriveAt > at) break; arrive(row, next); continue; }
    const closeAt = Math.max(...row.people.map(person => person.arriveAt)) + EMPTY_CLOSE_MS;
    if (closeAt > at) break;
    close(row, closeAt);
  }
  return row.version !== version;
}

const present = row => [...row.voters].filter(id => !row.away.has(id));
const needed = row => Math.floor(present(row).length / 2) + 1;
function tally(row, at) {
  const here = present(row);
  if (row.status !== 'active' || row.phase !== 'open' || !here.length) return false;
  return here.filter(id => row.votes.get(id) === 'close').length >= needed(row) ? close(row, at) : false;
}

function vote(row, walletId, input, at) {
  if (!row || !row.voters.has(walletId)) throw new LiftError(403, 'This is not your shift.', 'not_on_shift');
  const choice = input?.choice;
  if ((choice !== 'close' && choice !== 'hold') || !Number.isSafeInteger(input?.round)) throw new LiftError(400, 'Invalid control.', 'bad_lift_input');
  step(row, at);
  // A press that lands after the doors moved on is simply late, not an error.
  if (row.status !== 'active' || row.phase !== 'open' || input.round !== row.round || row.votes.get(walletId) === choice) return false;
  row.votes.set(walletId, choice); row.version++;
  tally(row, at);
  return true;
}

// Disconnected players stop counting. With nobody left to press the button the night freezes.
function away(row, walletId, at) {
  if (!row || row.status !== 'active' || !row.voters.has(walletId) || row.away.has(walletId)) return false;
  step(row, at);
  if (row.status !== 'active') return true;
  row.away.add(walletId); row.votes.delete(walletId); row.version++;
  if (!present(row).length) row.pausedAt = at; else tally(row, at);
  return true;
}

function back(row, walletId, at) {
  if (!row || row.status !== 'active' || !row.away.delete(walletId)) return false;
  if (row.pausedAt) {
    const delta = at - row.pausedAt;
    row.pausedAt = 0; row.phaseUntil += delta; if (row.openAt) row.openAt += delta; if (row.closedAt) row.closedAt += delta;
    for (const person of row.people) { person.appearsAt += delta; person.revealAt += delta; person.arriveAt += delta; }
    if (row.scare) row.scare.at += delta;
  }
  row.version++;
  return true;
}

function leave(row, walletId, at) {
  if (!row || row.status !== 'active' || !row.voters.has(walletId)) return false;
  step(row, at);
  if (row.status !== 'active') return true;
  row.voters.delete(walletId); row.away.delete(walletId); row.votes.delete(walletId); row.version++;
  if (!row.voters.size) finish(row, 'canceled', at, { reason: 'left' });
  else if (!present(row).length) row.pausedAt ||= at;
  else tally(row, at);
  return true;
}

// Never carries who is a ghost, only what can be seen: face, look and where they are.
function view(row, at) {
  if (!row) return null;
  return {
    id: row.id, version: row.version, tableId: row.tableId, mode: row.mode, status: row.status, phase: row.phase,
    tells: [...row.tells], cast: [...row.cast].sort(), scare: row.scare ? { ...row.scare } : null,
    slam: row.phase === 'travel' && row.slam?.round === row.round ? { ...row.slam } : null,
    notice: row.phase === 'travel' && row.notice?.round === row.round + 1 ? { ...row.notice } : null, left: row.lost.size, leftMax: LEFT_MAX, round: row.round, rounds: ROUNDS, floor: row.floor, clock: clockAt(Math.max(0, row.round)),
    phaseUntil: row.phaseUntil, openAt: row.openAt, closedAt: row.closedAt, paused: Boolean(row.pausedAt), saved: row.saved,
    people: row.people.map(({ key, resident, look, appearsAt, revealAt, arriveAt, aboard }) => ({ key, resident, look, appearsAt, revealAt, arriveAt, aboard })),
    players: row.players.filter(id => row.voters.has(id)).map(id => ({ id, name: row.names[id], away: row.away.has(id), choice: row.votes.get(id) || null })),
    need: row.voters.size ? needed(row) : 0, result: row.result ? { ...row.result } : null, serverNow: at,
  };
}

module.exports = { LiftError, create, step, vote, away, back, leave, finish, view, killOf, ROUNDS, RESIDENTS, CAST, TELLS, KILLS, SCARES, BRIEF_MS, TRAVEL_MS, CHANGE_MS, CHANGE_ROUND, TELLS_PER_NIGHT, LEFT_MAX, EMPTY_CLOSE_MS, PAUSE_LIMIT_MS, GAP_MS };
