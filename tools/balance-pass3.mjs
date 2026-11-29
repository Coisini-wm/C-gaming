// 第三轮：压高胜率卡、抬低胜率卡（值均为绝对值，可重复执行）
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

// —— 削弱
set('zombie_gargantuar', 'hp', 1000);
set('zombie_gargantuar', 'atk', 165);
set('zombie_dancer', 'hp', 520);
set('zombie_imp', 'hp', 170);
set('zombie_imp', 'atk', 30);
set('cobcannon', 'atk', 620);
set('zombie_football', 'hp', 760);
set('gatling', 'atk', 45);
set('zombie_bucket', 'hp', 840);
set('zombie_screen', 'hp', 770);
set('repeater', 'atk', 58);

// —— 加强
set('wintermelon', 'atk', 98);
set('wintermelon', 'interval', 2.6);
set('torchwood', 'sun', 125);
set('twinsunflower', 'hp', 380);
set('spikeweed', 'atk', 33);
set('magnet', 'sun', 75);
set('zombie_bungee', 'hp', 560);
set('zombie_bungee', 'atk', 105);
set('threepeater', 'atk', 70);

// 光环 / 治疗数值
s = s.replace("aura: { kind: 'atk', value: 0.18, radius: 300 }", "aura: { kind: 'atk', value: 0.24, radius: 340 }");
s = s.replace('heal: { value: 18, radius: 300 }', 'heal: { value: 24, radius: 320 }');

fs.writeFileSync(p, s);
console.log('第三轮平衡已应用');
