// 坦克最终数值：分摊比例 + 血量，目标是单卡胜率 45~55%、均局 45~60 秒
import fs from 'node:fs';

const p = new URL('../server/cards.js', import.meta.url);
let s = fs.readFileSync(p, 'utf8');

function setNum(id, field, value) {
  const i = s.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card ' + id);
  const end = Math.min(s.length, i + 460);
  const block = s.slice(i, end);
  const re = new RegExp(`\\b${field}: [0-9.]+`);
  if (!re.test(block)) throw new Error(`field ${field} missing in ${id}`);
  s = s.slice(0, i) + block.replace(re, `${field}: ${value}`) + s.slice(end);
}

const TUNE = {
  wallnut: { hp: 700, guard: 0.3 },
  tallnut: { hp: 1000, guard: 0.35 },
  pumpkin: { hp: 600, guard: 0.25 },
  garlic: { hp: 520, guard: 0.25 },
};

for (const [id, cfg] of Object.entries(TUNE)) {
  for (const [field, value] of Object.entries(cfg)) setNum(id, field, value);
}

fs.writeFileSync(p, s);
console.log('坦克数值已更新');
