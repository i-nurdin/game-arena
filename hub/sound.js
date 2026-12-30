// Musik dan efek suara menu, semuanya disintesis (tanpa file audio).
const Sound = (() => {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const master = ctx.createGain(), music = ctx.createGain();
  master.connect(ctx.destination);
  music.gain.value = .55; music.connect(master);
  let muted = localStorage.hubMute === '1', step = 0, next = 0;
  master.gain.value = muted ? 0 : 1;

  const hz = note => 440 * 2 ** ((note - 69) / 12);
  function tone(note, at, len, type, volume, out = master, slide = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(hz(note), at);
    if (slide) o.frequency.exponentialRampToValueAtTime(hz(note + slide), at + len);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(volume, at + .01);
    g.gain.exponentialRampToValueAtTime(.001, at + len);
    o.connect(g).connect(out); o.start(at); o.stop(at + len + .02);
  }

  /* ---------- musik: 4 bar, 16 ketukan kecil per bar ---------- */
  const STEP = 60 / 112 / 4;
  const CHORDS = [[48, 64, 67, 72], [45, 64, 69, 72], [41, 65, 69, 72], [43, 62, 67, 71]]; // C Am F G
  const MELODY = [0, , 1, , 2, , 1, 2, , 3, , 2, 1, , 0, ,];
  function schedule() {
    if (ctx.state !== 'running') return;
    if (next < ctx.currentTime) next = ctx.currentTime + .05; // habis tertidur, jangan kejar ketinggalan
    while (next < ctx.currentTime + .25) {
      const [root, ...chord] = CHORDS[(step >> 4) % CHORDS.length], i = step % 16;
      if (i % 4 === 0) tone(root, next, .28, 'triangle', .22, music);
      if (i % 8 === 6) tone(root + 12, next, .12, 'triangle', .14, music);
      if (MELODY[i] !== undefined) tone([...chord, chord[0] + 12][MELODY[i]], next, .2, 'square', .045, music);
      if (i % 4 === 2) tone(108, next, .03, 'square', .012, music);
      step++; next += STEP;
    }
  }
  setInterval(schedule, 60);

  return {
    get locked() { return ctx.state !== 'running'; },
    get muted() { return muted; },
    unlock: () => ctx.resume(),
    toggle() { muted = !muted; localStorage.hubMute = muted ? '1' : '0'; master.gain.value = muted ? 0 : 1; },
    onchange(fn) { ctx.onstatechange = fn; },
    // Pindah kartu: nadanya beda tiap game supaya terasa posisinya.
    move(index) {
      const t = ctx.currentTime, base = 72 + (index % 6) * 4;
      tone(base, t, .09, 'square', .14);
      tone(base + 7, t + .06, .14, 'square', .14);
    },
    pick() {
      const t = ctx.currentTime;
      music.gain.setTargetAtTime(.1, t, .05);
      [72, 76, 79, 84].forEach((n, i) => tone(n, t + i * .08, .25, 'square', .14));
      tone(60, t, .5, 'sawtooth', .08, master, 24);
    },
    pause: () => ctx.suspend(),
    restore() {
      ctx.resume(); music.gain.setTargetAtTime(.55, ctx.currentTime, .1); },
  };
})();
