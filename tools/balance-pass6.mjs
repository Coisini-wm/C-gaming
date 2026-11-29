// 第六轮（最后一轮数值）：把四个纯辅助和几个 43% 的卡托到 45% 以上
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

set('squash', 'atk', 1100);
set('zombie_basic', 'hp', 470);
set('zombie_balloon', 'hp', 500);
set('zombie_bungee', 'hp', 680);
set('garlic', 'guard', 0.3);

s = s.replace("aura: { kind: 'atk', value: 0.35, radius: 380 }", "aura: { kind: 'atk', value: 0.45, radius: 380 }");
s = s.replace('heal: { value: 30, radius: 320 }', 'heal: { value: 38, radius: 320 }');
s = s.replace("aura: { kind: 'convert', value: 0.55, radius: 400,", "aura: { kind: 'convert', value: 0.7, radius: 400,");
s = s.replace("aura: { kind: 'disable', value: 0.55, radius: 380 }", "aura: { kind: 'disable', value: 0.68, radius: 380 }");

fs.writeFileSync(p, s);
console.log('第六轮平衡已应用');
