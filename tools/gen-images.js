// Genera una ilustración SVG por producto (public/img/products/<id>.svg)
// Uso: node tools/gen-images.js
const fs = require('fs');
const path = require('path');
const products = require('../db/products.json');

const PALETTE = {
  boda:       ['#fdf2f8', '#fbcfe8', '#f9a8d4'],
  graduacion: ['#eff6ff', '#bfdbfe', '#93c5fd'],
  xv:         ['#faf5ff', '#e9d5ff', '#d8b4fe'],
  bautizos:   ['#f0fdfa', '#99f6e4', '#5eead4'],
  infantiles: ['#fffbeb', '#fde68a', '#fcd34d'],
  'para-el':  ['#f1f5f9', '#cbd5e1', '#94a3b8'],
  'para-ella':['#fff1f2', '#fecdd3', '#fda4af'],
};
// Emoji más fiel al producto (solo para la imagen)
const EMOJI = { 7:'🍹', 15:'🧴', 18:'📸', 31:'👝', 32:'🎧', 33:'🧰' };

const dir = path.join(__dirname, '..', 'public', 'img', 'products');
fs.mkdirSync(dir, { recursive: true });

for (const p of products) {
  const [c0, c1, c2] = PALETTE[p.category] || PALETTE.infantiles;
  const e = EMOJI[p.id] || p.emoji;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420" width="640" height="420" role="img" aria-label="${p.name.replace(/&/g,'&amp;')}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>
<radialGradient id="r"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".35"/></radialGradient></defs>
<rect width="640" height="420" fill="url(#g)"/>
<circle cx="90" cy="70" r="46" fill="${c2}" opacity=".35"/><circle cx="560" cy="350" r="70" fill="${c2}" opacity=".35"/><circle cx="585" cy="60" r="22" fill="#fff" opacity=".6"/><circle cx="55" cy="355" r="16" fill="#fff" opacity=".6"/>
<circle cx="320" cy="215" r="150" fill="url(#r)"/>
<ellipse cx="320" cy="338" rx="85" ry="10" fill="#000" opacity=".08"/>
<text x="320" y="262" font-size="165" text-anchor="middle" font-family="'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif">${e}</text>
</svg>`;
  fs.writeFileSync(path.join(dir, p.id + '.svg'), svg);
}
console.log(products.length + ' imágenes generadas en public/img/products');
