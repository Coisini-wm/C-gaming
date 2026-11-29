// 坦克血量扫描：找到"有肉盾 ≈ 五五开"的数值档位
import { CARD_MAP } from '../server/cards.js';
import { runBattle } from '../server/battle.js';

const TANKS = ['wallnut', 'tallnut', 'pumpkin', 'garlic'];
const BASE = Object.fromEntries(TANKS.map((id) => [id, CARD_MAP.get(id).hp]));

const CASES = [
  ['2 肉盾 + 3 输出 vs 5 输出', ['wallnut', 'tallnut', 'peashooter', 'snowpea', 'gatling'], ['peashooter', 'repeater', 'snowpea', 'cabbagepult', 'gatling']],
  ['南瓜头 + 4 输出 vs 5 输出', ['pumpkin', 'peashooter', 'repeater', 'snowpea', 'gatling'], ['peashooter', 'repeater', 'snowpea', 'cabbagepult', 'gatling']],
];

function run(a, b, n = 40) {
  let w = 0;
  for (let i = 0; i < n; i++) if (runBattle(a, b, i * 17 + 5).winner === 'A') w++;
  return w / n;
}

for (const k of [1, 0.8, 0.65, 0.55, 0.45, 0.35]) {
  for (const id of TANKS) CARD_MAP.get(id).hp = Math.round(BASE[id] * k);
  const out = CASES.map(([name, a, b]) => `${name.split(' vs')[0]}: ${(run(a, b) * 100).toFixed(0)}%`);
  console.log(`血量 ×${k}  (坚果 ${CARD_MAP.get('wallnut').hp} / 高坚果 ${CARD_MAP.get('tallnut').hp} / 南瓜头 ${CARD_MAP.get('pumpkin').hp})`);
  for (const line of out) console.log('   ' + line);
}
