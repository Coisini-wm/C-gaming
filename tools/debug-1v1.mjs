import { createBattle, stepBattle } from '../server/battle.js';

const cases = [
  ['spikeweed', 'threepeater'],
  ['spikeweed', 'spikeweed'],
  ['garlic', 'garlic'],
  ['torchwood', 'sunflower'],
  ['zombie_balloon', 'spikeweed'],
];

for (const [a, b] of cases) {
  const bt = createBattle([a], [b], 11);
  let n = 0;
  while (!bt.over && n++ < 5000) stepBattle(bt, 1 / 30);
  const ua = bt.units[0];
  const ub = bt.units[1];
  console.log(
    `${a} vs ${b}: 胜者 ${bt.winner} 用时 ${bt.t.toFixed(1)}s | A hp ${Math.round(ua.hp)} x${Math.round(ua.x)} y${ua.y.toFixed(1)} | B hp ${Math.round(ub.hp)} x${Math.round(ub.x)} y${ub.y.toFixed(1)}`,
  );
}
