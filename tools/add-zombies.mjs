// 一次性数据改动：
//  1) 坦克类卡牌改为会推进的前排（原来 speed:0 → 永远站在出生点）
//  2) 新增 12 张僵尸卡 + 1 张隐藏的"小鬼僵尸"（舞王召唤物）
//  3) 把植物的克制提示补上对应的僵尸卡
import fs from 'node:fs';

const p = new URL('../server/cards.js', import.meta.url);
let s = fs.readFileSync(p, 'utf8');

function setCardField(src, id, field, value) {
  const i = src.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card not found: ' + id);
  const end = Math.min(src.length, i + 460);
  const block = src.slice(i, end);
  const re = new RegExp(`\\b${field}: [0-9.]+`);
  if (!re.test(block)) throw new Error(`field ${field} missing in ${id}`);
  return src.slice(0, i) + block.replace(re, `${field}: ${value}`) + src.slice(end);
}

function setCardList(src, id, field, ids) {
  const i = src.indexOf(`id: '${id}'`);
  if (i < 0) throw new Error('card not found: ' + id);
  const end = Math.min(src.length, i + 460);
  const block = src.slice(i, end);
  const re = new RegExp(`\\b${field}: \\[[^\\]]*\\]`);
  if (!re.test(block)) throw new Error(`list ${field} missing in ${id}`);
  const list = ids.map((x) => `'${x}'`).join(', ');
  return src.slice(0, i) + block.replace(re, `${field}: [${list}]`) + src.slice(end);
}

// ---- 1. 坦克改为推进型前排 ----
const TANK_SPEED = { wallnut: 58, tallnut: 52, pumpkin: 56, garlic: 60 };
for (const [id, v] of Object.entries(TANK_SPEED)) s = setCardField(s, id, 'speed', v);

// ---- 2. 僵尸卡 ----
const ZOMBIES = `
  // ======================= 僵尸阵营 =======================
  // 原版僵尸没有阳光消耗，这里按"等价战力"折算成选卡预算成本。
  // 僵尸全是近战（必须贴脸才出伤害），所以同价位的身板普遍比植物厚。
  {
    id: 'zombie_basic', name: '普通僵尸', emoji: '🧟', color: '#7f9e6a', race: 'zombie',
    sun: 50, cd: 7.5, role: '输出', type: 'physical',
    hp: 430, atk: 58, interval: 1.4, range: 45, speed: 62,
    tags: [],
    desc: '最便宜的近战，贴脸后一直啃，被护甲和地刺克制。',
    counters: ['sunflower', 'cabbagepult'], counteredBy: ['wallnut', 'spikeweed'],
  },
  {
    id: 'zombie_cone', name: '路障僵尸', emoji: '🚧', color: '#c08a4a', race: 'zombie',
    sun: 75, cd: 10, role: '坦克', type: 'physical',
    hp: 700, atk: 58, interval: 1.4, range: 45, speed: 60,
    tags: ['armor'], armor: 0.12,
    desc: '廉价的前排，比普通僵尸多扛一半伤害。',
    counters: ['peashooter', 'sunflower'], counteredBy: ['gatling', 'cabbagepult'],
  },
  {
    id: 'zombie_bucket', name: '铁桶僵尸', emoji: '🪣', color: '#9aa7b4', race: 'zombie',
    sun: 125, cd: 20, role: '坦克', type: 'physical',
    hp: 900, atk: 64, interval: 1.5, range: 45, speed: 55,
    tags: ['armor', 'metal'], armor: 0.35,
    desc: '铁桶挡物理，纯物理阵容很难啃；被磁力菇和爆炸克制。',
    counters: ['gatling', 'peashooter'], counteredBy: ['magnet', 'cherrybomb'],
  },
  {
    id: 'zombie_screen', name: '铁门僵尸', emoji: '🚪', color: '#8f9aa6', race: 'zombie',
    sun: 150, cd: 20, role: '坦克', type: 'physical',
    hp: 820, atk: 58, interval: 1.5, range: 50, speed: 52,
    tags: ['armor', 'metal', 'shieldRanged'], armor: 0.15, shieldRanged: 0.55,
    desc: '铁门挡子弹：对远程伤害额外减伤 55%，但投掷和近战照打。',
    counters: ['peashooter', 'repeater'], counteredBy: ['cabbagepult', 'chomper'],
  },
  {
    id: 'zombie_pole', name: '撑杆僵尸', emoji: '🏃', color: '#b8653a', race: 'zombie',
    sun: 100, cd: 15, role: '爆发', type: 'physical',
    hp: 520, atk: 78, interval: 1.3, range: 45, speed: 165,
    tags: ['jump', 'fast'],
    desc: '无视嘲讽，跑得比谁都快，专跳过高坚果去切后排。',
    counters: ['sunflower', 'cobcannon'], counteredBy: ['snowpea', 'spikeweed'],
  },
  {
    id: 'zombie_news', name: '报纸僵尸', emoji: '📰', color: '#a8a08a', race: 'zombie',
    sun: 100, cd: 15, role: '输出', type: 'physical',
    hp: 560, atk: 58, interval: 1.3, range: 45, speed: 62,
    tags: ['rage'], rage: 1.7,
    desc: '血量掉到一半后暴怒：攻击力 ×1.7、攻速 +25%。',
    counters: ['wallnut', 'sunflower'], counteredBy: ['squash', 'chomper'],
  },
  {
    id: 'zombie_football', name: '橄榄球僵尸', emoji: '🏈', color: '#c0553a', race: 'zombie',
    sun: 250, cd: 30, role: '坦克', type: 'physical',
    hp: 1250, atk: 95, interval: 1.5, range: 50, speed: 105,
    tags: ['armor', 'metal', 'fast'], armor: 0.3,
    desc: '又肉又快，能自己冲穿防线，被减速和磁力菇按住。',
    counters: ['sunflower', 'pumpkin'], counteredBy: ['snowpea', 'magnet'],
  },
  {
    id: 'zombie_balloon', name: '气球僵尸', emoji: '🎈', color: '#6fb7d8', race: 'zombie',
    sun: 175, cd: 20, role: '输出', type: 'physical',
    hp: 460, atk: 72, interval: 1.6, range: 55, speed: 95,
    tags: ['flying'],
    desc: '飘在空中：射程 ≤150 的单位打不到它，也不吃嘲讽；被投手血克。',
    counters: ['wallnut', 'cobcannon'], counteredBy: ['cabbagepult', 'kernelpult'],
  },
  {
    id: 'zombie_dancer', name: '舞王僵尸', emoji: '🕺', color: '#c96bd6', race: 'zombie',
    sun: 200, cd: 30, role: '输出', type: 'physical',
    hp: 700, atk: 66, interval: 1.5, range: 55, speed: 62,
    tags: ['summon'], summon: { every: 6, id: 'zombie_imp', max: 3 },
    desc: '每 6 秒召唤一个小鬼，最多同时 3 只；被范围伤害成片清掉。',
    counters: ['sunflower', 'wallnut'], counteredBy: ['cherrybomb', 'jalapeno'],
  },
  {
    id: 'zombie_clown', name: '小丑僵尸', emoji: '🎁', color: '#e0563f', race: 'zombie',
    sun: 150, cd: 25, role: '爆发', type: 'explosive',
    hp: 520, atk: 60, interval: 1.5, range: 45, speed: 78,
    tags: ['deathrattle'], deathrattle: { dmg: 900, radius: 150 },
    desc: '死亡时原地爆炸 900 点范围伤害，专门换掉聚堆的脆皮。',
    counters: ['sunflower', 'threepeater'], counteredBy: ['spikeweed', 'garlic'],
  },
  {
    id: 'zombie_gargantuar', name: '巨人僵尸', emoji: '🦍', color: '#6a7f5a', race: 'zombie',
    sun: 500, cd: 50, role: '坦克', type: 'physical',
    hp: 2400, atk: 300, interval: 2.8, range: 80, speed: 42,
    tags: ['armor', 'smash'], armor: 0.2, splash: 70,
    desc: '一锤子连人带墙一起砸，范围溅射；慢，但正面几乎无解。',
    counters: ['wallnut', 'tallnut'], counteredBy: ['chomper', 'cobcannon'],
  },
  {
    id: 'zombie_bungee', name: '蹦极僵尸', emoji: '🪂', color: '#b07a5a', race: 'zombie',
    sun: 175, cd: 30, role: '爆发', type: 'physical',
    hp: 400, atk: 95, interval: 1.6, range: 55, speed: 85,
    drop: true,
    desc: '空降到对面后排，直接拆掉向日葵、加农炮这类脆皮核心。',
    counters: ['sunflower', 'twinsunflower'], counteredBy: ['spikeweed', 'kernelpult'],
  },

  // 召唤物（不进卡池）
  {
    id: 'zombie_imp', name: '小鬼僵尸', emoji: '👺', color: '#8a9e72', race: 'zombie', hidden: true,
    sun: 0, cd: 0, role: '召唤物', type: 'physical',
    hp: 220, atk: 36, interval: 1.2, range: 40, speed: 110,
    tags: [],
    desc: '舞王僵尸召唤出来的小鬼，脆但很快。',
    counters: [], counteredBy: [],
  },
`;

const anchor = '\n];\n\nexport const CARD_MAP';
if (!s.includes(anchor)) throw new Error('anchor not found');
s = s.replace(anchor, `\n${ZOMBIES}];\n\nexport const CARD_MAP`);

// ---- 3. 植物克制提示补充僵尸 ----
s = setCardList(s, 'wallnut', 'counteredBy', ['cherrybomb', 'cobcannon', 'zombie_pole', 'zombie_balloon']);
s = setCardList(s, 'tallnut', 'counteredBy', ['cherrybomb', 'jalapeno', 'zombie_gargantuar']);
s = setCardList(s, 'pumpkin', 'counteredBy', ['magnet', 'cobcannon', 'zombie_football']);
s = setCardList(s, 'spikeweed', 'counters', ['wallnut', 'garlic', 'zombie_basic', 'zombie_pole', 'zombie_clown']);
s = setCardList(s, 'magnet', 'counters', ['gatling', 'cobcannon', 'zombie_bucket', 'zombie_football']);
s = setCardList(s, 'cabbagepult', 'counters', ['sunflower', 'wintermelon', 'zombie_balloon', 'zombie_screen']);
s = setCardList(s, 'gloom', 'counters', ['wallnut', 'tallnut', 'zombie_dancer']);
s = setCardList(s, 'cherrybomb', 'counters', ['wallnut', 'sunflower', 'zombie_dancer', 'zombie_bucket']);
s = setCardList(s, 'jalapeno', 'counters', ['sunflower', 'spikeweed', 'zombie_dancer', 'zombie_imp']);
s = setCardList(s, 'chomper', 'counters', ['sunflower', 'wintermelon', 'zombie_gargantuar', 'zombie_news']);

// 文件头注释更新
s = s.replace(
  '// 卡池数据：24 张植物，数值参考《植物大战僵尸》原版的阳光消耗与冷却，',
  '// 卡池数据：24 张植物 + 12 张僵尸，数值参考《植物大战僵尸》原版的阳光消耗与冷却，',
);

fs.writeFileSync(p, s);
console.log('cards.js 更新完成');
