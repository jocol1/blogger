// Sounds for the night-shift lift. Everything is synthesized except the death tracks.
window.TeaLiftSound = function () {
  let context = null, master = null, hum = null, drone = null, muted = false, calm = false, noiseBuffer = null;
  const tracks = new Map(), playing = new Set();

  function audio() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return null;
      try { context = new Audio(); } catch { return null; }
      master = context.createGain(); master.connect(context.destination); level();
      noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (const [name, track] of tracks) if (!track.buffer) decode(name);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function level() { if (master) master.gain.value = muted ? 0 : calm ? .45 : 1; }
  function tone({ freq, to, dur = .2, type = 'sine', vol = .2, at = 0, attack = .008 }) {
    const a = audio(); if (!a) return;
    const start = a.currentTime + at, osc = a.createOscillator(), gain = a.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, start);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, start + dur);
    gain.gain.setValueAtTime(.0001, start); gain.gain.exponentialRampToValueAtTime(vol, start + attack); gain.gain.exponentialRampToValueAtTime(.0001, start + dur);
    osc.connect(gain).connect(master); osc.start(start); osc.stop(start + dur + .02);
  }
  function noise({ freq = 900, q = .8, dur = .2, vol = .2, at = 0, type = 'bandpass' }) {
    const a = audio(); if (!a) return;
    const start = a.currentTime + at, source = a.createBufferSource(), filter = a.createBiquadFilter(), gain = a.createGain();
    source.buffer = noiseBuffer; source.loop = true; filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
    gain.gain.setValueAtTime(vol, start); gain.gain.exponentialRampToValueAtTime(.0001, start + dur);
    source.connect(filter).connect(gain).connect(master); source.start(start); source.stop(start + dur + .02);
  }
  // A held tone that can be faded in and out: the motor, and the unease under the whole night.
  function held(freq, type, detune) {
    const a = audio(); if (!a) return null;
    const gain = a.createGain(), oscillators = [freq, freq * detune].map(value => {
      const osc = a.createOscillator(); osc.type = type; osc.frequency.value = value; osc.connect(gain); osc.start(); return osc;
    });
    gain.gain.value = 0; gain.connect(master);
    return {
      set: (vol, seconds = .4) => gain.gain.setTargetAtTime(vol, a.currentTime, seconds / 3),
      stop: () => { gain.gain.setTargetAtTime(0, a.currentTime, .05); for (const osc of oscillators) osc.stop(a.currentTime + .4); },
    };
  }
  async function decode(name) {
    const track = tracks.get(name);
    if (!context || !track?.data || track.buffer) return;
    try { track.buffer = await context.decodeAudioData(track.data.slice(0)); } catch {}
  }

  return {
    unlock: audio,
    set muted(value) { muted = value; level(); },
    set calm(value) { calm = value; level(); },
    async load(name, url) {
      if (tracks.has(name)) return;
      const track = {}; tracks.set(name, track);
      try { const response = await fetch(url); if (!response.ok) throw new Error(); track.data = await response.arrayBuffer(); await decode(name); }
      catch { tracks.delete(name); }
    },
    play(name) {
      const a = audio(), buffer = tracks.get(name)?.buffer; if (!a || !buffer) return;
      const source = a.createBufferSource(); source.buffer = buffer; source.connect(master); source.start();
      playing.add(source); source.onended = () => playing.delete(source);
    },
    ding() { tone({ freq: 880, dur: .7, vol: .14 }); tone({ freq: 1318, dur: .8, vol: .08, at: .04 }); },
    doors() { noise({ freq: 420, q: .7, dur: .55, vol: .16 }); tone({ freq: 90, to: 55, dur: .2, type: 'triangle', vol: .25, at: .42 }); },
    step(vol) { noise({ freq: 190, q: 1.2, dur: .09, vol: vol * .5, type: 'lowpass' }); tone({ freq: 85, to: 50, dur: .08, type: 'triangle', vol: vol * .35 }); },
    button() { tone({ freq: 520, dur: .07, type: 'square', vol: .06 }); },
    bang() { tone({ freq: 70, to: 35, dur: .5, type: 'triangle', vol: .9, attack: .002 }); noise({ freq: 700, dur: .25, vol: .5 }); noise({ freq: 700, dur: .2, vol: .35, at: .22 }); },
    // A body against the glass.
    slam() {
      tone({ freq: 64, to: 30, dur: .6, type: 'triangle', vol: 1, attack: .002 }); noise({ freq: 500, dur: .2, vol: .7 });
      for (const [at, freq] of [[.01, 3100], [.06, 4200], [.13, 2600], [.21, 3700]]) noise({ freq, q: 7, dur: .12, vol: .45, at });
      for (const freq of [640, 905, 1370]) tone({ freq, to: freq * .7, dur: .7, type: 'sawtooth', vol: .1, at: .04 });
    },
    // Something breaking loose, then its hands and feet getting closer for `seconds`.
    burst(kind, seconds) {
      if (kind === 'door') { noise({ freq: 620, dur: .22, vol: .75 }); tone({ freq: 80, to: 38, dur: .4, type: 'triangle', vol: .9, attack: .002 }); }
      else if (kind === 'floor') { noise({ freq: 520, q: .5, dur: .5, vol: .6 }); tone({ freq: 210, to: 60, dur: .35, vol: .4 }); }
      else if (kind === 'blackout') { noise({ freq: 3400, q: 5, dur: .09, vol: .6 }); tone({ freq: 120, to: 32, dur: .5, type: 'sawtooth', vol: .3 }); }
      else noise({ freq: 1900, q: 3, dur: .3, vol: .45 });
      const from = seconds * .22;
      if (!calm) for (const freq of [540, 803, 1210, 1905]) tone({ freq, to: freq * 1.35, dur: seconds - from, type: 'sawtooth', vol: .075, at: from, attack: seconds * .5 });
      const claws = kind !== 'door' && kind !== 'blackout';
      for (let at = from, gap = .11; at < seconds; at += gap, gap = Math.max(.045, gap * .93)) {
        const near = .15 + .65 * at / seconds;
        if (claws) noise({ freq: 2100 + Math.random() * 1500, q: 6, dur: .035, vol: near * .8, at });
        else tone({ freq: 95, to: 45, dur: .08, type: 'triangle', vol: near, at });
      }
    },
    // Fists on the other side of the glass, a voice behind it, and the end of the voice.
    pound() { tone({ freq: 130, to: 62, dur: .13, type: 'triangle', vol: .5, attack: .002 }); noise({ freq: 950, q: 3, dur: .07, vol: .22 }); },
    scream(seconds) { for (const [freq, vol] of [[610, .07], [934, .06], [1240, .035]]) tone({ freq, to: freq * 1.28, dur: Math.max(.2, seconds), type: 'sawtooth', vol, attack: .05 }); noise({ freq: 1500, q: 1.5, dur: Math.max(.2, seconds), vol: .09 }); },
    snap() { for (let i = 0; i < 5; i++) noise({ freq: 1100 + i * 260, q: 2, dur: .03, vol: .7 - i * .08, at: i * .022 }); tone({ freq: 74, to: 30, dur: .55, type: 'triangle', vol: .85, attack: .002 }); },
    breath() { noise({ freq: 420, q: .9, dur: .9, vol: .3 }); tone({ freq: 48, dur: .8, vol: .3, attack: .2 }); },
    // Something has just stopped pretending.
    reveal() { for (const [freq, at] of [[1480, 0], [1397, .05]]) tone({ freq, to: freq * .94, dur: .32, type: 'triangle', vol: .13, at, attack: .004 }); },
    knock() { for (const at of [0, .28, .56]) tone({ freq: 120, to: 60, dur: .12, type: 'triangle', vol: .25, at }); },
    screech() { for (const freq of [720, 1013, 1530, 2290]) tone({ freq, to: freq * .8, dur: .45, type: 'sawtooth', vol: .09, attack: .004 }); noise({ freq: 2400, dur: .35, vol: .25 }); },
    motor(on) { if (!hum && on) hum = held(52, 'sawtooth', 2.01); hum?.set(on ? .05 : 0, .6); },
    unease(amount) { if (!drone && amount) drone = held(41, 'sine', 1.06); drone?.set(amount, 2); },
    silence() {
      hum?.stop(); drone?.stop(); hum = drone = null;
      for (const source of playing) try { source.stop(); } catch {}
      playing.clear();
    },
  };
};
