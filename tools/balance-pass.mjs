// 僵尸加入后的平衡标定（可重复执行，值是绝对值）
import fs from 'node:fs';

const p = new URL('../server/cards.js', import.meta.url);
let s = fs.readFileSync(p, 'utf8');

function set(id, field, value) {
  const i = s.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card ' + id);
  const end = Math.min(s.length, i + 460);
  const block = s.slice(i, end);
  const re = new RegExp(`\\b${field}: [0-9.]+`);
  if (!re.test(block)) throw new Error(`field ${field} missing in ${id}`);
  s = s.slice(0, i) + block.replace(re, `${field}: ${value}`) + s.slice(end);
}

const PATCH = {
  // 第一轮削弱后仍然偏强的
  zombie_gargantuar: { hp: 1150, atk: 180 },
  cobcannon: { atk: 700 },
  zombie_football: { hp: 820, speed: 95 },
  zombie_dancer: { hp: 560 },
  gatling: { atk: 48 },
  zombie_clown: { hp: 500 },
};

for (const [id, cfg] of Object.entries(PATCH)) {
  for (const [field, value] of Object.entries(cfg)) set(id, field, value);
}

// 舞王召唤冷却 / 上限
s = s.replace(/summon: \{ every: \d+, id: 'zombie_imp', max: \d+ \}/, "summon: { every: 12, id: 'zombie_imp', max: 2 }");
// 小丑自爆伤害
s = s.replace(/deathrattle: \{ dmg: \d+, radius: 150 \}/, 'deathrattle: { dmg: 600, radius: 150 }');
// 火炬光环
s = s.replace("aura: { kind: 'convert', value: 0.5, radius: 360,", "aura: { kind: 'convert', value: 0.55, radius: 400,");
// 双子向日葵治疗
s = s.replace('heal: { value: 14, radius: 300 }', 'heal: { value: 18, radius: 300 }');
// 磁力菇干扰范围
s = s.replace("aura: { kind: 'disable', value: 0.5, radius: 320 }", "aura: { kind: 'disable', value: 0.55, radius: 380 }");

fs.writeFileSync(p, s);
console.log('平衡补丁已应用');
