// Musik ceria dan bunyi memilah, semuanya disintesis.
window.GAME_SOUND = ({ tone, noise, notes, hz, music }) => ({
  bpm: 118,
  music(i, bar, t) {
    const root = [48, 55, 57, 53][bar % 4];
    if (i % 4 === 0) tone(hz(root - 12), t, .15, 'triangle', .25, hz(root - 12), music);
    if (i % 4 === 2) noise(t, .03, .08, 7000, 6000);
    const n = [[12, , 16, , 19, , , 16, 14, , 17, , 19, , , ,], [24, , , 19, 21, , 19, , 16, , 14, , 12, , , ,]][bar % 2][i];
    if (n !== undefined) tone(hz(root + n), t, .11, 'square', .05, hz(root + n), music);
  },
  sfx: {
    join: t => notes([587, 880], t, .08, .12, 'triangle', .2),
    pick: t => tone(420, t, .08, 'sine', .25, 840),
    drop: t => tone(360, t, .09, 'sine', .2, 180),
    right: t => notes([784, 1047, 1319], t, .06, .14, 'sine', .2),
    combo: t => notes([1047, 1319, 1568, 2093], t, .05, .12, 'square', .12),
    wrong: t => { notes([262, 196], t, .12, .22, 'sawtooth', .12); noise(t, .2, .2, 1200, 300); },
    wind: t => noise(t, 1.2, .25, 400, 2400),
    full: t => notes([294, 233, 175], t, .12, .22, 'sawtooth', .12),
    count: t => tone(440, t, .2, 'square', .18),
    go: t => tone(880, t, .5, 'square', .2),
    win: t => notes([523, 659, 784, 1047, 784, 1047], t, .12, .25, 'square', .16),
  },
});
