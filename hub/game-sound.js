// Musik dan efek suara tiap game, semuanya disintesis (tanpa file audio).
// Dimuat setelah game.js: memakai `state`, `players`, `muted`, dan mengambil alih beep().
(() => {
  const slug = location.pathname.split('/')[1];
  const ctx = new AudioContext();
  const master = ctx.createGain(), music = ctx.createGain();
  master.connect(ctx.destination); music.connect(master); music.gain.value = .3;

  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  noiseBuffer.getChannelData(0).forEach((_, i, data) => data[i] = Math.random() * 2 - 1);

  function envelope(node, at, len, volume, out) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(.001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + .008);
    g.gain.exponentialRampToValueAtTime(.001, at + len);
    node.connect(g).connect(out);
    node.start(at); node.stop(at + len + .02);
  }
  // Nada yang bisa meluncur dari satu frekuensi ke frekuensi lain.
  function tone(freq, at, len, type = 'square', volume = .1, to = freq, out = master) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, at);
    o.frequency.exponentialRampToValueAtTime(to, at + len);
    envelope(o, at, len, volume, out);
  }
  // Desis tersaring: cipratan, ledakan, angin, decit ban, gendang.
  function noise(at, len, volume, from, to = from, filter = 'lowpass', out = master) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuffer; s.loop = true;
    f.type = filter; f.Q.value = filter === 'bandpass' ? 8 : 1;
    f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + len);
    s.connect(f);
    envelope(s, at, len, volume, out);
  }
  const notes = (list, at, gap, len, type, volume) => list.forEach((f, i) => tone(f, at + i * gap, len, type, volume));
  const hz = n => 440 * 2 ** ((n - 69) / 12);

  const THEMES = {
    // Cat: serba basah dan memantul.
    'perang-cat': {
      bpm: 124,
      music(i, bar, t) {
        const root = [48, 53, 55, 53][bar % 4];
        if (i % 4 === 0) tone(hz(root), t, .2, 'triangle', .3, hz(root), music);
        if (i % 4 === 2) noise(t, .05, .12, 5000, 5000, 'highpass', music);
        const n = [0, , 4, 7, , 9, , 7, 12, , 9, , 7, , 4, ,][i];
        if (n !== undefined) tone(hz(root + 24 + n), t, .12, 'sine', .16, hz(root + 24 + n) * 1.25, music);
      },
      sfx: {
        join: t => notes([523, 784, 1047], t, .06, .12, 'sine', .2),
        dash: (t, v) => { noise(t, .28, .5 * v, 3000, 200); tone(420, t, .2, 'sine', .25 * v, 90); },
        bomb: t => { noise(t, .7, .8, 1800, 60); tone(140, t, .6, 'sine', .6, 35); noise(t + .1, .4, .3, 4000, 500); },
        powerup: t => [0, 1, 2, 3].forEach(k => tone(400 + k * 160, t + k * .05, .1, 'sine', .22, 900 + k * 200)),
        spawn: t => tone(300, t, .15, 'sine', .18, 900),
        bump: t => tone(260, t, .09, 'sine', .25, 110),
        tick: t => tone(1200, t, .05, 'square', .1),
        count: t => tone(520, t, .14, 'sine', .3, 340),
        go: t => { notes([523, 659, 784, 1047], t, .04, .3, 'triangle', .2); noise(t, .3, .25, 500, 4000); },
        win: t => notes([523, 659, 784, 1047, 784, 1047, 1319], t, .13, .28, 'triangle', .25),
      },
    },
    // Sumo: gendang taiko, gong, dan tangga nada Jepang.
    'sumo-bola': {
      bpm: 92,
      music(i, bar, t) {
        if ([0, 3, 8].includes(i) || (bar % 2 && [11, 14].includes(i))) {
          tone(110, t, .35, 'sine', .7, 50, music); noise(t, .08, .3, 600, 100, 'lowpass', music);
        }
        if (i === 6 || i === 12) noise(t, .04, .25, 2200, 2200, 'bandpass', music);
        const n = [[0, , , , 5, , 7, , 8, , , , 7, , , ,], [12, , , , 8, , 7, , 5, , 1, , 0, , , ,]][bar % 2][i];
        if (n !== undefined) tone(hz(62 + n), t, .45, 'triangle', .2, hz(62 + n), music);
      },
      sfx: {
        join: t => [0, .12].forEach(d => noise(t + d, .06, .6, 1600, 1600, 'bandpass')),
        dash: (t, v) => noise(t, .3, .9 * v, 300, 2800, 'bandpass'),
        bump: t => { tone(150, t, .22, 'sine', .7, 45); noise(t, .07, .4, 900, 150); },
        fall: t => { tone(1100, t, .7, 'sine', .3, 140); tone(90, t + .7, .4, 'sine', .6, 35); noise(t + .7, .3, .4, 700, 80); },
        count: t => noise(t, .09, .9, 1100, 1100, 'bandpass'),
        go: t => [98, 147, 233, 311].forEach(f => tone(f, t, 1.6, 'triangle', .2, f * .985)),
        win: t => { notes([294, 392, 440, 587, 784], t, .16, .5, 'triangle', .25); [0, .16, .32, .64].forEach(d => tone(120, t + d, .3, 'sine', .6, 50)); },
      },
    },
    // Gokart: irama kencang, mesin, dan decit ban.
    gokart: {
      bpm: 152,
      music(i, bar, t) {
        const root = [40, 40, 43, 45][bar % 4];
        if (i % 2 === 0) tone(hz(root + (i % 8 === 6 ? 12 : 0)), t, .09, 'sawtooth', .14, hz(root), music);
        if (i % 4 === 0) tone(130, t, .12, 'sine', .5, 45, music);
        if (i % 8 === 4) noise(t, .1, .25, 1800, 1800, 'bandpass', music);
        noise(t, .02, i % 2 ? .05 : .1, 7000, 7000, 'highpass', music);
        const n = [12, , , 12, , , 15, , 17, , , , 19, , 17, ,][i];
        if (n !== undefined && bar % 2) tone(hz(root + 12 + n), t, .14, 'square', .08, hz(root + 12 + n), music);
      },
      sfx: {
        join: t => [0, .18].forEach(d => [392, 494].forEach(f => tone(f, t + d, .13, 'square', .12))),
        turbo: (t, v) => { noise(t, .9, .5 * v, 300, 5000, 'bandpass'); tone(110, t, .8, 'sawtooth', .25 * v, 660); },
        banana: t => tone(500, t, .18, 'sine', .3, 120),
        slip: t => { tone(1500, t, .45, 'sawtooth', .09, 700); noise(t, .45, .5, 2600, 1400, 'bandpass'); },
        item: t => notes([988, 1319, 1568], t, .06, .1, 'square', .14),
        count: t => tone(440, t, .25, 'square', .18),
        go: t => { tone(880, t, .6, 'square', .2); noise(t, .6, .3, 200, 2000); },
        finish: t => notes([784, 988, 1319], t, .08, .18, 'square', .16),
        win: t => notes([523, 523, 523, 659, 784, 659, 1047], t, .12, .22, 'square', .18),
      },
    },
  };
  // Sepak bola: irama gokart, ditambah bunyi tendangan, pantulan, dan sorak gol.
  THEMES['bola-gokart'] = {
    bpm: 136,
    music: THEMES.gokart.music,
    sfx: {
      ...THEMES.gokart.sfx,
      kick: t => { tone(170, t, .16, 'sine', .6, 55); noise(t, .05, .3, 1200, 200); },
      wall: t => tone(380, t, .08, 'sine', .2, 220),
      bump: t => tone(240, t, .09, 'sine', .25, 100),
      goal: t => { noise(t, 1.4, .5, 600, 2500, 'bandpass'); notes([523, 659, 784, 1047], t, .09, .3, 'square', .16); },
    },
  };
  // Badminton: irama ringan, bunyi senar, desis smash, dan peluit.
  THEMES.badminton = {
    bpm: 118,
    music: THEMES['perang-cat'].music,
    sfx: {
      join: THEMES.gokart.sfx.item,
      count: THEMES.gokart.sfx.count,
      go: t => [0, .16].forEach(d => tone(2300, t + d, .13, 'square', .08, 2500)),
      jump: t => tone(260, t, .14, 'sine', .14, 620),
      hit: t => { tone(880, t, .09, 'triangle', .35, 440); noise(t, .03, .35, 3000, 3000, 'bandpass'); },
      smash: t => { noise(t, .06, .9, 2400, 900); tone(240, t, .14, 'sine', .5, 70); noise(t + .04, .3, .3, 5000, 700, 'bandpass'); },
      net: t => noise(t, .18, .5, 900, 200),
      balloon: t => tone(400, t, .35, 'sine', .2, 1200),
      power: t => notes([523, 784, 1047, 1568], t, .06, .14, 'square', .15),
      grow: t => tone(150, t, .6, 'sawtooth', .18, 900),
      shrink: t => tone(1100, t, .5, 'sawtooth', .15, 120),
      freeze: t => { notes([2093, 1760, 1568, 1319], t, .05, .2, 'sine', .2); noise(t, .5, .3, 7000, 2500, 'highpass'); },
      floor: t => tone(200, t, .12, 'sine', .4, 70),
      point: t => notes([659, 880, 1175], t, .08, .18, 'square', .13),
      win: THEMES.gokart.sfx.win,
    },
  };
  // Bom Oper: irama tegang, detak sumbu, dan ledakan.
  THEMES['bom-oper'] = {
    bpm: 132,
    music(i, bar, t) {
      const root = [45, 45, 46, 44][bar % 4];
      if (i % 4 === 0) tone(hz(root), t, .16, 'triangle', .32, hz(root), music);
      if (i % 4 === 2) tone(hz(root + 12), t, .08, 'square', .06, hz(root + 12), music);
      noise(t, .02, i % 4 === 2 ? .12 : .05, 6500, 6500, 'highpass', music);
      const n = [24, , , 27, , , 31, , 30, , , , , , , ,][i];
      if (n !== undefined && bar % 2) tone(hz(root + n), t, .14, 'square', .07, hz(root + n), music);
    },
    sfx: {
      join: THEMES['perang-cat'].sfx.join,
      dash: THEMES['perang-cat'].sfx.dash,
      pass: t => { tone(330, t, .14, 'square', .16, 990); noise(t, .06, .3, 1500, 1500, 'bandpass'); },
      tick: t => tone(1500, t, .04, 'square', .12),
      bomb: THEMES['perang-cat'].sfx.bomb,
      bump: THEMES['perang-cat'].sfx.bump,
      count: THEMES.gokart.sfx.count,
      go: THEMES.gokart.sfx.go,
      win: THEMES.gokart.sfx.win,
    },
  };
  // Petak Petasan: tabuhan kampung dengan nada pelog, desis sumbu, dan dentum petasan.
  THEMES['petak-petasan'] = {
    bpm: 112,
    music(i, bar, t) {
      const n = [[0, , 3, , 7, , 3, , 8, , 7, , 3, , 1, ,], [7, , 8, , 12, , 8, , 7, , 3, , 1, , 3, ,]][bar % 2][i];
      if (n !== undefined) tone(hz(64 + n), t, .3, 'triangle', .18, hz(64 + n), music);
      if (i % 8 === 0) tone(hz(40), t, .5, 'sine', .5, hz(40) * .97, music);
      if ([3, 6, 11, 14].includes(i)) noise(t, .05, .16, 900, 900, 'bandpass', music);
    },
    sfx: {
      join: THEMES['perang-cat'].sfx.join,
      place: t => { tone(240, t, .1, 'sine', .3, 120); noise(t + .03, .25, .18, 6000, 8000, 'highpass'); },
      bomb: t => { noise(t, .08, .9, 5000, 1200, 'highpass'); noise(t, .5, .7, 1600, 80); tone(130, t, .4, 'sine', .55, 38); },
      item: THEMES.gokart.sfx.item,
      splash: t => noise(t, .3, .25, 700, 2400, 'bandpass'),
      count: THEMES.gokart.sfx.count,
      go: THEMES.gokart.sfx.go,
      win: THEMES.gokart.sfx.win,
    },
  };
  const theme = THEMES[slug] || window.GAME_SOUND?.({ tone, noise, notes, hz, music })
    || { bpm: 100, music() {}, sfx: {} };

  // Ganti bunyi "bip" bawaan game. Argumen ke-5 adalah nama kejadiannya.
  const last = {};
  window.beep = (freq, time, type, volume = .05, name) => {
    if (muted || ctx.state !== 'running') return;
    if (name === 'win' && freq !== 523) return; // fanfare cukup dimainkan sekali
    const t = ctx.currentTime;
    if (t - last[name] < .07) return;          // tabrakan beruntun jangan menumpuk
    last[name] = t;
    if (theme.sfx[name]) theme.sfx[name](t, volume / .05);
    else tone(freq, t, time || .1, type || 'square', volume);
  };

  // Mesin gokart: nadanya mengikuti gokart tercepat.
  let engine, engineGain;
  if (slug === 'gokart' || slug === 'bola-gokart') {
    engine = ctx.createOscillator(); engineGain = ctx.createGain();
    const f = ctx.createBiquadFilter();
    engine.type = 'sawtooth'; engine.frequency.value = 60; f.frequency.value = 600; engineGain.gain.value = 0;
    engine.connect(f).connect(engineGain).connect(master); engine.start();
  }

  let step = 0, next = 0;
  setInterval(() => {
    master.gain.value = muted ? 0 : 1;
    if (ctx.state !== 'running') return;
    const playing = state === 'play', t = ctx.currentTime;
    music.gain.setTargetAtTime(playing ? .7 : .3, t, .3); // lebih pelan saat menunggu
    if (engine) {
      const speed = playing ? Math.max(0, ...[...players.values()].filter(p => p.racing).map(p => Math.abs(p.v || 0))) : 0;
      engine.frequency.setTargetAtTime(55 + speed * .22, t, .1);
      engineGain.gain.setTargetAtTime(playing ? .07 : 0, t, .1);
    }
    if (next < t) next = t + .05;
    while (next < t + .25) {
      theme.music(step % 16, step >> 4, next);
      step++; next += 60 / theme.bpm / 4;
    }
  }, 60);

  // Kalau dibuka langsung (bukan dari menu), browser minta satu klik dulu.
  const hint = Object.assign(document.createElement('button'), { type: 'button', textContent: '🔈 Klik untuk suara' });
  hint.style.cssText = 'position:fixed;top:14px;right:14px;z-index:5';
  const update = () => hint.hidden = ctx.state === 'running';
  ctx.onstatechange = update;
  document.body.append(hint); update();
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => ctx.resume());
  ctx.resume();
})();
