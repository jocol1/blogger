// Sounds for "Lạc với hạt dưa". at: which side of the tray, -1 to 1.
window.TeaNutsSound = function () {
  const { sound, tone, noise } = window.TeaArcadeSound();
  // A voice without words: a buzz that goes up and down.
  const voice = (notes, vol, step = .1) => notes.forEach((f, n) => { tone(f, f * .92, step * 1.1, vol, { type: 'sawtooth', wait: n * step, attack: .015 }); noise(f * 4, 2, step, vol * .7, { wait: n * step }); });
  return Object.assign(sound, {
    // The longer nothing goes wrong, the higher it clicks.
    nut(kind, streak, at) { const up = Math.min(streak, 24) * 14; noise(kind === 'p' ? 1700 : 3400, 1.4, .05, .32, { at }); tone((kind === 'p' ? 420 : 640) + up, (kind === 'p' ? 360 : 600) + up, .07, .2, { type: 'triangle', at }); },
    scold() { noise(300, .8, .12, .5); voice([520, 610, 470, 400], .16); },
    talk() { voice([330, 390, 350, 430, 370], .07, .13); },
    shake() { for (let n = 0; n < 5; n++) noise(2300 + n * 200, 1.5, .04, .26, { wait: n * .035, at: n / 2 - 1 }); },
    streak() { for (const [n, f] of [659, 784, 988].entries()) tone(f, f, .12, .12, { type: 'triangle', wait: n * .06 }); },
    shells() { noise(900, .7, .22, .55); for (let n = 0; n < 6; n++) noise(1800 + n * 260, 1.6, .04, .3, { wait: .06 + n * .03 }); },
    throw() { noise(700, .6, .2, .22, { attack: .08 }); tone(300, 720, .2, .1, { type: 'triangle' }); },
    out() { voice([620, 700, 560, 480, 380], .18, .09); },
    slap() { noise(700, .5, .18, .95); tone(140, 50, .3, .8, { type: 'triangle' }); for (const [n, f] of [392, 330, 262, 196].entries()) tone(f, f * .96, .24, .12, { type: 'square', wait: .3 + n * .17 }); },
    win() { for (const [n, f] of [523, 659, 784, 1047, 1319].entries()) tone(f, f, .22, .14, { type: 'triangle', wait: n * .1 }); },
  });
};
