// The rules of "Đậu phụ né dao", shared word for word by the page and the server: how a block of tofu slides, and what a
// blade does to it. Centimetres and ticks (60 a second). Only + - * / and comparisons are used, so that a phone and the
// server always reach the very same number.
(function (root) {
  'use strict';
  const TICKS = 60, LENGTH = 300, HALF = 16, LIMIT = 11, SIDE = 5, FULL = 4 * SIDE * SIDE, DEAD = 10;
  // Following a finger: most of the way each tick, never faster than TOP.
  const FOLLOW = .4, TOP = 1.1;
  const block = () => [[-SIDE, -SIDE, 0], [SIDE, -SIDE, 0], [SIDE, SIDE, 0], [-SIDE, SIDE, 0]];

  function follow(x, target) {
    const want = (Math.max(-LIMIT, Math.min(LIMIT, target)) - x) * FOLLOW;
    return x + Math.max(-TOP, Math.min(TOP, want));
  }
  function area(shape) {
    let sum = 0;
    for (let i = 0; i < shape.length; i++) { const a = shape[i], b = shape[(i + 1) % shape.length]; sum += a[0] * b[1] - b[0] * a[1]; }
    return sum / 2;
  }
  const percent = shape => shape ? 100 * area(shape) / FULL : 0;

  // A blade is the line x = line.x + line.s * y, with y measured from the middle of the block. Points are [x, y, cut]:
  // `cut` says that the edge from this point to the next was made by a knife. Returns the two parts, either may be null.
  function split(shape, at, line) {
    const sides = [[], []], off = shape.map(point => point[0] + at - line.x - line.s * point[1]);
    for (let i = 0; i < shape.length; i++) {
      const j = (i + 1) % shape.length, a = shape[i], b = shape[j], here = off[i], next = off[j];
      if (here <= 0) sides[0].push([a[0], a[1], here === 0 && next > 0 ? 1 : a[2]]);
      if (here >= 0) sides[1].push([a[0], a[1], here === 0 && next < 0 ? 1 : a[2]]);
      if ((here < 0 && next > 0) || (here > 0 && next < 0)) {
        const t = here / (here - next), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        // On the side being left the edge that follows is the fresh one; on the side being entered the old edge goes on.
        sides[here < 0 ? 0 : 1].push([x, y, 1]); sides[here < 0 ? 1 : 0].push([x, y, a[2]]);
      }
    }
    return sides.map(part => part.length > 2 && area(part) > 1e-6 ? part : null);
  }
  // What is left after one blade, and what fell. side 0: the smaller part falls. -1 / 1: everything left / right of it falls.
  function cut(shape, at, line) {
    const [left, right] = split(shape, at, line);
    if (!left || !right) {
      if (line.side === -1 && left) return { shape: null, fell: left };
      if (line.side === 1 && right) return { shape: null, fell: right };
      return { shape, fell: null };
    }
    const dropLeft = line.side === -1 || (line.side !== 1 && area(left) < area(right));
    return dropLeft ? { shape: right, fell: left } : { shape: left, fell: right };
  }
  // Every blade of one beat, one after the other.
  function chop(shape, at, lines) {
    const fell = [];
    for (const line of lines) {
      if (!shape) break;
      const result = cut(shape, at, line);
      if (result.fell) fell.push({ shape: result.fell, line });
      shape = result.shape;
    }
    return { shape, fell };
  }

  // One run: beats are { at, warn, lines, kind, stage, seen } in order of `at`.
  function start(beats, from = 0) { return { beats, tick: from, x: 0, shape: block(), left: 100, next: beats.findIndex(beat => beat.at > from), done: '' }; }
  function step(run, target, end) {
    if (run.done) return [];
    run.tick++; run.x = follow(run.x, target);
    const events = [];
    while (run.next >= 0 && run.next < run.beats.length && run.beats[run.next].at <= run.tick) {
      const beat = run.beats[run.next++], before = run.left, result = chop(run.shape, run.x, beat.lines);
      run.shape = result.shape; run.left = percent(result.shape);
      events.push({ beat, fell: result.fell, lost: before - run.left, x: run.x });
      if (run.left < DEAD) { run.done = 'dead'; return events; }
    }
    if (run.tick >= end) run.done = 'home';
    return events;
  }

  // The finger, thirty times a second, to a tenth of a centimetre: two characters each.
  const EVERY = 2;
  const round = target => Math.round(Math.max(-LIMIT, Math.min(LIMIT, target)) * 10) / 10;
  const pack = targets => targets.map(target => (Math.round(target * 10) + 110).toString(36).padStart(2, '0')).join('');
  function unpack(text) {
    if (typeof text !== 'string' || text.length % 2 || !/^[0-9a-z]*$/.test(text)) return null;
    const out = [];
    for (let i = 0; i < text.length; i += 2) { const value = parseInt(text.slice(i, i + 2), 36); if (value > 220) return null; out.push((value - 110) / 10); }
    return out;
  }
  function replay(beats, targets, from, end) {
    const run = start(beats, from), hits = [];
    for (let n = 0; !run.done && Math.floor(n / EVERY) < targets.length; n++) for (const event of step(run, targets[Math.floor(n / EVERY)], end)) if (event.lost > 0) hits.push({ at: event.beat.at, stage: event.beat.stage, kind: event.beat.kind, lost: event.lost });
    return { done: run.done, left: run.left, tick: run.tick, hits };
  }

  root.TeaTofuRules = { TICKS, LENGTH, HALF, LIMIT, SIDE, FULL, DEAD, TOP, EVERY, block, follow, area, percent, split, cut, chop, start, step, round, pack, unpack, replay };
})(typeof module === 'object' && module.exports ? module.exports : window);
