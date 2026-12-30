// Irama lompat-lompat dan bunyi balok, semuanya disintesis.
window.GAME_SOUND = ({ tone, noise, notes, hz, music }) => ({
  bpm: 140,
  music(i, bar, t) {
    const root = [45, 50, 43, 48][bar % 4];
    if (i % 4 === 0) tone(hz(root), t, .14, 'triangle', .3, hz(root), music);
    if (i % 4 === 2) tone(hz(root + 7), t, .1, 'triangle', .22, hz(root + 7), music);
    if (i % 8 === 4) noise(t, .06, .2, 2000, 2000, 'bandpass', music);
    const n = [[24, , 28, , 31, , , 28, 33, , , 31, , , , ,], [36, , , 33, , , 31, , 28, , 31, , 24, , , ,]][bar % 2][i];
    if (n !== undefined) tone(hz(root + n), t, .11, 'square', .06, hz(root + n), music);
  },
  sfx: {
    join: t => notes([587, 880], t, .08, .12, 'triangle', .2),
    move: t => tone(320, t, .04, 'square', .05),
    rotate: t => tone(420, t, .07, 'triangle', .15, 720),
    lock: t => { tone(200, t, .09, 'sine', .35, 80); noise(t, .03, .2, 1200, 400); },
    clear: t => notes([784, 988, 1175, 1568], t, .05, .14, 'square', .14),
    junk: t => { tone(600, t, .3, 'sawtooth', .12, 120); noise(t + .05, .2, .25, 900, 200); },
    bomb: t => { noise(t, .5, .7, 1800, 80); tone(130, t, .45, 'sine', .55, 38); },
    full: t => notes([392, 330, 262, 196], t, .12, .2, 'sawtooth', .12),
    count: t => tone(440, t, .2, 'square', .18),
    go: t => tone(880, t, .5, 'square', .2),
    win: t => notes([523, 659, 784, 1047, 784, 1047], t, .12, .25, 'square', .16),
  },
});
