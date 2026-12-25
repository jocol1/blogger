// Sounds for "Đậu phụ né dao".
window.TeaTofuSound = function () {
  const { sound, tone, noise, fizz } = window.TeaArcadeSound();
  return Object.assign(sound, {
    // A knife being drawn: higher and louder when it is the hidden kind, where the ear is all there is.
    mark(at, dark) { tone(dark ? 1900 : 1250, dark ? 2500 : 1500, .11, dark ? .16 : .06, { type: 'triangle', at }); if (dark) tone(2600, 3000, .3, .07, { at, wait: .05 }); },
    chop(at, heavy) { noise(2600, .8, .06, .4, { at }); tone(190, 70, .12, heavy ? .8 : .55, { type: 'triangle', at }); noise(500, .7, .09, .4, { at }); },
    slice(lost) { noise(1300, 1.1, .17, .3 + Math.min(.4, lost / 80)); tone(760, 1350, .1, .16, { type: 'square', attack: .01 }); tone(1350, 520, .2, .13, { type: 'square', wait: .1 }); },
    close(at) { noise(5200, 1, .13, .1, { at }); },
    stage(n) { for (const k of [0, 1]) tone(330 + n * 55 + k * 110, 340 + n * 55 + k * 110, .16, .12, { type: 'triangle', wait: k * .1 }); },
    jump() { tone(280, 900, .35, .16, { type: 'square' }); },
    fry() { noise(1200, .5, .3, .7); fizz(3200, .2, 2.4); for (const [n, f] of [392, 349, 311, 262].entries()) tone(f, f * .97, .28, .13, { type: 'square', wait: .35 + n * .22 }); },
    home() { noise(420, .6, .4, .6); for (const [n, f] of [523, 659, 784, 1047].entries()) tone(f, f, .24, .14, { type: 'triangle', wait: .15 + n * .11 }); },
  });
};
