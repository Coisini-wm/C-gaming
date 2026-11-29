// 复现：坦克卡（速度 0）是否真的在"分摊伤害"
import { runBattle } from '../server/battle.js';

const cases = [
  { name: '2 肉盾 + 3 输出  vs  5 输出', a: ['wallnut', 'tallnut', 'peashooter', 'snowpea', 'gatling'], b: ['peashooter', 'repeater', 'snowpea', 'cabbagepult', 'gatling'], n: 40 },
  { name: '南瓜头 + 4 输出  vs  5 输出', a: ['pumpkin', 'peashooter', 'repeater', 'snowpea', 'gatling'], b: ['peashooter', 'repeater', 'snowpea', 'cabbagepult', 'gatling'], n: 40 },
];

for (const c of cases) {
  let win = 0, dur = 0;
  const surv = new Map();
  const hpLeft = new Map();
  for (let i = 0; i < c.n; i++) {
    const r = runBattle(c.a, c.b, i * 13 + 3);
    if (r.winner === 'A') win++;
    dur += r.t;
    for (const u of r.units) {
      if (u.side !== 'A') continue;
      surv.set(u.name, (surv.get(u.name) || 0) + (u.hp > 0 ? 1 : 0));
      hpLeft.set(u.name, (hpLeft.get(u.name) || 0) + u.hp);
    }
  }
  console.log(`\n=== ${c.name} ===`);
  console.log(`A 胜率 ${(win / c.n * 100).toFixed(0)}% · 均局 ${(dur / c.n).toFixed(1)}s`);
  for (const [name, s] of surv) {
    const avgHp = Math.round(hpLeft.get(name) / c.n);
    console.log(`  ${name.padEnd(6, '　')} 存活 ${String(s).padStart(2)}/${c.n}  平均剩余血量 ${avgHp}`);
  }
}
