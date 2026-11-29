// 数值标定工具：按 card id 精确改字段，避免依赖整行文本
import fs from 'node:fs';

const cardPath = new URL('../server/cards.js', import.meta.url);
const battlePath = new URL('../server/battle.js', import.meta.url);

function load(p) { return fs.readFileSync(p, 'utf8'); }
function save(p, s) { fs.writeFileSync(p, s); }

function setCardField(src, id, field, value, occurrence = 1) {
  const anchor = `id: '${id}'`;
  const i = src.indexOf(anchor);
  if (i < 0) throw new Error(`card not found: ${id}`);
  const end = Math.min(src.length, i + 420);
  const block = src.slice(i, end);
  let seen = 0;
  const re = new RegExp(`\\b${field}: [0-9.]+`, 'g');
  const next = block.replace(re, (m) => {
    seen++;
    return seen === occurrence ? `${field}: ${value}` : m;
  });
  if (seen < occurrence) throw new Error(`field ${field} not found in ${id}`);
  return src.slice(0, i) + next + src.slice(end);
}

let cards = load(cardPath);
cards = setCardField(cards, 'cherrybomb', 'splash', 90);
cards = setCardField(cards, 'cobcannon', 'splash', 80);
cards = setCardField(cards, 'wintermelon', 'splash', 90);
cards = setCardField(cards, 'cherrybomb', 'speed', 120);
cards = setCardField(cards, 'jalapeno', 'speed', 120);
cards = setCardField(cards, 'squash', 'speed', 130);
cards = setCardField(cards, 'chomper', 'speed', 120);
save(cardPath, cards);

let b = load(battlePath);
if (!b.includes('HP_SCALE')) {
  b = b.replace('export const BATTLE_MAX_T = 100;', 'export const BATTLE_MAX_T = 100;\n// 血量整体放大：单场战斗落在 40~60 秒，而不是几秒互秒\nexport const HP_SCALE = 3;');
}
b = b.replace("    x: side === 'A' ? 70 + lane * 7 : 930 - lane * 7,", "    x: side === 'A' ? 70 + lane * 24 : 930 - lane * 24,");
b = b.replace('    hp: card.hp,\n    maxHp: card.hp,', '    hp: card.hp * HP_SCALE,\n    maxHp: card.hp * HP_SCALE,');
b = b.replace('      hit(b, u, e, base * 0.55, atkType);', '      hit(b, u, e, base * 0.4, atkType);');
save(battlePath, b);

console.log('ok');
