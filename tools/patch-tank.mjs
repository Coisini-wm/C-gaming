// 坦克机制重做（真正的"分摊伤害"）：
//   1) 索敌改为"射程内优先补刀"——优先打残血单位，而不是死磕满血肉盾
//      （原来所有远程都在打最近的坦克，伤害全部溢出成无效输出）
//   2) 新增 guard：站在队友身前的肉盾，替队友吃下 35% 的伤害
//      —— 这才是"分摊伤害"，而不是"把火力全部吸走"
//   3) 肉盾会随队推进（前排站位），不再是站在出生点的雕像
import fs from 'node:fs';

const battlePath = new URL('../server/battle.js', import.meta.url);
const cardPath = new URL('../server/cards.js', import.meta.url);

let b = fs.readFileSync(battlePath, 'utf8');
const repB = (a, c) => {
  if (!b.includes(a)) throw new Error('battle miss: ' + a.slice(0, 50));
  b = b.replace(a, c);
};

// --- 索敌重写 ---
repB(`  // 撑杆 / 飞行单位无视嘲讽
  // 嘲讽只对近战/冲脸单位生效：远程单位不吃嘲讽，只按距离自然索敌
  // （否则一个 50 阳光的坚果墙就能把对面 5 个远程单位的火力全吸走）
  const obeysTaunt = !u.tags.includes('jump') && !u.tags.includes('flying') && u.range <= 150;
  let taunter = null;
  let tauntD = Infinity;
  let best = pool[0];
  let bestD = dist(u, best);
  for (const e of pool) {
    const d = dist(u, e);
    if (obeysTaunt && e.tags.includes('taunt') && d <= TAUNT_RADIUS && d < tauntD) {
      taunter = e;
      tauntD = d;
    }
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  const target = taunter || best;
  return { target, inRange: dist(u, target) <= u.range + 6 };`,
`  const inRangeList = pool.filter((e) => dist(u, e) <= u.range + 6);

  // 嘲讽只对近战/冲脸单位生效（远程单位不吃嘲讽，否则一个坚果墙就能吸走对面全部火力）
  const obeysTaunt = !u.tags.includes('jump') && !u.tags.includes('flying') && u.range <= 150;
  if (obeysTaunt && inRangeList.length) {
    let taunter = null;
    let tauntD = Infinity;
    for (const e of inRangeList) {
      if (!e.tags.includes('taunt')) continue;
      const d = dist(u, e);
      if (d <= TAUNT_RADIUS && d < tauntD) {
        taunter = e;
        tauntD = d;
      }
    }
    if (taunter) return { target: taunter, inRange: true };
  }

  if (inRangeList.length) {
    // 射程内优先补刀：打残血的，而不是把输出浪费在满血肉盾上
    let pick = inRangeList[0];
    for (const e of inRangeList) if (e.hp < pick.hp) pick = e;
    return { target: pick, inRange: true };
  }

  // 射程内没人：朝最近的敌人推进
  let near = pool[0];
  let nearD = dist(u, pool[0]);
  for (const e of pool) {
    const d = dist(u, e);
    if (d < nearD) {
      nearD = d;
      near = e;
    }
  }
  return { target: near, inRange: false };`);

// --- 分摊伤害 ---
repB(`function acquire(b, u) {`,
`/** 站在队友身前的肉盾：替队友吃下 guard 比例的伤害 */
function guardFor(b, e, atk) {
  let best = null;
  let bestD = Infinity;
  const dir = Math.sign(atk.x - e.x);
  for (const g of b.units) {
    if (!g.alive || g === e || g.side !== e.side || !g.guard) continue;
    const d = dist(g, e);
    if (d > 260) continue;
    if (Math.sign(g.x - e.x) !== dir) continue; // 必须挡在队友与攻击者之间
    if (d < bestD) {
      best = g;
      bestD = d;
    }
  }
  return best;
}

function acquire(b, u) {`);

repB(`  // 投手克空中
  if (u.tags.includes('lob') && e.tags.includes('flying')) dmg *= 1.8;
  damage(b, u, e, dmg);`,
`  // 投手克空中
  if (u.tags.includes('lob') && e.tags.includes('flying')) dmg *= 1.8;
  const guard = guardFor(b, e, u);
  if (guard) {
    const shared = dmg * guard.guard;
    dmg -= shared;
    damage(b, u, guard, shared * (1 - effArmor(guard, atkType)));
  }
  damage(b, u, e, dmg);`);

// --- 单位字段 ---
repB(`    rage: card.rage || 0,`, `    rage: card.rage || 0,
    guard: card.guard || 0,`);

fs.writeFileSync(battlePath, b);

// --- 卡牌：给肉盾加 guard ---
let c = fs.readFileSync(cardPath, 'utf8');
function setNum(src, id, field, value) {
  const i = src.indexOf(`id: '${id}'`);
  const end = Math.min(src.length, i + 460);
  const block = src.slice(i, end);
  const re = new RegExp(`\\b${field}: [0-9.]+`);
  if (!re.test(block)) throw new Error(`field ${field} missing in ${id}`);
  return src.slice(0, i) + block.replace(re, `${field}: ${value}`) + src.slice(end);
}
const GUARD = { wallnut: 0.35, tallnut: 0.4, pumpkin: 0.3, garlic: 0.3 };
for (const [id, v] of Object.entries(GUARD)) {
  const i = c.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card ' + id);
  const end = Math.min(c.length, i + 460);
  let block = c.slice(i, end);
  if (/\bguard: [0-9.]+/.test(block)) {
    block = block.replace(/\bguard: [0-9.]+/, `guard: ${v}`);
  } else {
    block = block.replace(/\barmor: [0-9.]+,/, (m) => `${m} guard: ${v},`);
  }
  c = c.slice(0, i) + block + c.slice(end);
}
fs.writeFileSync(cardPath, c);

console.log('坦克分摊机制已写入');
