// How things move in "Đậu phụ né dao": every place is a function of time, so nothing can jump between two frames.
(function (root) {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => { t = clamp(t); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
  const DROP = 11, STAY = 7, LIFT = 15;
  // dt: ticks since the blade came down, negative before. away: how far it still is, in centimetres. Null when out of sight.
  function blade(dt) {
    if (dt < -DROP || dt > STAY + LIFT) return null;
    if (dt < 0) return { away: 52 * Math.pow(-dt / DROP, 1.5), alpha: clamp((dt + DROP) / 4) };
    const up = clamp((dt - STAY) / LIFT);
    return { away: 30 * up * up, alpha: 1 - ease(up) };
  }
  // The mark on the board: how bright, and how wide the closing band beside the line still is.
  function mark(dt, warn, seen, next) {
    if (dt < -warn || dt > 5) return null;
    const age = dt + warn, near = clamp(age / warn);
    let alpha = clamp(age / 4) * (dt > 0 ? 1 - dt / 5 : 1) * (next ? 1 : .32);
    if (seen) alpha *= 1 - ease((age - seen) / 6);
    return alpha > .004 ? { alpha, band: 3.4 * (1 - near) } : null;
  }
  // A piece that was cut off, t seconds later. dir: which way it was pushed.
  const LAST = 1.5;
  function piece(t, dir, turn) {
    if (t < 0 || t > LAST) return null;
    const slide = 17 * (1 - Math.exp(-3.2 * t)), hop = .42, a = t < hop ? t / hop : clamp((t - hop) / .2), high = t < hop ? 5.5 : 1.1;
    return { x: dir[0] * slide, z: dir[1] * slide, y: high * 4 * a * (1 - a), tip: turn * .9 * ease(t / .5), spin: turn * .7 * (1 - Math.exp(-3 * t)), size: 1 - ease((t - .95) / .55) };
  }
  // Jumping from the board into something: s runs 0 to 1.
  function leap(s, from, to, high) { s = clamp(s); return { x: mix(from[0], to[0], s), z: mix(from[1], to[1], s), y: mix(0, to[2] || 0, s) + high * 4 * s * (1 - s), tip: ease(s) * Math.PI * 2 }; }
  // The camera follows behind and above, and looks up a little when she is close.
  function camera(progress) { const near = ease((progress - 225) / 75); return { y: mix(34, 38, near), z: mix(37, 45, near), lookY: mix(3, 10, near), lookZ: -36, cook: mix(1.3, .8, near) }; }
  const shake = t => t < 0 || t > .3 ? 0 : Math.sin(t * 70) * (1 - t / .3) * (1 - t / .3);
  // The gap a whole block fits through, when there are blades on both sides.
  function lane(lines) {
    if (lines.length < 2) return null;
    const xs = lines.map(line => line.x).sort((a, b) => a - b); let best = [-16, xs[0]];
    for (let i = 0; i < xs.length; i++) { const gap = [xs[i], i + 1 < xs.length ? xs[i + 1] : 16]; if (gap[1] - gap[0] > best[1] - best[0]) best = gap; }
    return best;
  }
  root.TeaTofuMotion = { blade, mark, piece, leap, camera, shake, lane, ease, mix, clamp, DROP, LAST };
})(typeof module === 'object' && module.exports ? module.exports : window);
