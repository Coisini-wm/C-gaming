import fs from 'node:fs';
const cp = new URL('../server/cards.js', import.meta.url);
let s = fs.readFileSync(cp, 'utf8');
const rep = (a, b) => { if (!s.includes(a)) throw new Error('miss: ' + a); s = s.replace(a, b); };
// 溅射半径收窄：5v5 开局同队站位相邻，130px 溅射会一发团灭整队
rep('tags: [\'oneShot\', \'splash\'], splash: 150,', "tags: ['oneShot', 'splash'], splash: 90,");
rep("tags: ['global', 'splash', 'metal'], splash: 130,", "tags: ['global', 'splash', 'metal'], splash: 80,");
rep("tags: ['lob', 'splash', 'slow'], splash: 120,", "tags: ['lob', 'splash', 'slow'], splash: 90,");
// 自爆单位冲太快，2 秒就到中场
rep('hp: 260, atk: 1400, interval: 1, range: 0, speed: 46,', 'hp: 260, atk: 1400, interval: 1, range: 0, speed: 120,');
rep('hp: 260, atk: 1150, interval: 1, range: 0, speed: 46,', 'hp: 260, atk: 1150, interval: 1, range: 0, speed: 120,');
rep('hp: 260, atk: 1000, interval: 1, range: 30, speed: 50,', 'hp: 260, atk: 1000, interval: 1, range: 30, speed: 130,');
rep('hp: 320, atk: 1400, interval: 7, range: 40, speed: 132,', 'hp: 320, atk: 1400, interval: 7, range: 40, speed: 120,');
fs.writeFileSync(cp, s);

const bp = new URL('../server/battle.js', import.meta.url);
let b = fs.readFileSync(bp, 'utf8');
b = b.replace("export const BATTLE_MAX_T = 100;", "export const BATTLE_MAX_T = 100;\n// 血量整体放大系数：让单场战斗落在 40~60 秒，而不是 5 秒互秒\nexport const HP_SCALE = 3;");
b = b.replace("    x: side === 'A' ? 70 + lane * 7 : 930 - lane * 7,", "    x: side === 'A' ? 70 + lane * 24 : 930 - lane * 24,");
b = b.replace("    hp: card.hp,\n    maxHp: card.hp,", "    hp: card.hp * HP_SCALE,\n    maxHp: card.hp * HP_SCALE,");
b = b.replace("      hit(b, u, e, base * 0.55, atkType);", "      hit(b, u, e, base * 0.4, atkType);");
fs.writeFileSync(bp, b);
console.log('retune2 done');
