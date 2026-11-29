// 平衡性回归：随机组队跑大量对局，检查
//   1) 战斗一定能终止
//   2) 胜负分布不出现某个阵营碾压
//   3) 平均时长落在 25~75 秒
//   4) 找出胜率异常的单卡，人工复核
import { DRAFT_CARDS, SUN_BUDGET, cardById } from '../server/cards.js';
import { createBattle, stepBattle, runBattle } from '../server/battle.js';

function pickTeam(rand, pool) {
  const out = [];
  let sun = 0;
  const bag = [...pool];
  while (out.length < 5) {
    const i = Math.floor(rand() * bag.length);
    const c = bag.splice(i, 1)[0];
    if (!c) break;
    if (sun + c.sun > SUN_BUDGET) continue;
    out.push(c);
    sun += c.sun;
  }
  return out;
}

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261128);
const N = Number(process.env.N || 400);
let aWin = 0, bWin = 0, draw = 0, totalT = 0, timeouts = 0;
const used = new Map();
const wins = new Map();

for (let i = 0; i < N; i++) {
  const teamA = pickTeam(rand, DRAFT_CARDS);
  const teamB = pickTeam(rand, DRAFT_CARDS);
  if (teamA.length < 5 || teamB.length < 5) continue;
  const res = runBattle(teamA.map((c) => c.id), teamB.map((c) => c.id), i + 1);
  if (res.winner === 'A') aWin++;
  else if (res.winner === 'B') bWin++;
  else draw++;
  totalT += res.t;
  if (res.t >= 99.9) timeouts++;
  for (const c of teamA) used.set(c.id, (used.get(c.id) || 0) + 1);
  for (const c of teamB) used.set(c.id, (used.get(c.id) || 0) + 1);
  if (res.winner === 'A') for (const c of teamA) wins.set(c.id, (wins.get(c.id) || 0) + 1);
  if (res.winner === 'B') for (const c of teamB) wins.set(c.id, (wins.get(c.id) || 0) + 1);
}

console.log(`对局数: ${N}`);
console.log(`A 胜 ${aWin} / B 胜 ${bWin} / 平 ${draw}`);
console.log(`平均时长: ${(totalT / N).toFixed(1)}s  (打到超时 ${timeouts} 场)`);

const rows = [...used.entries()]
  .map(([id, n]) => ({ name: cardById(id).name, sun: cardById(id).sun, n, w: wins.get(id) || 0, rate: (wins.get(id) || 0) / n }))
  .sort((a, b) => b.rate - a.rate);
console.log('\n单卡出场胜率（样本 >= 20）:');
for (const r of rows.filter((r) => r.n >= 20)) {
  console.log(`  ${r.name.padEnd(6, '　')} 阳光${String(r.sun).padStart(3)}  出场${String(r.n).padStart(3)}  胜率 ${(r.rate * 100).toFixed(0)}%`);
}

// 样例战报
const demoA = ['peashooter', 'wallnut', 'sunflower', 'cherrybomb', 'cobcannon'];
const demoB = ['snowpea', 'tallnut', 'torchwood', 'squash', 'threepeater'];
const b = createBattle(demoA, demoB, 42);
let guard = 0;
const logLines = [];
let lastLogged = 0;
while (!b.over && guard++ < 20000) {
  stepBattle(b, 1 / 30);
  if (b.t - lastLogged >= 3) {
    lastLogged = b.t;
    const alive = b.units.filter((u) => u.alive).map((u) => `${u.side}:${u.name}(${Math.round(u.hp)})`).join(' ');
    logLines.push(`t=${b.t.toFixed(1)}s  ${alive}`);
  }
}
console.log('\n样例战报 (A: 豌豆/坚果/向日葵/樱桃/加农炮  vs  B: 寒冰/高坚果/火炬/窝瓜/三线):');
for (const l of logLines.slice(0, 12)) console.log('  ' + l);
console.log(`  => 胜者 ${b.winner}，用时 ${b.t.toFixed(1)}s`);
