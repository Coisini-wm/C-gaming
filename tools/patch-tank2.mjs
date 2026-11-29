// 坦克机制重做：真正的"分摊伤害" + 射程内优先补刀
import fs from 'node:fs';

const battlePath = new URL('../server/battle.js', import.meta.url);
const cardPath = new URL('../server/cards.js', import.meta.url);

let b = fs.readFileSync(battlePath, 'utf8');

function replaceFunction(src, signature, body) {
  const start = src.indexOf(signature);
  if (start < 0) throw new Error('not found: ' + signature);
  const end = src.indexOf('\n}\n', start);
  if (end < 0) throw new Error('end not found: ' + signature);
  return src.slice(0, start) + body + src.slice(end + 3);
}

const NEW_ACQUIRE = `function acquire(b, u) {
  const es = b.units.filter((e) => e.alive && e.side !== u.side);
  if (!es.length) return null;

  // 空中单位：射程 <=150 的地面单位打不到，只有投手 / 魔法 / 爆炸能威胁
  const canHitAir =
    u.range > 150 || u.tags.includes('lob') || u.typeNow === 'magic' || u.typeNow === 'explosive';
  const reachable = es.filter((e) => !e.tags.includes('flying') || canHitAir);
  const pickable = reachable.filter((e) => e.targetable);
  const pool = pickable.length ? pickable : reachable;
  if (!pool.length) return { target: null };

  const inRangeList = pool.filter((e) => dist(u, e) <= u.range + 6);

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
    // 射程内优先补刀：打残血的，而不是把输出全浪费在满血肉盾上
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
  return { target: near, inRange: false };
}
`;

const GUARD_FN = `/** 站在队友身前的肉盾：替队友吃下 guard 比例的伤害（"分摊"而不是"全吸"） */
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

`;

b = replaceFunction(b, 'function acquire(b, u) {', NEW_ACQUIRE);
b = b.replace('function acquire(b, u) {', GUARD_FN + 'function acquire(b, u) {');

// 命中时分摊
const hitAnchor = `  // 投手克空中
  if (u.tags.includes('lob') && e.tags.includes('flying')) dmg *= 1.8;
  damage(b, u, e, dmg);`;
if (!b.includes(hitAnchor)) throw new Error('hit anchor missing');
b = b.replace(
  hitAnchor,
  `  // 投手克空中
  if (u.tags.includes('lob') && e.tags.includes('flying')) dmg *= 1.8;
  // 肉盾分摊：队友受到的一部分伤害转移给站在前面的坦克（坦克自己的护甲再生效一次）
  const guard = guardFor(b, e, u);
  if (guard) {
    const shared = dmg * guard.guard;
    dmg -= shared;
    damage(b, u, guard, shared * (1 - effArmor(guard, atkType)));
  }
  damage(b, u, e, dmg);`,
);

// 单位字段
b = b.replace('    rage: card.rage || 0,', '    rage: card.rage || 0,\n    guard: card.guard || 0,');
fs.writeFileSync(battlePath, b);

// 给肉盾卡加 guard
let c = fs.readFileSync(cardPath, 'utf8');
const GUARD = { wallnut: 0.35, tallnut: 0.4, pumpkin: 0.3, garlic: 0.3 };
for (const [id, v] of Object.entries(GUARD)) {
  const i = c.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card ' + id);
  const end = Math.min(c.length, i + 460);
  let block = c.slice(i, end);
  if (/\bguard: [0-9.]+/.test(block)) {
    block = block.replace(/\bguard: [0-9.]+/, `guard: ${v}`);
  } else if (/\barmor: [0-9.]+,/.test(block)) {
    block = block.replace(/\barmor: [0-9.]+,/, (m) => `${m} guard: ${v},`);
  } else {
    throw new Error('no armor field to attach guard: ' + id);
  }
  c = c.slice(0, i) + block + c.slice(end);
}
fs.writeFileSync(cardPath, c);
console.log('ok: 坦克分摊 + 优先补刀 已生效');
