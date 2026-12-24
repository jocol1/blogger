// Sounds for "Đậu phụ né dao", all synthesized. at: -1 is the left edge of the board, 1 the right.
window.TeaTofuSound = function () {
  let context = null, master = null, muted = false, hiss = null, sizzle = null;
  function audio() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) return null;
      try { context = new Audio(); } catch { return null; }
      master = context.createGain(); master.gain.value = muted ? 0 : .9; master.connect(context.destination);
      hiss = context.createBuffer(1, context.sampleRate, context.sampleRate); const data = hiss.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function out(a, at) { if (!at || !a.createStereoPanner) return master; const pan = a.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, at)); pan.connect(master); return pan; }
  function shape(a, vol, dur, start, attack) { const gain = a.createGain(); gain.gain.setValueAtTime(.0001, start); gain.gain.exponentialRampToValueAtTime(vol, start + attack); gain.gain.exponentialRampToValueAtTime(.0001, start + dur); return gain; }
  function tone(freq, to, dur, vol, { type = 'sine', at = 0, wait = 0, attack = .005 } = {}) {
    const a = audio(); if (!a || muted) return; const start = a.currentTime + wait, osc = a.createOscillator(), gain = shape(a, vol, dur, start, attack);
    osc.type = type; osc.frequency.setValueAtTime(freq, start); osc.frequency.exponentialRampToValueAtTime(to, start + dur); osc.connect(gain).connect(out(a, at)); osc.start(start); osc.stop(start + dur + .02);
  }
  function noise(freq, q, dur, vol, { at = 0, wait = 0, type = 'bandpass', attack = .003 } = {}) {
    const a = audio(); if (!a || muted) return; const start = a.currentTime + wait, source = a.createBufferSource(), filter = a.createBiquadFilter(), gain = shape(a, vol, dur, start, attack);
    source.buffer = hiss; source.loop = true; filter.type = type; filter.frequency.value = freq; filter.Q.value = q; source.connect(filter).connect(gain).connect(out(a, at)); source.start(start, Math.random() * .5); source.stop(start + dur + .02);
  }
  return {
    unlock: audio,
    set muted(value) { muted = value; if (master) master.gain.value = muted ? 0 : .9; if (muted) this.quiet(); },
    // A knife being drawn: higher and louder when it is the hidden kind, where the ear is all there is.
    mark(at, dark) { tone(dark ? 1900 : 1250, dark ? 2500 : 1500, .11, dark ? .16 : .06, { type: 'triangle', at }); if (dark) tone(2600, 3000, .3, .07, { at, wait: .05 }); },
    chop(at, heavy) { noise(2600, .8, .06, .4, { at }); tone(190, 70, .12, heavy ? .8 : .55, { type: 'triangle', at }); noise(500, .7, .09, .4, { at }); },
    slice(lost) { noise(1300, 1.1, .17, .3 + Math.min(.4, lost / 80)); tone(760, 1350, .1, .16, { type: 'square', attack: .01 }); tone(1350, 520, .2, .13, { type: 'square', wait: .1 }); },
    close(at) { noise(5200, 1, .13, .1, { at }); },
    stage(n) { for (const k of [0, 1]) tone(330 + n * 55 + k * 110, 340 + n * 55 + k * 110, .16, .12, { type: 'triangle', wait: k * .1 }); },
    count(last) { tone(last ? 880 : 520, last ? 900 : 520, last ? .32 : .12, .14, { type: 'triangle' }); },
    jump() { tone(280, 900, .35, .16, { type: 'square' }); },
    fry() { noise(1200, .5, .3, .7); const a = audio(); if (!a || muted) return; this.quiet(); const source = a.createBufferSource(), filter = a.createBiquadFilter(), gain = a.createGain(); source.buffer = hiss; source.loop = true; filter.type = 'highpass'; filter.frequency.value = 3200; gain.gain.setValueAtTime(.2, a.currentTime); gain.gain.exponentialRampToValueAtTime(.001, a.currentTime + 2.4); source.connect(filter).connect(gain).connect(master); source.start(); source.stop(a.currentTime + 2.5); sizzle = source; for (const [n, f] of [392, 349, 311, 262].entries()) tone(f, f * .97, .28, .13, { type: 'square', wait: .35 + n * .22 }); },
    home() { noise(420, .6, .4, .6); for (const [n, f] of [523, 659, 784, 1047].entries()) tone(f, f, .24, .14, { type: 'triangle', wait: .15 + n * .11 }); },
    quiet() { try { sizzle?.stop(); } catch {} sizzle = null; },
  };
};
