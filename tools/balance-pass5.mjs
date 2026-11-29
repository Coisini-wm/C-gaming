// 第五轮（收尾）：压掉 66%/62% 两个高点，托起 38~42% 的低点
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

// 削弱
set('zombie_gargantuar', 'hp', 950);
set('zombie_gargantuar', 'atk', 150);
set('zombie_bucket', 'hp', 730);

// 加强
set('torchwood', 'sun', 100);
set('magnet', 'sun', 60);
set('garlic', 'hp', 620);
set('spikeweed', 'atk', 46);
set('squash', 'hp', 400);
set('potatomine', 'hp', 320);
set('zombie_bungee', 'hp', 620);

fs.writeFileSync(p, s);
console.log('第五轮平衡已应用');
