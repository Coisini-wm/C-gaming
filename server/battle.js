// 5v5 沙盒队战模拟：服务端权威、确定性（同一 seed 结果一致）
//
// 战场模型：1000×5 的沙盒。A 方从左侧入场，B 方从右侧入场。
// 单位按"加权距离"(横向距离 + 车道差×90) 索敌，向目标同时做横向推进与车道漂移，
// 进入射程后开火 —— 因此阵型会自然聚拢成一团混战，不会出现"各车道互不相遇"的死局。
// 车道编号用浮点 y（0~4），渲染时即为其纵坐标。

import { LANES, cardById } from './cards.js';

export const FIELD_W = 1000;
export const BATTLE_MAX_T = 80;
// 嘲讽作用半径：与坦克自身射程无关，否则近战坦克的嘲讽范围会退化成 0
const TAUNT_RADIUS = 220;
// 血量整体放大：单场战斗落在 40~60 秒，而不是几秒互秒
export const HP_SCALE = 3;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeUnit(side, cardId, lane) {
  const card = cardById(cardId);
  if (!card) throw new Error(`unknown card: ${cardId}`);
  const oneShot = (card.tags || []).includes('oneShot');
  const warmup = oneShot ? 0.9 : 1.2 + card.cd * 0.07;
  return {
    uid: `${side}${lane}`,
    side,
    cardId,
    name: card.name,
    emoji: card.emoji,
    lane,
    y: lane,
    x: card.drop
      ? side === 'A'
        ? 830 + lane * 8
        : 170 - lane * 8
      : side === 'A'
        ? 70 + lane * 24
        : 930 - lane * 24,
    hp: card.hp * HP_SCALE,
    maxHp: card.hp * HP_SCALE,
    atk: card.atk,
    interval: card.interval,
    range: card.range,
    speed: card.speed,
    type: card.type,
    baseType: card.type,
    tags: card.tags || [],
    armor: card.armor || 0,
    splash: card.splash || 0,
    stun: card.stun || 0,
    aura: card.aura || null,
    heal: card.heal || null,
    armTime: card.armTime || 0,
    shieldRanged: card.shieldRanged || 0,
    rage: card.rage || 0,
    guard: card.guard || 0,
    deathrattle: card.deathrattle || null,
    summon: card.summon || null,
    summonAt: card.summon ? card.summon.every : 0,
    taken: 0,
    alive: true,
    nextAt: warmup,
    slowUntil: 0,
    stunUntil: 0,
    fired: false,
    repelled: false,
    targetable: !(card.tags || []).includes('untargetable'),
    dmg: 0,
    kills: 0,
    atkMul: 1,
    typeNow: card.type,
    takeMul: 1,
    intMul: 1,
  };
}

export function createBattle(teamA, teamB, seed = 1) {
  const units = [];
  for (let i = 0; i < LANES; i++) if (teamA[i]) units.push(makeUnit('A', teamA[i], i));
  for (let i = 0; i < LANES; i++) if (teamB[i]) units.push(makeUnit('B', teamB[i], i));
  return { t: 0, units, fx: [], kills: [], over: false, winner: null, rand: rngFrom(seed), seed, spawnCount: 0 };
}

function effArmor(def, atkType) {
  let ar = def.armor || 0;
  if (atkType === 'magic') ar *= 0.25;
  else if (atkType === 'explosive') ar *= 0.5;
  else if (atkType === 'fire') ar *= 0.85;
  return clamp(ar, 0, 0.95);
}

function typeMul(atkType, def) {
  let m = 1;
  if (atkType === 'fire' && def.baseType === 'ice') m *= 1.6;
  if (atkType === 'ice' && def.baseType === 'fire') m *= 0.8;
  if (atkType === 'fire' && (def.armor || 0) > 0) m *= 1.25;
  if (atkType === 'explosive' && (def.armor || 0) > 0) m *= 1.5;
  if (atkType === 'ice' && def.tags.includes('fast')) m *= 1.2;
  if (atkType === 'magic' && def.tags.includes('metal')) m *= 1.3;
  if (atkType === 'physical' && def.tags.includes('metal')) m *= 0.9;
  if (!def.targetable && (atkType === 'fire' || atkType === 'explosive')) m *= 1.5;
  return m;
}

function damage(b, atk, def, amount) {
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
}

// escalation: 45 秒后全场伤害递增，保证对局必然收尾
function escalation(t) {
  return 1 + Math.max(0, t - 45) * 0.035;
}

function hit(b, u, e, raw, atkType) {
  let dmg = raw * escalation(b.t) * typeMul(atkType, e) * (1 - effArmor(e, atkType)) * (e.takeMul || 1);
  // 铁门：挡远程子弹，但挡不住抛物线（投掷从头顶过去）和近战
  if (e.shieldRanged > 0 && u.range > 150 && !u.tags.includes('lob')) dmg *= 1 - e.shieldRanged;
  // 投手克空中
  if (u.tags.includes('lob') && e.tags.includes('flying')) dmg *= 1.8;
  // 肉盾分摊：队友受到的一部分伤害转移给站在前面的坦克（坦克自己的护甲再生效一次）
  const guard = guardFor(b, e, u);
  if (guard) {
    const shared = dmg * guard.guard;
    dmg -= shared;
    damage(b, u, guard, shared * (1 - effArmor(guard, atkType)));
  }
  damage(b, u, e, dmg);
  if (!e.alive) return dmg;
  if (u.tags.includes('slow')) e.slowUntil = b.t + 2.5;
  if (u.stun > 0 && b.rand() < u.stun) e.stunUntil = b.t + 1.2;
  if (u.tags.includes('execute') && e.hp / e.maxHp < 0.35) damage(b, u, e, e.hp + 1);
  if (e.tags.includes('repel') && !e.repelled) {
    e.repelled = true;
    u.stunUntil = b.t + 0.7;
  }
  return dmg;
}

const dist = (u, e) => Math.abs(e.x - u.x) + Math.abs(e.y - u.y) * 90;

/** 站在队友身前的肉盾：替队友吃下 guard 比例的伤害（"分摊"而不是"全吸"） */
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

function acquire(b, u) {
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

function doAttack(b, u, tg) {
  const wasSlowed = u.slowUntil > b.t;
  u.nextAt = b.t + u.interval * u.intMul * (wasSlowed ? 1.45 : 1);
  const atkType = u.typeNow;
  const base = u.atk * u.atkMul;
  const fy = Number(u.y.toFixed(2));

  if (u.tags.includes('laneClear')) {
    b.fx.push({ k: 'boom', y: fy, x: u.x, r: 999, type: atkType, big: true });
    for (const e of b.units) {
      if (!e.alive || e.side === u.side) continue;
      if (Math.abs(e.y - u.y) > 1.05) continue;
      hit(b, u, e, base, atkType);
    }
  } else if (u.tags.includes('multiLane')) {
    // 多目标齐射：同时打射程内血量最低的 3 个单位（聚团混战里才有价值）
    const targets = b.units
      .filter((e) => e.alive && e.side !== u.side && e.targetable && dist(u, e) <= u.range)
      .sort((a, c) => a.hp - c.hp)
      .slice(0, 3);
    for (const t of targets) {
      b.fx.push({ k: 'proj', from: { y: fy, x: u.x }, to: { y: t.y, x: t.x }, type: atkType });
      hit(b, u, t, base * 0.75, atkType);
    }
  } else if (u.tags.includes('aoe')) {
    b.fx.push({ k: 'ring', y: fy, x: u.x, r: 210, type: atkType });
    for (const e of b.units) {
      if (!e.alive || e.side === u.side) continue;
      if (dist(u, e) > 200) continue;
      hit(b, u, e, base, atkType);
    }
  } else {
    b.fx.push({
      k: u.range > 120 ? 'proj' : 'melee',
      from: { y: fy, x: u.x },
      to: { y: tg.y, x: tg.x },
      type: atkType,
      big: u.tags.includes('global'),
    });
    hit(b, u, tg, base, atkType);
  }

  if (u.splash > 0 && tg) {
    b.fx.push({ k: 'ring', y: tg.y, x: tg.x, r: u.splash, type: atkType });
    for (const e of b.units) {
      if (!e.alive || e.side === u.side || e === tg) continue;
      if (Math.abs(e.y - tg.y) > 1.5) continue;
      if (Math.abs(e.x - tg.x) > u.splash) continue;
      hit(b, u, e, base * 0.4, atkType);
    }
  }

  if (u.tags.includes('oneShot')) {
    u.alive = false;
    u.hp = 0;
    u.fired = true;
    b.kills.push({
      by: u.uid,
      side: u.side,
      cardId: u.cardId,
      name: u.name,
      lane: Math.round(u.y),
      self: true,
    });
  }
}

function spawnUnit(b, side, cardId, x, y) {
  const u = makeUnit(side, cardId, Math.round(y));
  u.uid = `${side}s${b.spawnCount++}`;
  u.x = clamp(x, 40, 960);
  u.y = clamp(y, 0, LANES - 1);
  b.units.push(u);
  return u;
}

export function stepBattle(b, dt) {
  if (b.over) return;
  b.t += dt;
  const t = b.t;

  for (const u of b.units) {
    if (!u.alive) continue;
    u.atkMul = 1;
    u.typeNow = u.type;
    u.takeMul = 1;
    u.intMul = 1;
    if (u.rage > 0 && u.hp / u.maxHp < 0.5) {
      u.atkMul *= u.rage;
      u.intMul *= 0.8;
    }
  }

  // 光环 / 治疗 / 护盾
  for (const s of b.units) {
    if (!s.alive) continue;
    const a = s.aura;
    const near = (radius) =>
      b.units.filter(
        (u) =>
          u.alive &&
          u !== s &&
          u.side === s.side &&
          dist(u, s) <= radius,
      );

    if (a && a.kind === 'atk') {
      for (const u of near(a.radius)) u.atkMul += a.value;
    } else if (a && a.kind === 'convert') {
      for (const u of near(a.radius)) {
        if (u.type === a.from) {
          u.typeNow = a.to;
          u.atkMul += a.value;
        } else {
          u.atkMul += a.value * 0.35; // 非物理友军给一部分通用增伤
        }
      }
    } else if (a && a.kind === 'disable') {
      for (const u of b.units) {
        if (!u.alive || u.side === s.side) continue;
        if (!u.tags.includes('metal')) continue;
        if (dist(u, s) > a.radius) continue;
        u.atkMul *= 1 - a.value;
        u.intMul *= 1.6;
      }
    }
    if (s.heal) {
      for (const u of near(s.heal.radius)) u.hp = Math.min(u.maxHp, u.hp + s.heal.value * dt);
    }
    if (s.tags.includes('shield')) {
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
    }
  }

  // 行动（按 tick 奇偶交替顺序，避免固定先手优势）
  const ticking = Math.floor(b.t / dt) % 2 === 0;
  const order = ticking ? b.units : [...b.units].reverse();
  for (const u of order) {
    if (!u.alive) continue;
    if (u.armTime > 0 && t < u.armTime) continue;
    if (t < u.stunUntil) continue;

    const res = acquire(b, u);
    if (!res || !res.target) continue;

    if (res.inRange) {
      if (t >= u.nextAt && u.atk > 0) doAttack(b, u, res.target);
      continue;
    }

    if (u.speed > 0) {
      const slowFactor = u.slowUntil > t ? 0.55 : 1;
      const step = u.speed * dt * slowFactor;
      const dx = res.target.x - u.x;
      const dy = res.target.y - u.y;
      if (Math.abs(dx) > 1) u.x = clamp(u.x + Math.sign(dx) * step, 40, 960);
      if (Math.abs(dy) > 0.15) u.y = clamp(u.y + Math.sign(dy) * step * 0.55, 0, LANES - 1);
    }
  }

  // 战场收缩：62 秒后全场每秒损失 2.5% 最大生命（无视护甲），保证对局收尾
  if (t > 62) {
    for (const u of b.units) {
      if (!u.alive) continue;
      const dot = u.maxHp * 0.025 * dt;
      u.hp -= dot;
      u.taken += dot;
      if (u.hp <= 0) {
        u.hp = 0;
        u.alive = false;
        b.kills.push({ by: 'field', side: u.side, cardId: u.cardId, name: u.name, lane: Math.round(u.y) });
      }
    }
  }

  const aAlive = b.units.some((u) => u.alive && u.side === 'A');
  const bAlive = b.units.some((u) => u.alive && u.side === 'B');
  if (!aAlive || !bAlive) {
    b.over = true;
    b.winner = aAlive ? 'A' : bAlive ? 'B' : 'draw';
  } else if (t >= BATTLE_MAX_T) {
    b.over = true;
    const score = (side) =>
      b.units.filter((u) => u.side === side).reduce((s, u) => s + Math.max(0, u.hp) / u.maxHp, 0);
    const sa = score('A');
    const sb = score('B');
    b.winner = Math.abs(sa - sb) < 0.05 ? 'draw' : sa > sb ? 'A' : 'B';
  }
}

export function snapshot(b) {
  return {
    t: Number(b.t.toFixed(2)),
    over: b.over,
    winner: b.winner,
    units: b.units.map((u) => ({
      uid: u.uid,
      side: u.side,
      lane: Math.round(u.y),
      y: Number(u.y.toFixed(2)),
      x: Number(u.x.toFixed(1)),
      hp: Math.round(u.hp),
      maxHp: u.maxHp,
      cardId: u.cardId,
      alive: u.alive,
      dmg: Math.round(u.dmg),
      kills: u.kills,
      taken: Math.round(u.taken),
    })),
    fx: b.fx.splice(0, 80),
    kills: b.kills.splice(0, 12),
  };
}

export function runBattle(teamA, teamB, seed = 1, dt = 1 / 30) {
  const b = createBattle(teamA, teamB, seed);
  let guard = 0;
  while (!b.over && guard++ < 20000) stepBattle(b, dt);
  return {
    winner: b.winner,
    t: Number(b.t.toFixed(1)),
    units: b.units.map((u) => ({
      side: u.side,
      name: u.name,
      hp: Math.round(u.hp),
      dmg: Math.round(u.dmg),
      kills: u.kills,
    })),
  };
}
