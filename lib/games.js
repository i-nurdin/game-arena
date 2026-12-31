// Mendaftar game secara otomatis: setiap folder yang punya game.json dan public/.
const fs = require('fs');
const path = require('path');

module.exports = root => fs.readdirSync(root, { withFileTypes: true })
  // Folder berawalan _ (misalnya _contoh) sengaja dilewati.
  .filter(d => d.isDirectory() && /^[a-z0-9][a-z0-9-]*$/.test(d.name) && !['hub', 'lib', 'docs', 'node_modules'].includes(d.name))
  .flatMap(({ name: slug }) => {
    const file = path.join(root, slug, 'game.json');
    if (!fs.existsSync(file)) return [];
    try {
      const g = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!g.title || !fs.existsSync(path.join(root, slug, 'public', 'index.html'))) throw new Error('butuh "title" dan public/index.html');
      return [{
        slug,
        title: String(g.title),
        desc: String(g.desc || ''),
        tag: String(g.tag || 'Game'),
        category: String(g.category || 'Lainnya').slice(0, 20),
        color: /^#[0-9a-f]{3,8}$/i.test(g.color) ? g.color : '#3b2a6e',
        // Jumlah pemain per tim: true berarti 2, atau angka 1-4. false = bukan game tim.
        teams: g.teams === true ? 2 : [1, 2, 3, 4].includes(g.teams) ? g.teams : false,
        order: Number(g.order) || 1000,
      }];
    } catch (error) {
      console.warn(`Game "${slug}" dilewati: ${error.message}`);
      return [];
    }
  })
  .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
