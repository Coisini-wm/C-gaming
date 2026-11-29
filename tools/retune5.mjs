// 第四轮标定：收掉最后两个极端值 + 行动顺序按 tick 交替，消除 A 方先手优势
import fs from 'node:fs';

const cardPath = new URL('../server/cards.js', import.meta.url);
const battlePath = new URL('../server/battle.js', import.meta.url);

function setCardField(src, id, field, value) {
  const i = src.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card not found: ' + id);
  const end = Math.min(src.length, i + 420);
  const block = src.slice(i, end);
  const re = new RegExp(`\\b${field}: [0-9.]+`);
  if (!re.test(block)) throw new Error(`field ${field} missing in ${id}`);
  return src.slice(0, i) + block.replace(re, `${field}: ${value}`) + src.slice(end);
}

let cards = fs.readFileSync(cardPath, 'utf8');
cards = setCardField(cards, 'torchwood', 'hp', 900);
cards = setCardField(cards, 'garlic', 'hp', 780);
cards = setCardField(cards, 'chomper', 'interval', 11);
cards = setCardField(cards, 'jalapeno', 'atk', 880);
cards = cards.replace(
  "aura: { kind: 'convert', value: 0.35, radius: 300, from: 'physical', to: 'fire' },",
  "aura: { kind: 'convert', value: 0.5, radius: 360, from: 'physical', to: 'fire' },",
);
fs.writeFileSync(cardPath, cards);

let b = fs.readFileSync(battlePath, 'utf8');
// 辣椒只烧本车道（原来 1.6 的容差会顺带烧到相邻车道）
b = b.replace('      if (Math.abs(e.y - u.y) > 1.6) continue;', '      if (Math.abs(e.y - u.y) > 1.05) continue;');
// 行动顺序按 tick 交替，抵消"A 方先出手"
b = b.replace(
  '  // 行动\n  for (const u of b.units) {',
  '  // 行动（按 tick 奇偶交替顺序，避免固定先手优势）\n  const ticking = Math.floor(b.t / dt) % 2 === 0;\n  const order = ticking ? b.units : [...b.units].reverse();\n  for (const u of order) {',
);
fs.writeFileSync(battlePath, b);
console.log('retune5 ok');
