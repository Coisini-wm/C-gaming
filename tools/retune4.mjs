// 第三轮标定：
//  1) 给 0 攻击单位一点接触伤害 —— 否则"坚果墙 vs 大蒜"这类对局永不结束
//  2) 45 秒后伤害递增，强制分出胜负（避免 34% 对局打满 100 秒）
//  3) 削弱冒头的超模单卡
import fs from 'node:fs';

const cardPath = new URL('../server/cards.js', import.meta.url);
const battlePath = new URL('../server/battle.js', import.meta.url);

function setCardField(src, id, field, value) {
  const anchor = `id: '${id}'`;
  const i = src.indexOf(anchor);
  if (i < 0) throw new Error(`card not found: ${id}`);
  const end = Math.min(src.length, i + 420);
  const block = src.slice(i, end);
  const re = new RegExp(`\\b${field}: [0-9.]+`);
  if (!re.test(block)) throw new Error(`field ${field} not found in ${id}`);
  return src.slice(0, i) + block.replace(re, `${field}: ${value}`) + src.slice(end);
}

let cards = fs.readFileSync(cardPath, 'utf8');
for (const [id, atk] of Object.entries({
  sunflower: 8,
  wallnut: 12,
  tallnut: 12,
  pumpkin: 10,
  garlic: 8,
  torchwood: 6,
  magnet: 8,
  twinsunflower: 8,
})) {
  cards = setCardField(cards, id, 'atk', atk);
}
cards = setCardField(cards, 'chomper', 'atk', 900);
cards = setCardField(cards, 'chomper', 'interval', 9);
cards = setCardField(cards, 'jalapeno', 'atk', 950);
cards = setCardField(cards, 'squash', 'sun', 75);
fs.writeFileSync(cardPath, cards);

let b = fs.readFileSync(battlePath, 'utf8');
b = b.replace('export const BATTLE_MAX_T = 100;', 'export const BATTLE_MAX_T = 80;');
if (!b.includes('escalation')) {
  b = b.replace(
    'function hit(b, u, e, raw, atkType) {\n  const dmg = raw * typeMul(atkType, e) * (1 - effArmor(e, atkType)) * (e.takeMul || 1);',
    '// escalation: 45 秒后全场伤害递增，保证对局必然收尾\nfunction escalation(t) {\n  return 1 + Math.max(0, t - 45) * 0.035;\n}\n\nfunction hit(b, u, e, raw, atkType) {\n  const dmg = raw * escalation(b.t) * typeMul(atkType, e) * (1 - effArmor(e, atkType)) * (e.takeMul || 1);',
  );
}
fs.writeFileSync(battlePath, b);
console.log('retune4 ok');
