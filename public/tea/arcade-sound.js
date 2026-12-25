// How the small games make their noises: everything is synthesized. at: -1 is the left edge of the picture, 1 the right.
window.TeaArcadeSound = function () {
  let context = null, master = null, muted = false, hiss = null, held = null;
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
  // A long hiss that fades out, for as long as nobody calls quiet().
  function fizz(from, vol, dur) {
    const a = audio(); if (!a || muted) return; sound.quiet(); const source = a.createBufferSource(), filter = a.createBiquadFilter(), gain = a.createGain();
    source.buffer = hiss; source.loop = true; filter.type = 'highpass'; filter.frequency.value = from; gain.gain.setValueAtTime(vol, a.currentTime); gain.gain.exponentialRampToValueAtTime(.001, a.currentTime + dur);
    source.connect(filter).connect(gain).connect(master); source.start(); source.stop(a.currentTime + dur + .1); held = source;
  }
  // A game adds its own to these.
  const sound = {
    unlock: audio,
    set muted(value) { muted = value; if (master) master.gain.value = muted ? 0 : .9; if (muted) this.quiet(); },
    count(last) { tone(last ? 880 : 520, last ? 900 : 520, last ? .32 : .12, .14, { type: 'triangle' }); },
    quiet() { try { held?.stop(); } catch {} held = null; },
  };
  return { sound, tone, noise, fizz };
};
