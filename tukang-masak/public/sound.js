// Musik dapur yang sibuk dan bunyi masak, semuanya disintesis.
window.GAME_SOUND = ({ tone: baseTone, noise: baseNoise, hz, music }) => {
  // Diturunkan supaya tidak pecah saat banyak koki berbunyi bersamaan.
  const V = .7;
  const tone = (f, at, len, type, volume, to, out) => baseTone(f, at, len, type, volume * V, to, out);
  const noise = (at, len, volume, ...rest) => baseNoise(at, len, volume * V, ...rest);
  const notes = (list, at, gap, len, type, volume) => list.forEach((f, i) => tone(f, at + i * gap, len, type, volume));
  return {
  bpm: 128,
  music(i, bar, t) {
    const root = [48, 53, 55, 48][bar % 4];
    if (i % 4 === 0) tone(hz(root - 12), t, .13, 'triangle', .3, hz(root - 12), music);
    if (i % 4 === 2) { tone(hz(root + 4), t, .08, 'triangle', .18, hz(root + 4), music); noise(t, .04, .12, 5000, 5000, 'highpass', music); }
    const n = [[12, , 16, 19, , 16, , , 14, , 17, , 16, , , ,], [19, , , 21, 19, , 16, , 12, , 14, 16, 12, , , ,]][bar % 2][i];
    if (n !== undefined) tone(hz(root + n), t, .1, 'square', .05, hz(root + n), music);
  },
  sfx: {
    join: t => notes([587, 880], t, .08, .12, 'triangle', .2),
    take: t => tone(440, t, .06, 'triangle', .2, 660),
    put: t => { tone(240, t, .08, 'sine', .3, 120); noise(t, .02, .15, 1500, 600); },
    chop: t => noise(t, .04, .35, 2600, 900),
    ready: t => notes([1047, 1568], t, .07, .18, 'sine', .25),
    alarm: t => tone(1400, t, .09, 'square', .09),
    burnt: t => { noise(t, .5, .4, 3000, 300); tone(180, t, .4, 'sawtooth', .15, 70); },
    trash: t => noise(t, .18, .35, 900, 150),
    order: t => notes([988, 1319], t, .09, .15, 'sine', .2),
    serve: t => notes([784, 988, 1175, 1568], t, .05, .14, 'square', .14),
    missed: t => notes([330, 247], t, .15, .25, 'sawtooth', .12),
    count: t => tone(440, t, .2, 'square', .18),
    go: t => tone(880, t, .5, 'square', .2),
    win: t => notes([523, 659, 784, 1047, 784, 1047], t, .12, .25, 'square', .16),
  },
};
};
