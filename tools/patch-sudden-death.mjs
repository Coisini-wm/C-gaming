// 收尾机制：62 秒后"战场收缩"——全场持续掉真实伤害，避免两个辅助/坦克互相刮痧到 80 秒
import fs from 'node:fs';

const p = new URL('../server/battle.js', import.meta.url);
let s = fs.readFileSync(p, 'utf8');

const anchor = `  const aAlive = b.units.some((u) => u.alive && u.side === 'A');`;
if (!s.includes(anchor)) throw new Error('anchor missing');

const block = `  // 战场收缩：62 秒后全场每秒损失 2.5% 最大生命（无视护甲），保证对局收尾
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

`;
s = s.replace(anchor, block + anchor);
fs.writeFileSync(p, s);
console.log('战场收缩已加入');
