// Aturan bahan, resep, dan denah dapur. Dipakai game.js dan bot.js.
const TILE = 64, COLS = 15, ROWS = 11;
// # meja, T tomat, S selada, R roti, D daging, C talenan, K kompor, J jendela saji, X tong sampah.
// floor: dua warna lantai, counter: sisi dan permukaan meja, bg: latar layar.
const KITCHENS = [
  { name: 'Dapur Santai', note: 'Dapur biasa untuk pemanasan.',
    floor: ['#f1d9b5', '#e9cca2'], counter: ['#c98d5a', '#e5b27c'], bg: ['#b4502f', '#2a140c'], map: [
    '###T#S#R#D#####',
    '#             #',
    'C             K',
    '#             #',
    'C    #####    K',
    '#             #',
    'C             K',
    '#             #',
    '#             #',
    '#             #',
    '####X##JJ##X###',
  ] },
  { name: 'Dapur Terbelah', note: 'Tembok di tengah. Oper bahan lewat meja!',
    floor: ['#d9d3e8', '#cbc3df'], counter: ['#8c5a6e', '#b98497'], bg: ['#5a3a7a', '#1c1030'], map: [
    '##C#C####XK#K##',
    'T      #      #',
    '#      #      #',
    'S      #      R',
    '#      #      #',
    '#             #',
    '#      #      D',
    '#      #      #',
    '#      #      #',
    '#             #',
    '###X##JJJ######',
  ] },
  { name: 'Dapur Es', note: 'Lantainya licin, mengerem butuh jarak.', ice: true,
    floor: ['#e3f6ff', '#cdebfa'], counter: ['#5f8fb8', '#a9d4ee'], bg: ['#3b7ea8', '#0c2134'], map: [
    '####T##S##R####',
    '#             #',
    'C   ##   ##   K',
    'C             K',
    '#             #',
    'X     ###     D',
    '#             #',
    '#             #',
    'C   ##   ##   K',
    '#             #',
    '#####JJ#JJ#X###',
  ] },
  { name: 'Dapur Kapal', note: 'Ombak menggoyang kapal. Pegangan!', sway: true,
    floor: ['#c9965c', '#b8844e'], counter: ['#6b4126', '#9a6a42'], bg: ['#14708c', '#062430'], map: [
    '#####R#D#R#####',
    '#             #',
    'T             S',
    '#   ##   ##   #',
    'C             C',
    '#             #',
    'K     ###     K',
    '#             #',
    'K             C',
    '#             #',
    '##X##JJJJJ##X##',
  ] },
  { name: 'Pabrik Roti', note: 'Ban berjalan bisa membantu atau mengganggu.',
    floor: ['#b9c0c9', '#aab2bd'], counter: ['#59616e', '#8c95a3'], bg: ['#7a6a22', '#201c08'],
    belts: [{ y: 3, x0: 1, x1: 13, dir: 1 }, { y: 7, x0: 1, x1: 13, dir: -1 }], map: [
    '###T#S###R#D###',
    '#             #',
    'C             K',
    '#             #',
    'C   #######   K',
    '#             #',
    'C   #######   K',
    '#             #',
    '#             #',
    '#             #',
    '###X##JJJ##X###',
  ] },
  { name: 'Warung Malam', note: 'Listrik padam, hanya sekitar koki yang terang.', dark: true,
    floor: ['#8d7b68', '#7f6e5c'], counter: ['#4b3527', '#75553c'], bg: ['#23284a', '#05060f'], map: [
    '##T##S###R##D##',
    '#             #',
    '#             #',
    'C   #     #   K',
    'C   #     #   K',
    '#   #     #   #',
    'C   #     #   K',
    '#             #',
    '#             #',
    '#             #',
    '##X###JJJ###X##',
  ] },
  { name: 'Dapur Taman', note: 'Meja-meja piknik bikin jalan berliku.',
    floor: ['#8fce6a', '#82c25e'], counter: ['#8a5a34', '#c08a55'], bg: ['#3f7a35', '#10240c'], map: [
    '###############',
    'T             R',
    '#  ##  C  ##  #',
    'S             D',
    '#             #',
    'C  ##  #  ##  K',
    '#             #',
    'C             K',
    '#  ##  C  ##  #',
    '#             #',
    '###X##JJJ##X###',
  ] },
];
const TEAMS = [{ name: 'Merah', color: '#ff5d5d' }, { name: 'Biru', color: '#4db8ff' }];
const CRATES = { T: 'tomat', S: 'selada', R: 'roti', D: 'daging' };
const RECIPES = [
  { name: 'Salad', parts: ['selada', 'tomat'], price: 40 },
  { name: 'Roti Daging', parts: ['roti', 'daging'], price: 50 },
  { name: 'Burger', parts: ['roti', 'daging', 'selada'], price: 80 },
  { name: 'Burger Jumbo', parts: ['roti', 'daging', 'selada', 'tomat'], price: 110 },
];
const CHOP_TIME = 2.5, COOK_TIME = 8, BURN_TIME = 9;

// Isi tangan atau meja: { raw: 'tomat' } mentah, { parts: [...] } siap saji, { burnt: true } gosong.
const inside = (parts, recipe) => parts.every(x => recipe.parts.includes(x));
const sameDish = (item, recipe) => !!item?.parts && item.parts.length === recipe.parts.length && inside(item.parts, recipe);
// Dua bahan siap bisa digabung kalau tidak dobel dan masih bagian dari salah satu resep.
function combine(a, b) {
  if (!a?.parts || !b?.parts || a.parts.some(x => b.parts.includes(x))) return null;
  const parts = [...a.parts, ...b.parts];
  return RECIPES.some(r => inside(parts, r)) ? { parts } : null;
}
