import { runBattle } from '../server/battle.js';

const A = ['cobcannon', 'wallnut', 'sunflower', 'garlic', 'potatomine'];
const B = ['peashooter', 'repeater', 'snowpea', 'cabbagepult', 'gatling'];
const C = ['peashooter', 'wallnut', 'sunflower', 'cherrybomb', 'threepeater'];

function duel(a, b, n = 60) {
  const w = { A: 0, B: 0, draw: 0 };
  let t = 0;
  for (let i = 0; i < n; i++) {
    const r = runBattle(a, b, i * 7 + 1);
    w[r.winner]++;
    t += r.t;
  }
  return { w, avg: (t / n).toFixed(1) };
}

console.log('cob队 vs 五张中级卡:', JSON.stringify(duel(A, B)));
console.log('cob队 vs 五张中级卡(互换):', JSON.stringify(duel(B, A)));
console.log('无cob对照:', JSON.stringify(duel(C, B)));

const r = runBattle(A, B, 1);
console.log('\n单元统计:');
for (const u of r.units) console.log(`  ${u.side}:${u.name} 伤害${u.dmg} 击杀${u.kills} 剩血${u.hp}`);
