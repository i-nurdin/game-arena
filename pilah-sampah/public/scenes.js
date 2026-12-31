// Latar arena, semuanya digambar di canvas berukuran 1000 x 760.
const SCENES = (() => {
  const disc = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const box = (g, x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const tri = (g, color, ...p) => { g.fillStyle = color; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.fill(); };
  const sky = (g, top, bottom) => {
    const fade = g.createLinearGradient(0, 0, 0, 240);
    fade.addColorStop(0, top); fade.addColorStop(1, bottom);
    g.fillStyle = fade; g.fillRect(0, 0, 1000, 240);
  };
  const ground = (g, color) => { g.fillStyle = color; g.fillRect(0, 230, 1000, 530); };
  const cloud = (g, x, y) => { for (const [dx, dy, r] of [[0, 0, 24], [26, -10, 30], [56, 0, 22]]) disc(g, x + dx, y + dy, r, '#ffffffdd'); };
  const tree = (g, x, y, s, leaf) => {
    box(g, x - 7 * s, y - 40 * s, 14 * s, 44 * s, 4, '#7a4a25');
    for (const [dx, dy, r] of [[-22, -52, 24], [22, -52, 24], [0, -74, 30]]) disc(g, x + dx * s, y + dy * s, r * s, leaf);
  };
  const dots = (g, color, r, list) => list.forEach(([x, y]) => disc(g, x, y, r, color));
  const SPOTS = [[90, 330], [240, 470], [130, 640], [370, 360], [450, 610], [580, 420], [660, 690], [760, 330], [880, 520], [940, 690], [300, 700], [720, 560]];

  return {
    taman: { name: 'Taman Kota', draw(g) {
      sky(g, '#7ecbf5', '#d6f1ff'); cloud(g, 120, 90); cloud(g, 760, 70);
      ground(g, '#6dbb58');
      g.strokeStyle = '#e6d3a3'; g.lineWidth = 90; g.beginPath(); g.moveTo(-40, 650); g.bezierCurveTo(280, 420, 640, 760, 1040, 440); g.stroke();
      dots(g, '#ffffffaa', 5, SPOTS); dots(g, '#ff86c8', 4, SPOTS.map(([x, y]) => [x + 34, y - 22]));
      for (const x of [40, 350, 650, 960]) tree(g, x, 250, 1.1, '#3f9142');
    } },
    pantai: { name: 'Pantai', draw(g) {
      sky(g, '#59b7f0', '#ffe3b0'); disc(g, 850, 80, 46, '#ffd84d');
      box(g, 0, 160, 1000, 90, 0, '#2a92c9');
      g.strokeStyle = '#ffffffaa'; g.lineWidth = 5;
      for (let x = 20; x < 1000; x += 110) { g.beginPath(); g.arc(x, 205, 24, .2, 2.9); g.stroke(); }
      ground(g, '#f2d48f');
      dots(g, '#d9b56a', 6, SPOTS); dots(g, '#ff9a8a', 9, [[150, 380], [820, 660], [520, 710]]);
      for (const x of [60, 930]) {
        box(g, x - 8, 130, 16, 140, 6, '#8a5a30');
        for (const [dx, dy] of [[-60, -5], [60, -5], [-42, -40], [42, -40], [0, -52]]) tri(g, '#2f8f4e', x, 128, x + dx, 128 + dy, x + dx * .5, 148 + dy * .5);
      }
    } },
    sekolah: { name: 'Halaman Sekolah', draw(g) {
      sky(g, '#9ed8ff', '#e8f6ff'); cloud(g, 80, 60);
      box(g, 130, 90, 740, 150, 0, '#f6e3b4'); tri(g, '#c2452d', 100, 95, 500, 10, 900, 95);
      for (let x = 160; x < 860; x += 88) if (x < 440 || x > 500) box(g, x, 120, 52, 46, 6, '#6fb3d9');
      box(g, 462, 160, 76, 80, 8, '#8a5a30');
      box(g, 72, 50, 6, 190, 2, '#777'); box(g, 78, 52, 62, 21, 0, '#e8422f'); box(g, 78, 73, 62, 21, 0, '#fff');
      ground(g, '#b9b4aa');
      g.strokeStyle = '#ffffff99'; g.lineWidth = 5; g.strokeRect(180, 320, 640, 370);
      g.beginPath(); g.arc(500, 505, 90, 0, 7); g.moveTo(500, 320); g.lineTo(500, 690); g.stroke();
      for (const x of [45, 955]) tree(g, x, 270, 1, '#4f9d46');
    } },
    pasar: { name: 'Pasar', draw(g) {
      sky(g, '#ffd59a', '#fff0d2');
      for (let i = 0; i < 4; i++) {
        const x = 30 + i * 245, color = ['#e8574a', '#3d8ecf', '#f0a92e', '#8a62c4'][i];
        box(g, x + 10, 120, 195, 120, 0, '#a8743f'); box(g, x + 24, 170, 167, 36, 6, '#7a4a25');
        for (let k = 0; k < 6; k++) disc(g, x + 45 + k * 26, 170, 13, ['#ff5d5d', '#ffb020', '#6fbf3b'][(i + k) % 3]);
        for (let k = 0; k < 5; k++) { box(g, x + k * 43, 70, 43, 48, 0, k % 2 ? '#fff' : color); disc(g, x + 21.5 + k * 43, 118, 21.5, k % 2 ? '#fff' : color); }
      }
      ground(g, '#c99f74');
      g.strokeStyle = '#a87f57'; g.lineWidth = 3;
      for (let y = 290; y < 760; y += 60) for (let x = (y / 60 & 1) * 50; x < 1000; x += 100) g.strokeRect(x, y, 100, 60);
    } },
    hutan: { name: 'Hutan', draw(g) {
      sky(g, '#8fd0c0', '#d4f0d8');
      for (let x = 0; x <= 1000; x += 90) tri(g, '#2c6b48', x - 70, 240, x, 60 + (x % 270) / 4, x + 70, 240);
      ground(g, '#4f8f45');
      box(g, -20, 560, 1040, 70, 30, '#4aa6d6');
      g.strokeStyle = '#ffffff77'; g.lineWidth = 4;
      for (let x = 60; x < 1000; x += 170) { g.beginPath(); g.moveTo(x, 595); g.lineTo(x + 60, 595); g.stroke(); }
      dots(g, '#3d7537', 16, SPOTS);
      for (const x of [30, 340, 660, 975]) tree(g, x, 270, 1.3, '#23633a');
    } },
    malam: { name: 'Malam Kota', draw(g) {
      sky(g, '#101a3d', '#35406e'); disc(g, 880, 70, 34, '#fff3b8'); disc(g, 896, 60, 30, '#19254d');
      for (let i = 0; i < 30; i++) disc(g, (i * 137) % 1000, (i * 53) % 110 + 10, 2, '#fff');
      for (let i = 0; i < 9; i++) {
        const x = i * 115, h = 90 + (i * 67) % 100;
        box(g, x, 240 - h, 100, h, 0, '#1b2147');
        for (let y = 252 - h; y < 220; y += 26) for (let k = 0; k < 3; k++) if ((i + k + y) % 3) box(g, x + 14 + k * 28, y, 14, 14, 2, '#ffd86b');
      }
      ground(g, '#4a4f63');
      for (let x = 30; x < 1000; x += 130) box(g, x, 500, 70, 12, 4, '#e8d36a');
      dots(g, '#ffffff22', 60, [[150, 340], [850, 340], [500, 680]]);
    } },
  };
})();
