// 第四轮：
//  1) 三线射手改为"多目标齐射"（聚团后按车道打会只命中 1 个，机制失效）
//  2) 火炬树桩光环对非物理友军也给一部分加成
//  3) 数值回补/削弱
import fs from 'node:fs';

const bp = new URL('../server/battle.js', import.meta.url);
const cp = new URL('../server/cards.js', import.meta.url);

let b = fs.readFileSync(bp, 'utf8');
const oldMulti = `  } else if (u.tags.includes('multiLane')) {
    for (const dl of [-1, 0, 1]) {
      const lane = Math.round(u.y) + dl;
      if (lane < 0 || lane >= LANES) continue;
      const list = b.units.filter(
        (e) => e.alive && e.side !== u.side && e.targetable && Math.round(e.y) === lane && Math.abs(e.x - u.x) <= u.range,
      );
      if (!list.length) continue;
      const t = list.reduce((a, c) => (Math.abs(c.x - u.x) < Math.abs(a.x - u.x) ? c : a));
      b.fx.push({ k: 'proj', from: { y: fy, x: u.x }, to: { y: t.y, x: t.x }, type: atkType });
      hit(b, u, t, base * 0.8, atkType);
    }
  }`;
const newMulti = `  } else if (u.tags.includes('multiLane')) {
    // 多目标齐射：同时打射程内血量最低的 3 个单位（聚团混战里才有价值）
    const targets = b.units
      .filter((e) => e.alive && e.side !== u.side && e.targetable && dist(u, e) <= u.range)
      .sort((a, c) => a.hp - c.hp)
      .slice(0, 3);
    for (const t of targets) {
      b.fx.push({ k: 'proj', from: { y: fy, x: u.x }, to: { y: t.y, x: t.x }, type: atkType });
      hit(b, u, t, base * 0.75, atkType);
    }
  }`;
if (!b.includes(oldMulti)) throw new Error('multiLane block not found');
b = b.replace(oldMulti, newMulti);

// 火炬光环：非物理友军也吃一部分加成
const oldConv = `    } else if (a && a.kind === 'convert') {
      for (const u of near(a.radius)) {
        if (u.type === a.from) {
          u.typeNow = a.to;
          u.atkMul += a.value;
        }
      }`;
const newConv = `    } else if (a && a.kind === 'convert') {
      for (const u of near(a.radius)) {
        if (u.type === a.from) {
          u.typeNow = a.to;
          u.atkMul += a.value;
        } else {
          u.atkMul += a.value * 0.35; // 非物理友军给一部分通用增伤
        }
      }`;
if (!b.includes(oldConv)) throw new Error('convert block not found');
b = b.replace(oldConv, newConv);
fs.writeFileSync(bp, b);

// 卡牌数值
let s = fs.readFileSync(cp, 'utf8');
function set(id, field, value) {
  const i = s.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card ' + id);
  const end = Math.min(s.length, i + 460);
  const block = s.slice(i, end);
  const re = new RegExp(`\\b${field}: [0-9.]+`);
  if (!re.test(block)) throw new Error(`field ${field} missing in ${id}`);
  s = s.slice(0, i) + block.replace(re, `${field}: ${value}`) + s.slice(end);
}

set('threepeater', 'atk', 75);
set('sunflower', 'hp', 340);
set('twinsunflower', 'hp', 420);
set('spikeweed', 'atk', 40);
set('squash', 'sun', 50);
set('zombie_clown', 'hp', 560);
set('zombie_bucket', 'hp', 780);
set('gatling', 'hp', 280);
set('zombie_dancer', 'hp', 460);
set('magnet', 'sun', 75);

s = s.replace("aura: { kind: 'atk', value: 0.24, radius: 340 }", "aura: { kind: 'atk', value: 0.35, radius: 380 }");
s = s.replace('heal: { value: 24, radius: 320 }', 'heal: { value: 30, radius: 320 }');
s = s.replace(/summon: \{ every: \d+, id: 'zombie_imp', max: \d+ \}/, "summon: { every: 14, id: 'zombie_imp', max: 2 }");
s = s.replace(
  "desc: '同时覆盖 3 条车道的持续输出，总伤害极高但分散。',",
  "desc: '同时齐射 3 个目标，混战里总伤害极高。',",
);
fs.writeFileSync(cp, s);
console.log('第四轮平衡已应用');
