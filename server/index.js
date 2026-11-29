// 联机服务端：房间 + 选秀状态机 + 权威战斗循环
//
// 流程：lobby -> draft(17 步固定顺序) -> ready(4s) -> battle -> result
// 选秀顺序（蓝=房间创建者 A，红=加入者 B）：
//   蓝ban 红ban 蓝ban 红ban 蓝pick 红pick 蓝pick 红pick
//   红ban 蓝ban 红ban 蓝ban 红ban 蓝ban
//   红pick 蓝pick 红pick
// 其中 "pick 2" 表示该步一次选两张。双方禁用与选择都不允许重复。

import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server } from 'socket.io';

import { CARDS, DRAFT_CARDS, CARD_MAP, SUN_BUDGET, BAN_COUNT, PICK_COUNT, LANES } from './cards.js';
import { createBattle, stepBattle, snapshot } from './battle.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const READY_SECONDS = Number(process.env.READY_SECONDS || 4);
const TICK_MS = 1000 / 30;
const SNAPSHOT_EVERY = 2; // 15Hz 下发

// 每一步的秒数上限（超时自动补选）
const STEP_SECONDS = {
  ban: Number(process.env.BAN_SECONDS || 15),
  pick1: Number(process.env.PICK_SECONDS || 20),
  pick2: Number(process.env.PICK2_SECONDS || 30),
};

/** 17 步固定选秀顺序 */
export const DRAFT_ORDER = [
  { side: 'A', kind: 'ban', count: 1 },
  { side: 'B', kind: 'ban', count: 1 },
  { side: 'A', kind: 'ban', count: 1 },
  { side: 'B', kind: 'ban', count: 1 },
  { side: 'A', kind: 'pick', count: 1 },
  { side: 'B', kind: 'pick', count: 2 },
  { side: 'A', kind: 'pick', count: 2 },
  { side: 'B', kind: 'pick', count: 1 },
  { side: 'B', kind: 'ban', count: 1 },
  { side: 'A', kind: 'ban', count: 1 },
  { side: 'B', kind: 'ban', count: 1 },
  { side: 'A', kind: 'ban', count: 1 },
  { side: 'B', kind: 'ban', count: 1 },
  { side: 'A', kind: 'ban', count: 1 },
  { side: 'B', kind: 'pick', count: 1 },
  { side: 'A', kind: 'pick', count: 2 },
  { side: 'B', kind: 'pick', count: 1 },
];

const SIDE_COLOR = { A: 'blue', B: 'red' };

const app = express();
app.use(express.static(path.join(__dirname, '..', 'web')));
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.size }));

const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: '*' } });

/** @type {Map<string, any>} */
const rooms = new Map();

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeCode() {
  for (let i = 0; i < 200; i++) {
    let code = '';
    for (let j = 0; j < 4; j++) code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    if (!rooms.has(code)) return code;
  }
  throw new Error('room code space exhausted');
}

function makePlayer(name, isBot = false) {
  return {
    name: String(name || '玩家').slice(0, 12),
    socketId: null,
    isBot,
    connected: true,
    ready: false,
    rematch: false,
  };
}

function createRoom(host, solo = false) {
  const room = {
    code: makeCode(),
    phase: 'lobby',
    players: { A: host, B: solo ? makePlayer('电脑对手', true) : null },
    bans: { A: [], B: [] },
    picks: { A: [], B: [] },
    step: 0,
    history: [],
    deadline: 0,
    seed: (Math.random() * 1e9) | 0,
    battle: null,
    result: null,
    timer: null,
    botTimer: null,
    log: [],
    createdAt: Date.now(),
  };
  rooms.set(room.code, room);
  return room;
}

// ---------- 选秀辅助 ----------

const sumSun = (ids) => ids.reduce((s, id) => s + (CARD_MAP.get(id)?.sun ?? 0), 0);
const sunLeft = (room, side) => SUN_BUDGET - sumSun(room.picks[side]);

const bannedSet = (room) => new Set([...(room.bans.A || []), ...(room.bans.B || [])]);
const pickedSet = (room) => new Set([...(room.picks.A || []), ...(room.picks.B || [])]);

/** 当前还能被禁/被选的卡（禁用了的、已经有人选了的都不行） */
function poolFor(room) {
  const gone = new Set([...bannedSet(room), ...pickedSet(room)]);
  return DRAFT_CARDS.filter((c) => !gone.has(c.id)).map((c) => c.id);
}

/** 从第 stepIndex 步之后，该方还要选几张 */
function picksLeftAfter(room, side, stepIndex) {
  let n = 0;
  for (let i = stepIndex + 1; i < DRAFT_ORDER.length; i++) {
    const s = DRAFT_ORDER[i];
    if (s.side === side && s.kind === 'pick') n += s.count;
  }
  return n;
}

/** 后面还得留出的最低阳光：买最便宜的那几张 */
function reserveFor(room, side, excludeIds = [], stepIndex = room.step) {
  const need = picksLeftAfter(room, side, stepIndex);
  if (need <= 0) return 0;
  const skip = new Set(excludeIds);
  const costs = poolFor(room)
    .filter((id) => !skip.has(id))
    .map((id) => CARD_MAP.get(id).sun)
    .sort((a, b) => a - b);
  if (costs.length < need) return Number.POSITIVE_INFINITY;
  return costs.slice(0, need).reduce((a, b) => a + b, 0);
}

/** 单张卡在"当前这一步"能不能选 */
function cardSelectable(room, side, id, step) {
  if (!CARD_MAP.has(id)) return false;
  if (!poolFor(room).includes(id)) return false;
  if (step.kind === 'ban') return true;
  const spend = sumSun(room.picks[side]) + (CARD_MAP.get(id).sun ?? 0);
  return spend + reserveFor(room, side, [id]) <= SUN_BUDGET;
}

const stepSeconds = (step) =>
  step.kind === 'ban' ? STEP_SECONDS.ban : step.count > 1 ? STEP_SECONDS.pick2 : STEP_SECONDS.pick1;

// ---------- 状态下发 ----------

function publicState(room, side) {
  const step = DRAFT_ORDER[room.step] || null;
  const oppSide = side === 'A' ? 'B' : 'A';
  const myTurn = Boolean(step && side && step.side === side);
  const pool = poolFor(room);

  return {
    code: room.code,
    phase: room.phase,
    deadline: room.deadline,
    serverNow: Date.now(),
    sunBudget: SUN_BUDGET,
    lanes: LANES,
    colors: SIDE_COLOR,
    you: side ? { side, name: room.players[side].name, color: SIDE_COLOR[side] } : null,
    players: {
      A: room.players.A ? { name: room.players.A.name, connected: room.players.A.connected } : null,
      B: room.players.B ? { name: room.players.B.name, connected: room.players.B.connected } : null,
    },
    opponentOnline: Boolean(room.players[oppSide]?.connected),
    draft: {
      stepIndex: room.step,
      totalSteps: DRAFT_ORDER.length,
      order: DRAFT_ORDER,
      step: step
        ? {
            index: room.step,
            side: step.side,
            kind: step.kind,
            count: step.count,
            seconds: stepSeconds(step),
          }
        : null,
      actingSide: step ? step.side : null,
      isMyTurn: myTurn,
      bans: { A: room.bans.A, B: room.bans.B },
      picks: { A: room.picks.A, B: room.picks.B },
      sunLeft: { A: sunLeft(room, 'A'), B: sunLeft(room, 'B') },
      history: room.history,
      available: myTurn ? pool.filter((id) => cardSelectable(room, side, id, step)) : [],
    },
    result: room.result,
  };
}

function broadcastState(room) {
  for (const s of ['A', 'B']) {
    const p = room.players[s];
    if (!p || p.isBot || !p.socketId) continue;
    io.to(p.socketId).emit('state', publicState(room, s));
  }
}

function clearTimer(room) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
}

function setPhase(room, phase, seconds, onTimeout) {
  clearTimer(room);
  room.phase = phase;
  room.deadline = seconds ? Date.now() + seconds * 1000 : 0;
  if (seconds) {
    room.timer = setTimeout(() => {
      room.timer = null;
      onTimeout?.();
    }, seconds * 1000);
  }
  broadcastState(room);
}

function pushLog(room, text) {
  room.log.push({ t: Date.now(), text });
  if (room.log.length > 40) room.log.shift();
}

// ---------- 选秀流程 ----------

function startDraft(room) {
  room.bans = { A: [], B: [] };
  room.picks = { A: [], B: [] };
  room.step = 0;
  room.history = [];
  room.result = null;
  room.battle = null;
  for (const s of ['A', 'B']) if (room.players[s]) room.players[s].rematch = false;
  beginStep(room);
}

function beginStep(room) {
  const step = DRAFT_ORDER[room.step];
  if (!step) {
    startReady(room);
    return;
  }
  setPhase(room, 'draft', stepSeconds(step), () => {
    const ids = autoChoose(room, step);
    if (ids.length) {
      applyStep(room, step.side, step.kind, ids);
      pushLog(room, `${room.players[step.side]?.name || ''} 超时，自动${step.kind === 'ban' ? '禁用' : '选择'}`);
    }
    advanceStep(room);
  });
  scheduleBot(room);
}

function advanceStep(room) {
  room.step += 1;
  beginStep(room);
}

function applyStep(room, side, kind, ids) {
  if (kind === 'ban') room.bans[side].push(...ids);
  else room.picks[side].push(...ids);
  room.history.push({ step: room.step, side, kind, ids });
}

/** 超时 / 机器人：从合法卡里随机挑 */
function autoChoose(room, step) {
  const side = step.side;
  const pool = poolFor(room);
  if (step.kind === 'ban') {
    const bag = [...pool].sort(() => Math.random() - 0.5);
    return bag.slice(0, step.count);
  }
  const out = [];
  for (let i = 0; i < step.count; i++) {
    const rest = pool.filter((id) => !out.includes(id));
    const ok = rest.filter((id) => {
      const spend = sumSun(room.picks[side]) + sumSun(out) + CARD_MAP.get(id).sun;
      return spend + reserveFor(room, side, [...out, id]) <= SUN_BUDGET;
    });
    const bag = ok.length ? ok : rest;
    if (!bag.length) break;
    out.push(bag[Math.floor(Math.random() * bag.length)]);
  }
  return out;
}

/** 机器人偏向抢高价值卡 */
function botChoose(room, step) {
  const side = step.side;
  const pool = poolFor(room);
  if (step.kind === 'ban') {
    const bag = [...pool].sort((a, b) => CARD_MAP.get(b).sun - CARD_MAP.get(a).sun);
    return bag.slice(0, step.count);
  }
  const out = [];
  for (let i = 0; i < step.count; i++) {
    const rest = pool.filter((id) => !out.includes(id));
    const ok = rest.filter((id) => {
      const spend = sumSun(room.picks[side]) + sumSun(out) + CARD_MAP.get(id).sun;
      return spend + reserveFor(room, side, [...out, id]) <= SUN_BUDGET;
    });
    const bag = ok.length ? ok : rest;
    if (!bag.length) break;
    const weighted = [];
    for (const id of bag) {
      const w = Math.max(1, Math.round(CARD_MAP.get(id).sun / 40));
      for (let k = 0; k < w; k++) weighted.push(id);
    }
    out.push(weighted[Math.floor(Math.random() * weighted.length)]);
  }
  return out;
}

function scheduleBot(room) {
  const step = DRAFT_ORDER[room.step];
  if (!step) return;
  const bot = room.players[step.side];
  if (!bot || !bot.isBot) return;
  const myStep = room.step;
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (room.phase !== 'draft' || room.step !== myStep) return;
    const ids = botChoose(room, step);
    if (!ids.length) return;
    applyStep(room, step.side, step.kind, ids);
    advanceStep(room);
  }, 1000 + Math.random() * 1200);
}

function startReady(room) {
  setPhase(room, 'ready', READY_SECONDS, () => startBattle(room));
}

function startBattle(room) {
  const a = room.picks.A.slice(0, LANES);
  const b = room.picks.B.slice(0, LANES);
  if (a.length < LANES || b.length < LANES) {
    pushLog(room, '卡组不完整，无法开战');
    return;
  }
  room.seed = (Math.random() * 1e9) | 0;
  room.battle = createBattle(a, b, room.seed);
  room.result = null;
  setPhase(room, 'battle', 0, null);
  room.deadline = 0;
  runBattleLoop(room);
}

function runBattleLoop(room) {
  let tick = 0;
  const battle = room.battle;
  const interval = setInterval(() => {
    if (!rooms.has(room.code) || room.battle !== battle) {
      clearInterval(interval);
      return;
    }
    stepBattle(battle, TICK_MS / 1000);
    tick++;
    if (tick % SNAPSHOT_EVERY === 0 || battle.over) {
      const snap = snapshot(battle);
      for (const s of ['A', 'B']) {
        const p = room.players[s];
        if (!p || p.isBot || !p.socketId) continue;
        io.to(p.socketId).emit('battle', snap);
      }
    }
    if (battle.over) {
      clearInterval(interval);
      finishBattle(room, battle);
    }
  }, TICK_MS);
}

function finishBattle(room, battle) {
  const stat = (side) =>
    battle.units
      .filter((u) => u.side === side)
      .map((u) => ({
        cardId: u.cardId,
        name: u.name,
        dmg: Math.round(u.dmg),
        kills: u.kills,
        hpLeft: Math.max(0, Math.round(u.hp)),
        taken: Math.round(u.taken),
        maxHp: u.maxHp,
        survived: u.alive,
      }));
  room.result = {
    winner: battle.winner,
    duration: Number(battle.t.toFixed(1)),
    seed: battle.seed,
    sides: { A: stat('A'), B: stat('B') },
  };
  room.battle = null;
  setPhase(room, 'result', 0, null);
  room.deadline = 0;
  broadcastState(room);
}

// ---------- 连接处理 ----------

io.on('connection', (socket) => {
  socket.data.roomCode = null;
  socket.data.side = null;

  const sendError = (message) => socket.emit('err', { message });
  const currentRoom = () => (socket.data.roomCode ? rooms.get(socket.data.roomCode) : null);

  socket.emit('cards', {
    cards: CARDS,
    sunBudget: SUN_BUDGET,
    banCount: BAN_COUNT,
    pickCount: PICK_COUNT,
    lanes: LANES,
    draftOrder: DRAFT_ORDER,
    colors: SIDE_COLOR,
  });

  socket.on('room:create', ({ name } = {}, ack) => {
    const room = createRoom(makePlayer(name));
    room.players.A.socketId = socket.id;
    socket.data.roomCode = room.code;
    socket.data.side = 'A';
    ack?.({ ok: true, code: room.code, side: 'A' });
    pushLog(room, `${room.players.A.name} 创建了房间`);
    broadcastState(room);
  });

  socket.on('room:solo', ({ name } = {}, ack) => {
    const room = createRoom(makePlayer(name), true);
    room.players.A.socketId = socket.id;
    socket.data.roomCode = room.code;
    socket.data.side = 'A';
    ack?.({ ok: true, code: room.code, side: 'A', solo: true });
    pushLog(room, '单人对战电脑，准备开始');
    broadcastState(room);
    startDraft(room);
  });

  socket.on('room:join', ({ code, name } = {}, ack) => {
    const room = rooms.get(String(code || '').toUpperCase().trim());
    if (!room) return ack?.({ ok: false, error: '房间不存在' });
    if (room.players.B) return ack?.({ ok: false, error: '房间已满' });
    if (room.phase !== 'lobby') return ack?.({ ok: false, error: '对局已开始' });
    room.players.B = makePlayer(name);
    room.players.B.socketId = socket.id;
    socket.data.roomCode = room.code;
    socket.data.side = 'B';
    ack?.({ ok: true, code: room.code, side: 'B' });
    pushLog(room, `${room.players.B.name} 加入房间`);
    broadcastState(room);
  });

  socket.on('room:start', () => {
    const room = currentRoom();
    if (!room || socket.data.side !== 'A') return;
    if (!room.players.B) return sendError('还没有对手');
    if (room.phase !== 'lobby') return;
    startDraft(room);
  });

  // 选秀提交：一次把当前步骤要求的张数全部提交
  socket.on('draft:submit', ({ ids } = {}) => {
    const room = currentRoom();
    if (!room || room.phase !== 'draft') return;
    const step = DRAFT_ORDER[room.step];
    if (!step) return;
    if (socket.data.side !== step.side) return sendError('还没轮到你的回合');

    const list = Array.isArray(ids) ? [...new Set(ids.filter((x) => typeof x === 'string'))] : [];
    if (list.length !== step.count) return sendError(`这一步要选 ${step.count} 张`);

    const pool = poolFor(room);
    for (const id of list) {
      if (!pool.includes(id)) return sendError('这张卡已经被禁/被选了');
      if (!cardSelectable(room, step.side, id, step)) return sendError(`${CARD_MAP.get(id).name} 阳光不够，要给后面留预算`);
    }
    if (step.kind === 'pick' && step.count > 1) {
      const spend = sumSun(room.picks[step.side]) + sumSun(list);
      if (spend + reserveFor(room, step.side, list) > SUN_BUDGET) return sendError('这两张加起来阳光不够');
    }

    applyStep(room, step.side, step.kind, list);
    advanceStep(room);
  });

  socket.on('rematch', () => {
    const room = currentRoom();
    if (!room || room.phase !== 'result') return;
    const side = socket.data.side;
    room.players[side].rematch = true;
    const oppSide = side === 'A' ? 'B' : 'A';
    if (room.players[oppSide]?.isBot) room.players[oppSide].rematch = true;
    const all = ['A', 'B'].every((s) => !room.players[s] || room.players[s].rematch);
    if (all) startDraft(room);
    else broadcastState(room);
  });

  socket.on('room:leave', () => {
    const room = currentRoom();
    if (!room) return;
    handleLeave(room, socket);
    socket.data.roomCode = null;
    socket.data.side = null;
  });

  socket.on('disconnect', () => {
    const room = currentRoom();
    if (!room) return;
    handleLeave(room, socket, true);
  });
});

function handleLeave(room, socket, disconnected = false) {
  const side = socket.data.side;
  if (!side || !room.players[side]) return;
  room.players[side].connected = false;
  if (!disconnected) room.players[side].socketId = null;
  for (const other of ['A', 'B']) {
    const p = room.players[other];
    if (!p || p.isBot || !p.socketId || other === side) continue;
    io.to(p.socketId).emit('opponent:left', { message: '对手离开了房间' });
  }
  if (!disconnected) {
    room.players[side] = null;
    if (!room.players.A && !room.players.B) rooms.delete(room.code);
  } else if (room.phase === 'lobby') {
    room.players[side] = null;
    if (!room.players.A && !room.players.B) rooms.delete(room.code);
  }
  broadcastState(room);
}

// 清理空房间
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const empty = !room.players.A && !room.players.B;
    const stale = now - room.createdAt > 3 * 3600 * 1000;
    if (empty || stale) {
      clearTimer(room);
      rooms.delete(code);
    }
  }
}, 60_000).unref?.();

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[pvz-duel] listening on http://0.0.0.0:${PORT}`);
});

// 云平台停实例时会发 SIGTERM：先停止接新连接，再把进程干净地退掉
function shutdown(signal) {
  console.log(`[pvz-duel] ${signal} received, shutting down`);
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
