// 卡池数据：24 张植物 + 12 张僵尸，数值参考《植物大战僵尸》原版的阳光消耗与冷却，
// 并折算成"秒伤/有效血量"用于 5v5 沙盒队战。
//
// 平衡口径（v1）：
//   输出位 DPS ≈ 50~95，身板 300~340 HP
//   坦克位 有效血肉 ≈ 1500~2600（护甲会抵消物理伤害）
//   爆发位 单发 1000+，但每场只放一次（oneShot）或长冷却
//   辅助位 无伤害，提供光环 / 治疗 / 干扰

export const LANES = 5;
export const SUN_BUDGET = 900; // 选满 5 张卡的总阳光上限
export const BAN_COUNT = 5;
export const PICK_COUNT = 5;

export const CARDS = [
  {
    id: 'peashooter', name: '豌豆射手', emoji: '🌱', color: '#5fd35f',
    sun: 100, cd: 7.5, role: '输出', type: 'physical',
    hp: 320, atk: 70, interval: 1.3, range: 280, speed: 72,
    tags: ['fast'],
    desc: '基础远程单位，性价比最高的稳定输出，怕减速和护甲。',
    counters: ['chomper', 'potatomine'], counteredBy: ['snowpea', 'wallnut'],
  },
  {
    id: 'sunflower', name: '向日葵', emoji: '🌻', color: '#ffd633',
    sun: 50, cd: 7.5, role: '辅助', type: 'support',
    hp: 340, atk: 8, interval: 2, range: 0, speed: 44,
    tags: ['aura'],
    aura: { kind: 'atk', value: 0.45, radius: 380 },
    desc: '给同车道友军 +18% 攻击力，越早站住越强。',
    counters: ['wallnut', 'tallnut'], counteredBy: ['spikeweed', 'jalapeno'],
  },
  {
    id: 'wallnut', name: '坚果墙', emoji: '🥜', color: '#c48a4a',
    sun: 50, cd: 30, role: '坦克', type: 'physical',
    hp: 700, atk: 12, interval: 2, range: 0, speed: 58,
    tags: ['armor', 'taunt'], armor: 0.3, guard: 0.3,
    desc: '廉价肉盾，嘲讽附近敌人，替队友吃掉第一波爆发。',
    counters: ['gatling', 'peashooter'], counteredBy: ['cherrybomb', 'cobcannon', 'zombie_pole', 'zombie_balloon'],
  },
  {
    id: 'potatomine', name: '土豆雷', emoji: '🥔', color: '#d8a05a',
    sun: 25, cd: 30, role: '爆发', type: 'explosive',
    hp: 320, atk: 1600, interval: 1, range: 0, speed: 96,
    tags: ['oneShot', 'armTime'], armTime: 6,
    desc: '全场最便宜，埋好 6 秒后秒杀一个不设防的单位。',
    counters: ['gatling', 'tallnut'], counteredBy: ['gloom', 'spikeweed'],
  },
  {
    id: 'snowpea', name: '寒冰射手', emoji: '❄️', color: '#59c8ff',
    sun: 175, cd: 7.5, role: '控制', type: 'ice',
    hp: 320, atk: 62, interval: 1.3, range: 280, speed: 72,
    tags: ['slow'],
    desc: '命中减速 45% 持续 2.5 秒，专治高攻速输出。',
    counters: ['gatling', 'peashooter'], counteredBy: ['torchwood', 'cobcannon'],
  },
  {
    id: 'repeater', name: '双发射手', emoji: '🌿', color: '#3fbf4f',
    sun: 200, cd: 7.5, role: '输出', type: 'physical',
    hp: 320, atk: 58, interval: 0.85, range: 280, speed: 72,
    tags: ['fast'],
    desc: '豌豆射手的加压版，纯物理高秒伤，怕护甲。',
    counters: ['chomper', 'wallnut'], counteredBy: ['tallnut', 'snowpea'],
  },
  {
    id: 'chomper', name: '大嘴花', emoji: '🪴', color: '#8e5bd6',
    sun: 150, cd: 7.5, role: '爆发', type: 'physical',
    hp: 320, atk: 900, interval: 11, range: 40, speed: 120,
    tags: ['execute'],
    desc: '一口吞掉残血单位并直接斩杀，无视护甲之外的防御。',
    counters: ['sunflower', 'wintermelon', 'zombie_gargantuar', 'zombie_news'], counteredBy: ['wallnut', 'garlic'],
  },
  {
    id: 'cherrybomb', name: '樱桃炸弹', emoji: '🍒', color: '#ff5a6e',
    sun: 150, cd: 50, role: '爆发', type: 'explosive',
    hp: 260, atk: 1400, interval: 1, range: 0, speed: 120,
    tags: ['oneShot', 'splash'], splash: 90,
    desc: '范围爆炸，一发清掉聚堆的脆皮，对护甲额外 ×1.5。',
    counters: ['wallnut', 'sunflower', 'zombie_dancer', 'zombie_bucket'], counteredBy: ['garlic', 'spikeweed'],
  },
  {
    id: 'jalapeno', name: '火爆辣椒', emoji: '🌶️', color: '#ff8a3d',
    sun: 125, cd: 50, role: '爆发', type: 'fire',
    hp: 260, atk: 880, interval: 1, range: 0, speed: 120,
    tags: ['oneShot', 'laneClear'],
    desc: '直接烧穿整条车道，清场神卡，被冰系克制。',
    counters: ['sunflower', 'spikeweed', 'zombie_dancer', 'zombie_imp'], counteredBy: ['snowpea', 'wintermelon'],
  },
  {
    id: 'squash', name: '窝瓜', emoji: '🎃', color: '#7ec850',
    sun: 50, cd: 30, role: '爆发', type: 'physical',
    hp: 400, atk: 1100, interval: 1, range: 30, speed: 130,
    tags: ['oneShot'],
    desc: '50 阳光的单体秒杀，专点对面的核心输出。',
    counters: ['gatling', 'repeater'], counteredBy: ['wallnut', 'garlic'],
  },
  {
    id: 'threepeater', name: '三线射手', emoji: '🌵', color: '#56c26b',
    sun: 325, cd: 7.5, role: '输出', type: 'physical',
    hp: 320, atk: 75, interval: 1.3, range: 300, speed: 64,
    tags: ['multiLane', 'fast'],
    desc: '同时齐射 3 个目标，混战里总伤害极高。',
    counters: ['sunflower', 'pumpkin'], counteredBy: ['cherrybomb', 'tallnut'],
  },
  {
    id: 'torchwood', name: '火炬树桩', emoji: '🔥', color: '#ff7a2f',
    sun: 100, cd: 7.5, role: '辅助', type: 'fire',
    hp: 1000, atk: 6, interval: 2, range: 0, speed: 0,
    tags: ['aura'],
    aura: { kind: 'convert', value: 0.7, radius: 400, from: 'physical', to: 'fire' },
    desc: '把同车道友军的物理伤害点燃成火焰并 +30%，是冰系的克星。',
    counters: ['snowpea', 'wallnut'], counteredBy: ['pumpkin', 'garlic'],
  },
  {
    id: 'tallnut', name: '高坚果', emoji: '🌰', color: '#a8703c',
    sun: 125, cd: 30, role: '坦克', type: 'physical',
    hp: 1000, atk: 12, interval: 2, range: 0, speed: 52,
    tags: ['armor', 'taunt'], armor: 0.35, guard: 0.35,
    desc: '比坚果墙更硬，让纯物理阵容彻底打不动。',
    counters: ['gatling', 'repeater'], counteredBy: ['cherrybomb', 'jalapeno', 'zombie_gargantuar'],
  },
  {
    id: 'pumpkin', name: '南瓜头', emoji: '🧡', color: '#f5a142',
    sun: 125, cd: 30, role: '坦克', type: 'physical',
    hp: 600, atk: 10, interval: 2, range: 0, speed: 56,
    tags: ['armor', 'shield'], armor: 0.4, guard: 0.25,
    desc: '给相邻车道友军 -20% 受伤，团队型护盾。',
    counters: ['peashooter', 'spikeweed'], counteredBy: ['magnet', 'cobcannon', 'zombie_football'],
  },
  {
    id: 'cabbagepult', name: '卷心菜投手', emoji: '🥬', color: '#7ad06d',
    sun: 100, cd: 7.5, role: '输出', type: 'physical',
    hp: 300, atk: 95, interval: 2.2, range: 380, speed: 54,
    tags: ['lob'],
    desc: '抛物线投掷，越过前排直接砸后排脆皮。',
    counters: ['sunflower', 'wintermelon', 'zombie_balloon', 'zombie_screen'], counteredBy: ['wallnut', 'gatling'],
  },
  {
    id: 'kernelpult', name: '玉米投手', emoji: '🌽', color: '#f2d14a',
    sun: 100, cd: 7.5, role: '控制', type: 'physical',
    hp: 300, atk: 70, interval: 2, range: 430, speed: 54,
    tags: ['lob'],
    stun: 0.28,
    desc: '25% 概率黄油定身 1.2 秒，靠控场把对面节奏打乱。',
    counters: ['gatling', 'squash'], counteredBy: ['wallnut', 'magnet'],
  },
  {
    id: 'magnet', name: '磁力菇', emoji: '🧲', color: '#c96bff',
    sun: 60, cd: 30, role: '辅助', type: 'magic',
    hp: 380, atk: 8, interval: 2, range: 0, speed: 34,
    tags: ['aura', 'metal'],
    aura: { kind: 'disable', value: 0.68, radius: 380 },
    desc: '干扰同车道金属单位：攻击力 -50%、攻击间隔 +60%。',
    counters: ['gatling', 'cobcannon', 'zombie_bucket', 'zombie_football'], counteredBy: ['chomper', 'repeater'],
  },
  {
    id: 'gatling', name: '机枪射手', emoji: '🔫', color: '#9be36b',
    sun: 250, cd: 7.5, role: '输出', type: 'physical',
    hp: 280, atk: 45, interval: 0.6, range: 300, speed: 64,
    tags: ['fast', 'metal'],
    desc: '全场最高物理秒伤，被减速/护甲/磁力菇狠狠克制。',
    counters: ['sunflower', 'pumpkin'], counteredBy: ['snowpea', 'tallnut'],
  },
  {
    id: 'gloom', name: '忧郁菇', emoji: '🍄', color: '#a06bd6',
    sun: 150, cd: 7.5, role: '输出', type: 'magic',
    hp: 300, atk: 40, interval: 1.0, range: 130, speed: 72,
    tags: ['aoe', 'pierce'],
    desc: '魔法范围伤害，无视 70% 护甲，近身收割人海。',
    counters: ['wallnut', 'tallnut', 'zombie_dancer'], counteredBy: ['cabbagepult', 'cobcannon'],
  },
  {
    id: 'spikeweed', name: '地刺', emoji: '🌾', color: '#8fbf5a',
    sun: 100, cd: 7.5, role: '输出', type: 'physical',
    hp: 240, atk: 46, interval: 0.7, range: 40, speed: 110,
    tags: ['untargetable', 'contact'],
    desc: '贴地不可被选中，只吃范围伤害；持续磨血前排。',
    counters: ['wallnut', 'garlic', 'zombie_basic', 'zombie_pole', 'zombie_clown'], counteredBy: ['jalapeno', 'cherrybomb'],
  },
  {
    id: 'garlic', name: '大蒜', emoji: '🧄', color: '#f0e6c8',
    sun: 50, cd: 7.5, role: '坦克', type: 'physical',
    hp: 620, atk: 8, interval: 2, range: 0, speed: 60,
    tags: ['repel', 'armor'], armor: 0.15, guard: 0.3,
    desc: '被打时反震：攻击者定身 0.7 秒，专门恶心近战爆发。',
    counters: ['chomper', 'squash'], counteredBy: ['cabbagepult', 'gloom'],
  },
  {
    id: 'cobcannon', name: '玉米加农炮', emoji: '💥', color: '#ffcb3d',
    sun: 500, cd: 50, role: '爆发', type: 'explosive',
    hp: 300, atk: 620, interval: 15, range: 2000, speed: 0,
    tags: ['global', 'splash', 'metal'], splash: 80,
    desc: '全场射程，跨车道精准轰炸，一发就能翻盘。',
    counters: ['sunflower', 'wintermelon'], counteredBy: ['magnet', 'spikeweed'],
  },
  {
    id: 'wintermelon', name: '冰西瓜', emoji: '🍉', color: '#4aa3e0',
    sun: 500, cd: 50, role: '控制', type: 'ice',
    hp: 340, atk: 98, interval: 2.6, range: 430, speed: 54,
    tags: ['lob', 'splash', 'slow'], splash: 90,
    desc: '范围减速 + 溅射，压制整片战场，最贵的控场核心。',
    counters: ['gatling', 'repeater'], counteredBy: ['torchwood', 'jalapeno'],
  },
  {
    id: 'twinsunflower', name: '双子向日葵', emoji: '🌼', color: '#ffe066',
    sun: 150, cd: 7.5, role: '辅助', type: 'support',
    hp: 420, atk: 8, interval: 2, range: 0, speed: 44,
    tags: ['heal'],
    heal: { value: 38, radius: 320 },
    desc: '每秒为同车道友军回复 14 点生命，打持久战的关键。',
    counters: ['wallnut', 'pumpkin'], counteredBy: ['cherrybomb', 'cobcannon'],
  },

  // ======================= 僵尸阵营 =======================
  // 原版僵尸没有阳光消耗，这里按"等价战力"折算成选卡预算成本。
  // 僵尸全是近战（必须贴脸才出伤害），所以同价位的身板普遍比植物厚。
  {
    id: 'zombie_basic', name: '普通僵尸', emoji: '🧟', color: '#7f9e6a', race: 'zombie',
    sun: 50, cd: 7.5, role: '输出', type: 'physical',
    hp: 470, atk: 58, interval: 1.4, range: 45, speed: 62,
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
    hp: 730, atk: 64, interval: 1.5, range: 45, speed: 55,
    tags: ['armor', 'metal'], armor: 0.35,
    desc: '铁桶挡物理，纯物理阵容很难啃；被磁力菇和爆炸克制。',
    counters: ['gatling', 'peashooter'], counteredBy: ['magnet', 'cherrybomb'],
  },
  {
    id: 'zombie_screen', name: '铁门僵尸', emoji: '🚪', color: '#8f9aa6', race: 'zombie',
    sun: 150, cd: 20, role: '坦克', type: 'physical',
    hp: 770, atk: 58, interval: 1.5, range: 50, speed: 52,
    tags: ['armor', 'metal', 'shieldRanged'], armor: 0.15, shieldRanged: 0.55,
    desc: '铁门挡子弹：对远程伤害额外减伤 55%，但投掷和近战照打。',
    counters: ['peashooter', 'repeater'], counteredBy: ['cabbagepult', 'chomper'],
  },
  {
    id: 'zombie_pole', name: '撑杆僵尸', emoji: '🏃', color: '#b8653a', race: 'zombie',
    sun: 100, cd: 15, role: '爆发', type: 'physical',
    hp: 600, atk: 78, interval: 1.3, range: 45, speed: 165,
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
    hp: 760, atk: 85, interval: 1.5, range: 50, speed: 95,
    tags: ['armor', 'metal', 'fast'], armor: 0.3,
    desc: '又肉又快，能自己冲穿防线，被减速和磁力菇按住。',
    counters: ['sunflower', 'pumpkin'], counteredBy: ['snowpea', 'magnet'],
  },
  {
    id: 'zombie_balloon', name: '气球僵尸', emoji: '🎈', color: '#6fb7d8', race: 'zombie',
    sun: 175, cd: 20, role: '输出', type: 'physical',
    hp: 500, atk: 72, interval: 1.6, range: 55, speed: 95,
    tags: ['flying'],
    desc: '飘在空中：射程 ≤150 的单位打不到它，也不吃嘲讽；被投手血克。',
    counters: ['wallnut', 'cobcannon'], counteredBy: ['cabbagepult', 'kernelpult'],
  },
  {
    id: 'zombie_dancer', name: '舞王僵尸', emoji: '🕺', color: '#c96bd6', race: 'zombie',
    sun: 200, cd: 30, role: '输出', type: 'physical',
    hp: 460, atk: 66, interval: 1.5, range: 55, speed: 62,
    tags: ['summon'], summon: { every: 14, id: 'zombie_imp', max: 2 },
    desc: '每 6 秒召唤一个小鬼，最多同时 3 只；被范围伤害成片清掉。',
    counters: ['sunflower', 'wallnut'], counteredBy: ['cherrybomb', 'jalapeno'],
  },
  {
    id: 'zombie_clown', name: '小丑僵尸', emoji: '🎁', color: '#e0563f', race: 'zombie',
    sun: 150, cd: 25, role: '爆发', type: 'explosive',
    hp: 560, atk: 30, interval: 1.5, range: 45, speed: 78,
    tags: ['deathrattle'], deathrattle: { dmg: 600, radius: 150 },
    desc: '死亡时原地爆炸 900 点范围伤害，专门换掉聚堆的脆皮。',
    counters: ['sunflower', 'threepeater'], counteredBy: ['spikeweed', 'garlic'],
  },
  {
    id: 'zombie_gargantuar', name: '巨人僵尸', emoji: '🦍', color: '#6a7f5a', race: 'zombie',
    sun: 500, cd: 50, role: '坦克', type: 'physical',
    hp: 950, atk: 150, interval: 3.2, range: 80, speed: 42,
    tags: ['armor', 'smash'], armor: 0.2, splash: 70,
    desc: '一锤子连人带墙一起砸，范围溅射；慢，但正面几乎无解。',
    counters: ['wallnut', 'tallnut'], counteredBy: ['chomper', 'cobcannon'],
  },
  {
    id: 'zombie_bungee', name: '蹦极僵尸', emoji: '🪂', color: '#b07a5a', race: 'zombie',
    sun: 175, cd: 30, role: '爆发', type: 'physical',
    hp: 680, atk: 105, interval: 1.6, range: 55, speed: 85,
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
];

/** 可进入 ban/pick 的卡池（排除舞王召唤的小鬼等隐藏卡） */
export const DRAFT_CARDS = CARDS.filter((c) => !c.hidden);

export const CARD_MAP = new Map(CARDS.map((c) => [c.id, c]));

export function cardById(id) {
  return CARD_MAP.get(id) || null;
}

/** 卡牌之间的编辑型克制关系，用于 UI 提示 */
export function counterText(card) {
  const name = (id) => (CARD_MAP.get(id)?.name ?? id);
  return {
    strong: (card.counters || []).map(name),
    weak: (card.counteredBy || []).map(name),
  };
}
