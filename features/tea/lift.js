// "Ca đêm nhà B7": the night-shift lift. Pure rules, like brawl.js: the server owns time and decides everything.
// A night is 14 calls. The doors open, people walk up the corridor, and whoever runs the lift decides when to close.
// Real neighbours are worth saving; one ghost aboard ends the night.
//
// One call, step by step:
//  1. The doors open. Neighbours walk in front; at most one thing that is not a neighbour comes, always last.
//  2. It drops its disguise (revealAt), or something breaks loose (ambush), with time left to act.
//  3. Someone presses Close. What counts is when they pressed on their own screen, not when it got here.
//  4. Whoever is stepping over the sill gets in; everybody else is shut out.
//  5. The report says what just happened, and a death always says why.
const crypto = require('node:crypto');

const ROUNDS = 14;
const BRIEF_MS = 8000;      // memorising the rule sheet: it is not shown again
const TRAVEL_MS = 3200;     // doors closing, the lift moving, the next floor
const FLOORS = 9, HOP = 3;  // it never goes further than this between two calls
const CHANGE_MS = 6000;     // the one floor where the rules change and must be read again
const CHANGE_ROUND = 7;     // one sign is swapped before this call
const TELLS_PER_NIGHT = 4;
const LEFT_MAX = 2;         // leave a third neighbour behind and the block comes for you
const EMPTY_CLOSE_MS = 3000; // everyone is in and nobody else is coming
const PAUSE_LIMIT_MS = 45_000;
// An open door is judged this far behind the clock, so a press has time to arrive before anything it would
// have stopped is final. A press may claim to be at most this old; a cheat gains no more than that.
const NET_MS = 700;
const SLIP_MS = 250;        // shut on somebody already in the doorway and they still make it in
// Least time between the last neighbour and a ghost behind them: [first call, last call]. Always more than SLIP_MS.
const GAP_MS = Object.freeze({ solo: [900, 600], table: [1500, 1100] });
// Everything tightens as the night goes on: [first call, last call].
const FIRST_MS = [4800, 3200], WALK_MS = [4600, 3000], SPACING_MS = [850, 500], SHOW_MS = [2000, 1200];
// Something bursts out of the building and runs for the doors. Burst to doorway: [first call, last call].
const RUSH_MS = Object.freeze({ solo: [1900, 1300], table: [2600, 2000] });
const DOOMED = 3;           // calls a night where it comes out in front of the neighbour and gets here first
const DOOMED_BY = [450, 650]; // and by how much
const TAKEN_MS = 2600;      // extra time at the glass to see what happens to whoever was shut out
const SLAM_MS = 700;        // and to see what was thrown at it
const AMBUSHES = Object.freeze({ ceiling: 'crawler', floor: 'crawler', wall: 'crawler', door: 'runner', blackout: 'runner' });
const MONSTERS = Object.freeze(['crawler', 'runner']);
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

// Where the lift goes next: another floor, a few up or down. Known while it travels, so the ride can be shown.
function nextFloor(row, from) {
  const near = Array.from({ length: FLOORS }, (_, index) => index + 1).filter(floor => floor !== from && Math.abs(floor - from) <= HOP);
  return near[between(row, 0, near.length - 1)];
}

function create({ players, names, tableId, at, rng = Math.random }) {
  const pool = [...TELLS];
  const row = {
    id: crypto.randomUUID(), tableId, players: [...players], names, mode: players.length === 1 ? 'solo' : 'table',
    voters: new Set(players), away: new Set(), rng, status: 'active', phase: 'brief', phaseUntil: at + BRIEF_MS,
    round: -1, floor: 1, people: [], votes: new Map(), lost: new Map(), returns: [], saved: 0, version: 1,
    openAt: 0, closedAt: 0, pausedAt: 0, result: null, report: null, seen: 0, createdAt: at, scare: null, scares: 0,
  };
  row.tells = Array.from({ length: TELLS_PER_NIGHT }, () => take(row, pool));
  row.spare = pool; row.notice = null; row.slam = null;
  const neighbours = [...RESIDENTS];
  row.cast = Array.from({ length: CAST }, () => take(row, neighbours));
  // One ambush in every pair of calls from the third on. A doomed one takes the first of its pair, so the
  // call after it is quiet and whoever was lost can walk up again. The pair with the rule change is never doomed.
  const pairs = [2, 4, 6, 8, 10, 12], open = pairs.filter(first => first + 1 !== CHANGE_ROUND), kinds = [];
  const doomed = Array.from({ length: DOOMED }, () => take(row, open));
  row.plan = new Map(pairs.map(first => {
    if (!kinds.length) kinds.push(...Object.keys(AMBUSHES));
    return [doomed.includes(first) ? first : first + between(row, 0, 1), { kind: take(row, kinds), doomed: doomed.includes(first) }];
  }));
  row.ambush = null; row.taken = null; row.left = 0; row.next = nextFloor(row, row.floor);
  return row;
}

// Who walks up this time. Neighbours come first; anything that is not one of them walks behind.
function cast(row, index) {
  const alive = row.cast.filter(id => !row.lost.has(id)), ambush = row.plan.get(index);
  if (ambush) return Array.from({ length: Math.min(alive.length, ambush.doomed ? 1 : between(row, 1, 2)) }, () => ({ resident: take(row, alive), look: 'normal', ghost: false }));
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
  row.floor = row.next; row.next = nextFloor(row, row.floor); row.phase = 'open'; row.openAt = at; row.closedAt = 0; row.votes = new Map(); row.seen = at; row.report = null;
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
  const plan = row.plan.get(k);
  row.ambush = null;
  if (!plan) return;
  // Chased: it comes in just behind them. Doomed: it gets here first, and the only way out is to shut the doors.
  const reach = plan.doomed ? arrive - between(row, ...DOOMED_BY) : arrive + gap + between(row, 0, ramp([500, 150], k));
  row.ambush = { ...plan, by: AMBUSHES[plan.kind], burstAt: reach - ramp(RUSH_MS[row.mode], k), arriveAt: reach };
}

function finish(row, outcome, at, extra = {}) {
  if (row.status === 'finished') return false;
  row.status = 'finished'; row.phase = 'finished'; row.pausedAt = 0;
  row.result = { outcome, saved: row.saved, round: Math.max(0, row.round), clock: outcome === 'survived' ? '5:00' : clockAt(Math.max(0, row.round)), floor: row.floor, at, ...extra };
  row.version++;
  return true;
}

function close(row, at) {
  for (const person of row.people) if (!person.ghost && !person.aboard && person.arriveAt <= at + SLIP_MS) { person.aboard = true; row.saved++; }
  const ambush = row.ambush, shutOut = row.people.filter(person => !person.aboard && !person.ghost);
  // Shutting one out is safe to show: it throws itself at the glass, so the view may say who it was.
  const out = row.people.find(person => person.ghost && !person.aboard) || (ambush && { key: 'ambush', resident: ambush.by });
  row.report = {
    round: row.round, home: row.people.filter(person => person.aboard).length, left: shutOut.map(person => person.resident),
    ghost: out ? { resident: out.resident, sign: out.key === 'ambush' ? 'ambush' : out.look === 'normal' ? 'returned' : out.look } : null, forced: false,
  };
  row.slam = out && !shutOut.length ? { round: row.round, key: out.key, resident: out.resident } : null;
  row.taken = null;
  // Nobody could have saved the doomed one once it was loose; every other time it was your choice.
  const forced = Boolean(shutOut.length && ambush?.doomed && at >= ambush.burstAt);
  row.report.forced = forced;
  for (const person of shutOut) {
    // Shut out in the stairwell: they come back on the next quiet call, and it is not them any more.
    row.lost.set(person.resident, row.round); if (!forced) row.left++;
    if (row.round < ROUNDS - 1) row.returns.push({ resident: person.resident, round: row.round + 1 });
  }
  row.closedAt = at;
  if (row.left > LEFT_MAX) {
    const killer = [...row.lost.keys()].at(-1);
    return finish(row, 'dead', at, { killer, look: 'normal', kill: killOf(killer), held: [], cause: 'abandoned' });
  }
  if (shutOut.length) {
    // By whatever was in the corridor with them; if nothing was, something in this building always is.
    const ghost = row.people.find(person => person.ghost && !person.aboard), kinds = Object.keys(AMBUSHES), kind = ghost ? 'ghost' : ambush?.kind || kinds[between(row, 0, kinds.length - 1)];
    const victim = shutOut.at(-1); // whoever was furthest from the doors
    row.taken = { round: row.round, key: victim.key, resident: victim.resident, kind, by: ghost ? ghost.resident : AMBUSHES[kind], byKey: ghost ? ghost.key : null, forced };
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
  if (row.taken) row.phaseUntil += TAKEN_MS;
  else if (row.round + 1 !== CHANGE_ROUND) {
    if (row.slam) row.phaseUntil += SLAM_MS;
    if (row.round < 1 || row.scares >= MAX_SCARES || row.rng() >= (row.slam ? .4 : .75)) return true;
    row.scares++;
    // One fright at a time: whatever is at the glass has gone by then.
    row.scare = { at: at + (row.slam ? between(row, 2700, 3100) : between(row, 1100, 1900)), kind: SCARES[between(row, 0, SCARES.length - 1)], face: row.cast[between(row, 0, row.cast.length - 1)] };
  }
  return true;
}

const holders = row => [...row.votes].filter(([, vote]) => vote.choice === 'hold').map(([id]) => row.names[id]);
function arrive(row, person) {
  person.aboard = true;
  if (!person.ghost) { row.saved++; row.version++; return; }
  const held = holders(row);
  const returned = person.look === 'normal';
  finish(row, 'dead', person.arriveAt, { killer: person.resident, look: person.look, kill: killOf(person.resident), held, cause: returned ? 'returned' : 'sign', ...(returned && { lostRound: row.lost.get(person.resident) }) });
}

function overrun(row) {
  const held = holders(row);
  finish(row, 'dead', row.ambush.arriveAt, { killer: row.ambush.by, look: 'ambush', kill: 'rush', held, cause: row.ambush.doomed ? 'ahead' : 'chase' });
}

// Everyone who reaches the open doors up to `until`, in order.
function settle(row, until) {
  row.seen = Math.max(row.seen, until);
  while (row.status === 'active' && row.phase === 'open') {
    const next = row.people.filter(person => !person.aboard).sort((a, b) => a.arriveAt - b.arriveAt)[0];
    if (row.ambush && row.ambush.arriveAt <= (next?.arriveAt ?? Infinity)) { if (row.ambush.arriveAt > until) return; overrun(row); }
    else if (next) { if (next.arriveAt > until) return; arrive(row, next); }
    else {
      const closeAt = Math.max(...row.people.map(person => person.arriveAt)) + EMPTY_CLOSE_MS;
      if (closeAt > until) return;
      close(row, closeAt);
    }
  }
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
    settle(row, at - NET_MS);
    if (row.phase === 'open') break;
  }
  return row.version !== version;
}

const present = row => [...row.voters].filter(id => !row.away.has(id));
const needed = row => Math.floor(present(row).length / 2) + 1;
// The doors shut at the moment the last vote that was needed was cast. Whatever got in before that is in.
function tally(row, earliest = 0) {
  if (row.status !== 'active' || row.phase !== 'open') return;
  const closing = present(row).map(id => row.votes.get(id)).filter(vote => vote?.choice === 'close');
  if (!closing.length || closing.length < needed(row)) return;
  const at = Math.max(earliest, row.seen, ...closing.map(vote => vote.at));
  settle(row, at - 1);
  if (row.status === 'active' && row.phase === 'open') close(row, at);
}

function vote(row, walletId, input, at) {
  if (!row || !row.voters.has(walletId)) throw new LiftError(403, 'This is not your shift.', 'not_on_shift');
  const choice = input?.choice;
  if ((choice !== 'close' && choice !== 'hold') || !Number.isSafeInteger(input?.round)) throw new LiftError(400, 'Invalid control.', 'bad_lift_input');
  step(row, at);
  // A press that lands after the doors moved on is simply late, not an error.
  if (row.status !== 'active' || row.phase !== 'open' || input.round !== row.round || row.votes.get(walletId)?.choice === choice) return false;
  // When it was pressed on the presser's screen, as far as that can be believed.
  const pressed = Number.isFinite(input.at) ? Math.min(at, Math.max(input.at, at - NET_MS, row.seen)) : at;
  row.votes.set(walletId, { choice, at: pressed }); row.version++;
  tally(row);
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
    row.pausedAt = 0; row.phaseUntil += delta; row.seen += delta; for (const vote of row.votes.values()) vote.at += delta; if (row.openAt) row.openAt += delta; if (row.closedAt) row.closedAt += delta;
    for (const person of row.people) { person.appearsAt += delta; person.revealAt += delta; person.arriveAt += delta; }
    if (row.ambush) { row.ambush.burstAt += delta; row.ambush.arriveAt += delta; }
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
    ambush: row.phase === 'open' && row.ambush ? { kind: row.ambush.kind, by: row.ambush.by, ahead: row.ambush.doomed, burstAt: row.ambush.burstAt, arriveAt: row.ambush.arriveAt } : null,
    report: row.phase === 'travel' && row.report ? { ...row.report } : null,
    taken: row.phase === 'travel' && row.taken?.round === row.round ? { ...row.taken } : null,
    slam: row.phase === 'travel' && row.slam?.round === row.round ? { ...row.slam } : null,
    notice: row.phase === 'travel' && row.notice?.round === row.round + 1 ? { ...row.notice } : null, left: row.left, leftMax: LEFT_MAX, round: row.round, rounds: ROUNDS, floor: row.floor, nextFloor: row.phase === 'open' ? null : row.next, clock: clockAt(Math.max(0, row.round)),
    phaseUntil: row.phaseUntil, openAt: row.openAt, closedAt: row.closedAt, paused: Boolean(row.pausedAt), saved: row.saved,
    people: row.people.map(({ key, resident, look, appearsAt, revealAt, arriveAt, aboard }) => ({ key, resident, look, appearsAt, revealAt, arriveAt, aboard })),
    players: row.players.filter(id => row.voters.has(id)).map(id => ({ id, name: row.names[id], away: row.away.has(id), choice: row.votes.get(id)?.choice || null })),
    need: row.voters.size ? needed(row) : 0, result: row.result ? { ...row.result } : null, serverNow: at,
  };
}

module.exports = { LiftError, create, step, vote, away, back, leave, finish, view, killOf, ROUNDS, RESIDENTS, CAST, TELLS, KILLS, SCARES, AMBUSHES, MONSTERS, DOOMED, TAKEN_MS, SLAM_MS, FLOORS, HOP, RUSH_MS, BRIEF_MS, TRAVEL_MS, CHANGE_MS, CHANGE_ROUND, TELLS_PER_NIGHT, LEFT_MAX, EMPTY_CLOSE_MS, PAUSE_LIMIT_MS, GAP_MS, SHOW_MS, NET_MS, SLIP_MS };
