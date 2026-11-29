// 一次性数值标定：把移动速度按 1000px 战场重新标定
// 原值按"每秒 8~50px"设定，穿越战场要 20~120 秒，导致远程单位白嫖、对局大量超时。
// 新值目标：常规单位 10 秒左右能接敌。
import fs from 'node:fs';

const p = new URL('../server/cards.js', import.meta.url);
let s = fs.readFileSync(p, 'utf8');

const SPEED = {
  peashooter: 72,
  sunflower: 44,
  wallnut: 0,
  potatomine: 96,
  snowpea: 72,
  repeater: 72,
  chomper: 132,
  cherrybomb: 240,
  jalapeno: 240,
  squash: 260,
  threepeater: 64,
  torchwood: 0,
  tallnut: 0,
  pumpkin: 0,
  cabbagepult: 54,
  kernelpult: 54,
  magnet: 34,
  gatling: 64,
  gloom: 72,
  spikeweed: 110,
  garlic: 0,
  cobcannon: 0,
  wintermelon: 54,
  twinsunflower: 44,
};

let n = 0;
for (const [id, speed] of Object.entries(SPEED)) {
  const re = new RegExp(`(id: '${id}',[\\s\\S]*?speed: )(\\d+)`);
  if (!re.test(s)) throw new Error('missing card ' + id);
  s = s.replace(re, (_m, pre) => {
    n++;
    return pre + speed;
  });
}
fs.writeFileSync(p, s);
console.log('已标定速度的卡牌数:', n);
