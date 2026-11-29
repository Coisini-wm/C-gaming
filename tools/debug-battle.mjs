import { createBattle, stepBattle } from '../server/battle.js';

const b = createBattle(
  ['wallnut', 'tallnut', 'peashooter', 'snowpea', 'gatling'],
  ['peashooter', 'repeater', 'snowpea', 'cabbagepult', 'gatling'],
  7,
);

let n = 0;
while (!b.over && n++ < 4000) {
  stepBattle(b, 1 / 30);
  if (n % 60 === 0) {
    const line = b.units
      .filter((u) => u.alive)
      .map((u) => `${u.side}:${u.name.slice(0, 2)} x${Math.round(u.x)} y${u.y.toFixed(1)} hp${Math.round(u.hp)} 承${Math.round(u.taken)}`)
      .join(' | ');
    console.log(`t=${b.t.toFixed(0)}s  ${line}`);
  }
}
console.log('\n结果', b.winner, b.t.toFixed(1) + 's');
for (const u of b.units) {
  console.log(`  ${u.side} ${u.name.padEnd(6, '　')} 造成${Math.round(u.dmg)} 承受${Math.round(u.taken)} 击杀${u.kills} 存活${u.alive}`);
}
