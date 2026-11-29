// 战斗机制改动：
//  1) 嘲讽不再依赖攻击者射程（原来 range+110，坦克射程 0 → 嘲讽范围仅 110px）
//  2) 气球僵尸：飞行单位只能被射程 >150 / 投手 / 魔法 / 爆炸打到
//  3) 铁门僵尸：对远程伤害额外减伤（投手与近战不受影响）
//  4) 报纸僵尸：半血暴怒
//  5) 小丑僵尸：死亡爆炸
//  6) 舞王僵尸：定期召唤小鬼
//  7) 蹦极僵尸：空降到对面后排
//  8) 记录每个单位的承伤，结算页可见
import fs from 'node:fs';

const p = new URL('../server/battle.js', import.meta.url);
let s = fs.readFileSync(p, 'utf8');
const rep = (a, b) => {
  if (!s.includes(a)) throw new Error('miss: ' + a.slice(0, 60));
  s = s.replace(a, b);
};

// 常量
rep('export const BATTLE_MAX_T = 80;', `export const BATTLE_MAX_T = 80;
// 嘲讽作用半径：与坦克自身射程无关，否则近战坦克的嘲讽范围会退化成 0
const TAUNT_RADIUS = 300;`);

// 单位字段
rep(`    armTime: card.armTime || 0,`, `    armTime: card.armTime || 0,
    shieldRanged: card.shieldRanged || 0,
    rage: card.rage || 0,
    deathrattle: card.deathrattle || null,
    summon: card.summon || null,
    summonAt: card.summon ? card.summon.every : 0,
    taken: 0,`);

// 空降出生点
rep(`    x: side === 'A' ? 70 + lane * 24 : 930 - lane * 24,`,
  `    x: card.drop
      ? side === 'A'
        ? 830 + lane * 8
        : 170 - lane * 8
      : side === 'A'
        ? 70 + lane * 24
        : 930 - lane * 24,`);

// 战斗对象加召唤计数
rep(`  return { t: 0, units, fx: [], kills: [], over: false, winner: null, rand: rngFrom(seed), seed };`,
  `  return { t: 0, units, fx: [], kills: [], over: false, winner: null, rand: rngFrom(seed), seed, spawnCount: 0 };`);

// 伤害：记录承伤 + 死亡结算（自爆）
rep(`function damage(b, atk, def, amount) {
  if (!def.alive || amount <= 0) return 0;
  const dealt = Math.min(def.hp, amount);
  def.hp -= amount;
  atk.dmg += dealt;
  if (def.hp <= 0) {
    def.hp = 0;
    def.alive = false;
    atk.kills += 1;
    b.kills.push({ by: atk.uid, side: def.side, cardId: def.cardId, name: def.name, lane: Math.round(def.y) });
  }
  return dealt;
}`,
  `function damage(b, atk, def, amount) {
  if (!def.alive || amount <= 0) return 0;
  const dealt = Math.min(def.hp, amount);
  def.hp -= amount;
  def.taken += dealt;
  atk.dmg += dealt;
  if (def.hp <= 0) {
    def.hp = 0;
    def.alive = false;
    atk.kills += 1;
    b.kills.push({ by: atk.uid, side: def.side, cardId: def.cardId, name: def.name, lane: Math.round(def.y) });
    if (def.deathrattle) {
      const { dmg: boomDmg, radius } = def.deathrattle;
      b.fx.push({ k: 'boom', y: def.y, x: def.x, r: radius, type: 'explosive', big: true });
      for (const e of b.units) {
        if (!e.alive || e.side === def.side) continue;
        if (dist(def, e) > radius) continue;
        damage(b, def, e, boomDmg);
      }
    }
  }
  return dealt;
}`);

// 索敌：嘲讽半径固定 + 空中单位过滤
rep(`  const pickable = es.filter((e) => e.targetable);
  const pool = pickable.length ? pickable : es;

  let taunter = null;
  let tauntD = Infinity;
  let best = pool[0];
  let bestD = dist(u, best);
  for (const e of pool) {
    const d = dist(u, e);
    if (e.tags.includes('taunt') && d <= u.range + 110 && d < tauntD) {
      taunter = e;
      tauntD = d;
    }
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }`,
  `  // 空中单位：射程 <=150 的地面单位打不到，只有投手 / 魔法 / 爆炸能威胁
  const canHitAir =
    u.range > 150 || u.tags.includes('lob') || u.typeNow === 'magic' || u.typeNow === 'explosive';
  const reachable = es.filter((e) => !e.tags.includes('flying') || canHitAir);
  const pickable = reachable.filter((e) => e.targetable);
  const pool = pickable.length ? pickable : reachable;
  if (!pool.length) return { target: null };

  // 撑杆 / 飞行单位无视嘲讽
  const obeysTaunt = !u.tags.includes('jump') && !u.tags.includes('flying');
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
  }`);

// 命中：铁门减伤 + 投手克空中
rep(`function hit(b, u, e, raw, atkType) {
  const dmg = raw * escalation(b.t) * typeMul(atkType, e) * (1 - effArmor(e, atkType)) * (e.takeMul || 1);
  damage(b, u, e, dmg);`,
  `function hit(b, u, e, raw, atkType) {
  let dmg = raw * escalation(b.t) * typeMul(atkType, e) * (1 - effArmor(e, atkType)) * (e.takeMul || 1);
  // 铁门：挡远程子弹，但挡不住抛物线（投掷从头顶过去）和近战
  if (e.shieldRanged > 0 && u.range > 150 && !u.tags.includes('lob')) dmg *= 1 - e.shieldRanged;
  // 投手克空中
  if (u.tags.includes('lob') && e.tags.includes('flying')) dmg *= 1.8;
  damage(b, u, e, dmg);`);

// 状态重置时加暴怒
rep(`    u.atkMul = 1;
    u.typeNow = u.type;
    u.takeMul = 1;
    u.intMul = 1;
  }`,
  `    u.atkMul = 1;
    u.typeNow = u.type;
    u.takeMul = 1;
    u.intMul = 1;
    if (u.rage > 0 && u.hp / u.maxHp < 0.5) {
      u.atkMul *= u.rage;
      u.intMul *= 0.8;
    }
  }`);

// 召唤 + 护盾半径
rep(`    if (s.tags.includes('shield')) {
      for (const u of b.units) {
        if (!u.alive || u === s || u.side !== s.side) continue;
        if (dist(u, s) > 260) continue;
        u.takeMul *= 0.8;
      }
    }`,
  `    if (s.tags.includes('shield')) {
      for (const u of b.units) {
        if (!u.alive || u === s || u.side !== s.side) continue;
        if (dist(u, s) > 340) continue;
        u.takeMul *= 0.8;
      }
    }
    if (s.summon && t >= s.summonAt) {
      const alive = b.units.filter(
        (x) => x.alive && x.side === s.side && x.cardId === s.summon.id,
      ).length;
      if (alive < s.summon.max) {
        spawnUnit(b, s.side, s.summon.id, s.x + (s.side === 'A' ? -28 : 28), s.y);
        b.fx.push({ k: 'ring', y: s.y, x: s.x, r: 90, type: 'magic' });
        s.summonAt = t + s.summon.every;
      } else {
        s.summonAt = t + 1;
      }
    }`);

// 目标为空时不要移动（原来会解引用 null）
rep(`    const res = acquire(b, u);
    if (!res) continue;`, `    const res = acquire(b, u);
    if (!res || !res.target) continue;`);

// 召唤函数
rep(`export function stepBattle(b, dt) {`,
  `function spawnUnit(b, side, cardId, x, y) {
  const u = makeUnit(side, cardId, Math.round(y));
  u.uid = \`\${side}s\${b.spawnCount++}\`;
  u.x = clamp(x, 40, 960);
  u.y = clamp(y, 0, LANES - 1);
  b.units.push(u);
  return u;
}

export function stepBattle(b, dt) {`);

// 快照带上承伤
rep(`      dmg: Math.round(u.dmg),
      kills: u.kills,
    })),`, `      dmg: Math.round(u.dmg),
      kills: u.kills,
      taken: Math.round(u.taken),
    })),`);

fs.writeFileSync(p, s);
console.log('battle.js 更新完成');
