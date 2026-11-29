// 端到端联调：两个真实 socket 客户端跑完整一局（17 步选秀 -> battle -> result）
// 用法：先起服务端（可用 BAN_SECONDS=2 等加速），再 node tools/e2e.js
import { io } from 'socket.io-client';

const URL = process.env.URL || 'http://127.0.0.1:4173';
const TIMEOUT = 180_000;

const results = [];
const fail = (msg) => {
  console.error('❌', msg);
  process.exit(1);
};

function makeClient(name) {
  const sock = io(URL, { transports: ['websocket'] });
  const c = {
    name,
    sock,
    state: null,
    lastStep: -1,
    battleFrames: 0,
    errors: [],
    cards: null,
  };
  sock.on('cards', (p) => { c.cards = p; });
  sock.on('state', (s) => { c.state = s; onState(c, s); });
  sock.on('battle', (snap) => {
    c.battleFrames++;
    if (snap.over) c.battleOver = snap;
  });
  sock.on('err', (e) => c.errors.push(e.message));
  return c;
}

let roomCode = null;
const sideName = (x) => (x === 'A' ? '蓝' : '红');

function onState(c, s) {
  if (s.phase !== 'draft' || !s.draft?.step) return;
  const d = s.draft;
  if (!d.isMyTurn) return;
  if (c.lastStep === d.stepIndex) return;
  c.lastStep = d.stepIndex;

  const step = d.step;
  // 便宜优先，保证预算够
  const ids = [...d.available]
    .sort((a, b) => (c.cards.cards.find((x) => x.id === a).sun - c.cards.cards.find((x) => x.id === b).sun))
    .slice(0, step.count);
  if (ids.length !== step.count) fail(`${c.name} 第 ${d.stepIndex + 1} 步可选卡不足`);

  const names = ids.map((id) => c.cards.cards.find((x) => x.id === id).name).join('+');
  console.log(`[${sideName(s.you.side)}] 第${String(d.stepIndex + 1).padStart(2)}步 ${step.kind === 'ban' ? '禁用' : '选择'} ${names}`);
  c.sock.emit('draft:submit', { ids });

  if (s.phase === 'result' && !c.result) return;
}

function done() {
  const [a, b] = results;
  for (const r of results) {
    const res = r.result;
    console.log(`\n=== ${r.name} (${sideName(r.side)}) 结算 ===`);
    console.log(`胜者: ${sideName(res.winner)}  用时: ${res.duration}s  战斗帧: ${r.frames}`);
    for (const side of ['A', 'B']) {
      console.log(` ${sideName(side)}:`, res.sides[side].map((u) => `${u.name} ${u.dmg}伤害 ${u.kills}杀 ${u.survived ? '存活' : '阵亡'}`).join(' | '));
    }
  }
  const inconsistent = a.result.winner !== b.result.winner;
  console.log(inconsistent ? '\n❌ 两端结算不一致' : '\n✅ 两端结算一致');
  process.exit(inconsistent ? 1 : 0);
}

function watchResult(c, s) {
  if (s.phase !== 'result' || c.resultSeen) return;
  c.resultSeen = true;
  results.push({ name: c.name, side: s.you.side, result: s.result, frames: c.battleFrames });
  if (results.length === 2) done();
}

const A = makeClient('Alice');
const B = makeClient('Bob');
A.sock.on('state', (s) => watchResult(A, s));
B.sock.on('state', (s) => watchResult(B, s));

function doJoin() {
  B.sock.emit('room:join', { code: roomCode, name: 'Bob' }, (ack2) => {
    if (!ack2?.ok) fail('加入房间失败 ' + JSON.stringify(ack2));
    setTimeout(() => A.sock.emit('room:start'), 300);
  });
}

function tryJoin() {
  if (!roomCode) return;
  if (B.sock.connected) doJoin();
  else B.sock.once('connect', doJoin);
}

A.sock.on('connect', () => {
  A.sock.emit('room:create', { name: 'Alice' }, (ack) => {
    if (!ack?.ok) fail('创建房间失败 ' + JSON.stringify(ack));
    roomCode = ack.code;
    console.log('房间号:', roomCode);
    tryJoin();
  });
});

setTimeout(() => fail('超时：没有在 180 秒内跑完'), TIMEOUT);
