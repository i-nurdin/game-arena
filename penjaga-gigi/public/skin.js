// Dipakai layar utama dan stik HP supaya skin terlihat sama persis.
const COLORS = ['#ff5d5d','#4db8ff','#ffc83d','#6fe08a','#c590ff','#ff9a3d','#ff86c8','#e8e8e8','#35d6c8','#8b93ff'];
const PATTERNS = { polos: 'Polos', garis: 'Garis', totol: 'Totol', bintang: 'Bintang', belah: 'Belah dua', zigzag: 'Zigzag' };

const TEAMS = [{ name: 'Merah', color: '#ff5d5d' }, { name: 'Biru', color: '#4db8ff' }];

// Gambar badan bola berpusat di (0, 0).
function drawSkin(g, r, color, pattern) {
  g.save();
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = color; g.fill(); g.clip();
  g.fillStyle = g.strokeStyle = '#0b243088';
  const dot = (x, y, s) => { g.beginPath(); g.arc(x * r, y * r, s * r, 0, 7); g.fill(); };
  if (pattern === 'garis') for (const y of [-.7, -.1, .5]) g.fillRect(-r, y * r, r * 2, r * .25);
  if (pattern === 'totol') for (const [x, y] of [[-.55,-.45],[.45,-.55],[0,0],[-.45,.55],[.55,.4],[-.9,.05],[.95,-.1],[.05,-.9],[.05,.9]]) dot(x, y, .18);
  if (pattern === 'bintang') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 - Math.PI / 2, d = r * (i % 2 ? .38 : .9);
      g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    g.fill();
  }
  if (pattern === 'belah') g.fillRect(0, -r, r, r * 2);
  if (pattern === 'zigzag') {
    g.lineWidth = r * .22;
    for (const y of [-.45, .35]) {
      g.beginPath();
      for (let i = 0; i <= 6; i++) g.lineTo((i / 3 - 1) * r, (y + (i % 2 ? .3 : 0)) * r);
      g.stroke();
    }
  }
  const shine = g.createRadialGradient(-r * .35, -r * .45, 1, -r * .35, -r * .45, r * .8);
  shine.addColorStop(0, '#ffffffdd'); shine.addColorStop(1, '#ffffff00');
  g.fillStyle = shine; g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.strokeStyle = '#0b2430'; g.lineWidth = Math.max(2, r / 10); g.stroke();
}
