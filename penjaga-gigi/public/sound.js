// Musik ceria dan bunyi sikat, semuanya disintesis.
window.GAME_SOUND = ({ tone, noise, notes, hz, music }) => ({
  bpm: 112,
  music(i, bar, t) {
    const root = [48, 45, 53, 55][bar % 4];
    if (i % 4 === 0) tone(hz(root - 12), t, .15, 'triangle', .25, hz(root - 12), music);
    const n = [[12, , , 16, 19, , 16, , 12, , , 16, 19, , , ,], [24, , 19, , 16, , 19, , 21, , 19, , 16, , , ,]][bar % 2][i];
    if (n !== undefined) tone(hz(root + n), t, .12, 'sine', .12, hz(root + n), music);
  },
  sfx: {
    join: t => notes([587, 880], t, .08, .12, 'triangle', .2),
    brush: t => noise(t, .07, .25, 5000, 2500),
    hit: t => tone(300, t, .06, 'square', .12, 200),
    pop: t => tone(500, t, .08, 'sine', .3, 1100),
    shine: t => notes([1319, 1760, 2093], t, .05, .14, 'sine', .18),
    kick: t => { noise(t, .08, .3, 1800, 500); tone(400, t, .1, 'triangle', .2, 800); },
    oops: t => notes([330, 262], t, .12, .2, 'sawtooth', .1),
    yum: t => notes([784, 1047], t, .08, .14, 'sine', .2),
    yuck: t => tone(220, t, .3, 'sawtooth', .12, 110),
    hole: t => notes([294, 233, 175], t, .12, .22, 'sawtooth', .12),
    king: t => { tone(90, t, .7, 'sawtooth', .2, 60); noise(t, .5, .2, 800, 150); },
    kingDown: t => notes([523, 659, 784, 1047], t, .07, .15, 'square', .14),
    count: t => tone(440, t, .2, 'square', .18),
    go: t => tone(880, t, .5, 'square', .2),
    win: t => notes([523, 659, 784, 1047, 784, 1047], t, .12, .25, 'square', .16),
  },
});
