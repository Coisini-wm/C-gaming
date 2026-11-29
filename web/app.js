// 客户端主逻辑：大厅 -> 房间 -> 17 步选秀 -> 战斗 -> 结算
import { BattleRenderer } from './battle.js';

const $ = (id) => document.getElementById(id);
const socket = io();

const S = {
  cards: [],
  allCards: [],
  cardMap: new Map(),
  sunBudget: 900,
  side: null,
  code: null,
  state: null,
  offset: 0,
  renderer: null,
  lastPhase: null,
  lastStep: -1,
  pending: [],
  chips: new Map(),
};

const sideName = (side) => (side === 'A' ? '蓝方' : '红方');

// ---------- 工具 ----------
function toast(msg, ms = 2200) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}

function show(name) {
  for (const el of document.querySelectorAll('.screen')) {
    el.classList.toggle('active', el.id === `screen-${name}`);
  }
}

const myName = () => ($('name-input').value || '').trim() || '园丁';

function hexA(hex, a) {
  if (!hex) return `rgba(143,209,79,${a})`;
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const names = (ids) => (ids || []).map((id) => S.cardMap.get(id)?.name || id).join('、') || '—';

// ---------- 大厅 ----------
const savedName = localStorage.getItem('pvz-name');
if (savedName) $('name-input').value = savedName;
$('name-input').addEventListener('change', () => localStorage.setItem('pvz-name', myName()));

$('btn-create').addEventListener('click', () => {
  localStorage.setItem('pvz-name', myName());
  socket.emit('room:create', { name: myName() }, (ack) => {
    if (!ack?.ok) return toast(ack?.error || '创建失败');
    S.code = ack.code;
    S.side = ack.side;
  });
});

$('btn-solo').addEventListener('click', () => {
  localStorage.setItem('pvz-name', myName());
  socket.emit('room:solo', { name: myName() }, (ack) => {
    if (!ack?.ok) return toast(ack?.error || '创建失败');
    S.code = ack.code;
    S.side = ack.side;
  });
});

function doJoin() {
  const code = ($('code-input').value || '').trim().toUpperCase();
  if (code.length < 4) return toast('房间号是 4 位');
  localStorage.setItem('pvz-name', myName());
  socket.emit('room:join', { code, name: myName() }, (ack) => {
    if (!ack?.ok) return toast(ack?.error || '加入失败');
    S.code = ack.code;
    S.side = ack.side;
  });
}
$('btn-join').addEventListener('click', doJoin);
$('code-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
$('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-create').click(); });

const urlRoom = new URLSearchParams(location.search).get('room');
if (urlRoom) $('code-input').value = urlRoom.toUpperCase();

// ---------- 房间 ----------
$('btn-copy').addEventListener('click', async () => {
  const link = `${location.origin}/?room=${S.code || ''}`;
  try {
    await navigator.clipboard.writeText(link);
    toast('邀请链接已复制');
  } catch {
    toast(link, 4000);
  }
});
$('btn-start').addEventListener('click', () => socket.emit('room:start'));

// ---------- 选秀 ----------
function buildBoard() {
  const board = $('draft-board');
  board.innerHTML = '';
  for (const c of S.cards) {
    const el = document.createElement('button');
    el.className = 'card';
    el.dataset.id = c.id;
    el.style.setProperty('--glow', hexA(c.color, 0.16));
    const isZombie = c.race === 'zombie';
    if (isZombie) el.classList.add('is-zombie');
    el.innerHTML = `
      <div class="card-emoji">${c.emoji}</div>
      <div class="card-sun">☀ ${c.sun}</div>
      <div class="card-name">${c.name}</div>
      <div class="card-meta">CD ${c.cd}s</div>
      <span class="card-role">${c.role}</span>
      <span class="card-race">${isZombie ? '僵尸' : '植物'}</span>
    `;
    el.title = `${c.name}\n${c.desc}\n\n克制：${names(c.counters)}\n被克制：${names(c.counteredBy)}`;
    el.addEventListener('click', () => onCardClick(c.id));
    board.appendChild(el);
  }
}

function ownerOf(s, id) {
  const d = s.draft;
  if (d.bans.A.includes(id)) return { kind: 'ban', side: 'A' };
  if (d.bans.B.includes(id)) return { kind: 'ban', side: 'B' };
  if (d.picks.A.includes(id)) return { kind: 'pick', side: 'A' };
  if (d.picks.B.includes(id)) return { kind: 'pick', side: 'B' };
  return null;
}

function onCardClick(id) {
  const s = S.state;
  const d = s?.draft;
  if (!d || !d.isMyTurn || s.phase !== 'draft') return;
  if (ownerOf(s, id)) return;
  const step = d.step;

  if (step.kind === 'ban' || step.count === 1) {
    socket.emit('draft:submit', { ids: [id] });
    return;
  }
  // 多选步：点选累积
  const i = S.pending.indexOf(id);
  if (i >= 0) S.pending.splice(i, 1);
  else if (S.pending.length < step.count) S.pending.push(id);
  else toast(`这一步最多选 ${step.count} 张`);
  renderDraft(s);
}

$('btn-confirm').addEventListener('click', () => {
  const d = S.state?.draft;
  if (!d?.step || S.pending.length !== d.step.count) return;
  socket.emit('draft:submit', { ids: [...S.pending] });
  S.pending = [];
});

function renderOrderStrip(s) {
  const strip = $('order-strip');
  const d = s.draft;
  strip.innerHTML = '';
  d.order.forEach((st, i) => {
    const el = document.createElement('div');
    const isNow = i === d.stepIndex;
    el.className = [
      'ostep',
      st.kind,
      st.side === 'A' ? 'blue' : 'red',
      i < d.stepIndex ? 'done' : '',
      isNow ? 'now' : '',
    ].filter(Boolean).join(' ');
    el.textContent = st.kind === 'ban' ? '禁' : st.count > 1 ? `选${st.count}` : '选';
    el.title = `第 ${i + 1} 步：${sideName(st.side)}${st.kind === 'ban' ? '禁用' : `选择 ${st.count} 张`}`;
    strip.appendChild(el);
  });
}

function renderSlots(el, ids, cap, kind) {
  el.innerHTML = '';
  for (let i = 0; i < cap; i++) {
    const id = ids[i];
    const div = document.createElement('div');
    div.className = 'slot-item' + (kind === 'ban' ? ' ban' : '') + (id ? ' filled' : '');
    if (id) {
      const c = S.cardMap.get(id) || {};
      div.innerHTML = `<span class="se">${c.emoji || '❔'}</span><span class="sn">${c.name || id}</span><span class="ss">${c.sun ?? ''}</span>`;
    } else {
      div.innerHTML = `<span class="se">＋</span><span class="sn">${kind === 'ban' ? '未禁用' : '未选择'}</span>`;
    }
    el.appendChild(div);
  }
}

function renderDraft(s) {
  const d = s.draft;
  const step = d.step;
  const mySide = s.you?.side;
  if (d.stepIndex !== S.lastStep) {
    S.lastStep = d.stepIndex;
    S.pending = [];
  }

  const isMine = d.isMyTurn;
  $('phase-name').textContent = step
    ? `${sideName(step.side)}${step.kind === 'ban' ? '禁用' : '选择'}`
    : '选秀结束';
  $('phase-name').style.color = step?.side === 'A' ? '#8cc4ff' : '#ff9f96';
  $('phase-sub').textContent = step
    ? `第 ${step.index + 1} / ${d.totalSteps} 步${step.count > 1 ? ` · 本步选 ${step.count} 张` : ''}${isMine ? ' · 轮到你了' : ' · 等待对手'}`
    : '';
  $('sun-val').textContent = d.sunLeft[mySide] ?? S.sunBudget;

  renderOrderStrip(s);

  const fillPanel = (side, prefix) => {
    $(`name-${prefix}`).textContent = s.players[side]?.name || (side === 'A' ? '蓝方' : '红方');
    const tag = $(`tag-${prefix}`);
    tag.textContent = side === mySide ? '你' : step?.side === side ? '行动中' : '';
    tag.className = 'tag' + (side === mySide ? ' you' : '');
    $(`bancount-${prefix}`).textContent = `${d.bans[side].length}/5`;
    $(`pickcount-${prefix}`).textContent = `${d.picks[side].length}/5`;
    renderSlots($(`bans-${prefix}`), d.bans[side], 5, 'ban');
    renderSlots($(`picks-${prefix}`), d.picks[side], 5, 'pick');
    $(`sun-${prefix}`).textContent = `${d.sunLeft[side]} 阳光`;
    $(`panel-${prefix}`).classList.toggle('turn', step?.side === side);
  };
  fillPanel('A', 'a');
  fillPanel('B', 'b');

  const available = new Set(d.available || []);
  for (const el of $('draft-board').children) {
    const id = el.dataset.id;
    el.classList.remove('is-banned-blue', 'is-banned-red', 'is-picked-blue', 'is-picked-red', 'is-selected-now', 'is-unavailable', 'is-picked');
    const owner = ownerOf(s, id);
    if (owner) {
      if (owner.kind === 'ban') el.classList.add(owner.side === 'A' ? 'is-banned-blue' : 'is-banned-red');
      else el.classList.add(owner.side === 'A' ? 'is-picked-blue' : 'is-picked-red');
      el.classList.add('is-picked');
    } else if (!available.has(id)) {
      el.classList.add('is-unavailable');
    }
    if (S.pending.includes(id)) el.classList.add('is-selected-now');
    el.disabled = !isMine || Boolean(owner);
  }

  // 底部操作条
  const pending = $('pending');
  const btn = $('btn-confirm');
  if (!step) {
    pending.textContent = '选秀结束，准备开战';
    btn.disabled = true;
    btn.style.display = 'none';
    return;
  }
  if (step.count > 1 && isMine) {
    btn.style.display = '';
    btn.disabled = S.pending.length !== step.count;
    btn.textContent = `确认（${S.pending.length}/${step.count}）`;
    pending.innerHTML = S.pending.length
      ? S.pending.map((id) => `<span class="chip">${S.cardMap.get(id)?.name || id}</span>`).join('')
      : `本步要选 <b>${step.count}</b> 张，点卡牌加入`;
  } else {
    btn.style.display = 'none';
    pending.innerHTML = isMine
      ? step.kind === 'ban'
        ? '点一张卡把它禁掉'
        : '点一张卡选进阵容'
      : `等待 ${sideName(step.side)} ${step.kind === 'ban' ? '禁用' : '选择'}…`;
  }
}

// ---------- 战斗 ----------
function ensureRenderer() {
  if (!S.renderer) S.renderer = new BattleRenderer($('field'), S.cardMap);
  return S.renderer;
}

function buildTeamChips(s) {
  const mk = (side, container) => {
    container.innerHTML = '';
    const picks = side === 'A' ? s.draft.picks.A : s.draft.picks.B;
    picks.forEach((id, i) => {
      const c = S.cardMap.get(id) || {};
      const chip = document.createElement('div');
      chip.className = 'unit-chip';
      chip.dataset.uid = `${side}${i}`;
      chip.innerHTML = `
        <div class="ue">${c.emoji || '🌱'}</div>
        <div class="un">${c.name || id}</div>
        <div class="ubar"><i style="width:100%"></i></div>
      `;
      container.appendChild(chip);
      S.chips.set(`${side}${i}`, chip);
    });
  };
  mk('A', $('team-a'));
  mk('B', $('team-b'));
}

function startBattleScreen(s) {
  S.chips.clear();
  buildTeamChips(s);
  const r = ensureRenderer();
  r.reset();
  r.start();
  $('battle-clock').textContent = '0.0s';
  $('kill-feed').innerHTML = '';
}

function onBattle(snap) {
  ensureRenderer().push(snap);
  $('battle-clock').textContent = `${snap.t.toFixed(1)}s`;
  for (const u of snap.units) {
    const chip = S.chips.get(u.uid);
    if (!chip) continue;
    chip.classList.toggle('dead', !u.alive);
    const bar = chip.querySelector('.ubar i');
    if (bar) bar.style.width = `${Math.max(0, (u.hp / u.maxHp) * 100)}%`;
  }
  for (const k of snap.kills || []) {
    const name = S.cardMap.get(k.cardId)?.name || k.name;
    const mineDied = k.side === S.side;
    const div = document.createElement('div');
    div.innerHTML = mineDied ? `💀 你的 <b>${name}</b> 阵亡` : `🎯 击杀 <b>${name}</b>`;
    if (!mineDied) div.style.borderColor = 'rgba(143,209,79,.45)';
    $('kill-feed').appendChild(div);
    setTimeout(() => div.remove(), 3200);
    while ($('kill-feed').children.length > 5) $('kill-feed').firstChild.remove();
  }
}

// ---------- 结算 ----------
function renderResult(s) {
  ensureRenderer().stop();
  const res = s.result;
  if (!res) return;
  const win = res.winner === S.side;
  const draw = res.winner === 'draw';
  const banner = $('result-banner');
  banner.textContent = draw ? '平局' : win ? '胜利' : '失败';
  banner.className = 'result-banner ' + (draw ? 'draw' : win ? 'win' : 'lose');
  $('result-sub').textContent = `用时 ${res.duration}s · 种子 #${res.seed}`;

  const fill = (side, container, titleEl) => {
    titleEl.textContent = `${sideName(side)} · ${s.players[side]?.name || ''}${side === S.side ? '（你）' : ''}`;
    const rows = [...res.sides[side]].sort((a, b) => b.dmg - a.dmg);
    container.innerHTML = '';
    rows.forEach((u, i) => {
      const row = document.createElement('div');
      row.className = 'stat-row' + (u.survived ? '' : ' dead') + (i === 0 && res.sides[side].length > 1 ? ' mvp' : '');
      row.innerHTML = `
        <span class="se">${S.cardMap.get(u.cardId)?.emoji || '🌱'}</span>
        <span class="sn">${u.name}</span>
        <span class="sd">${u.dmg} 伤害 · ${u.kills} 杀</span>
        <span class="sd">承伤 ${u.taken ?? 0}</span>
      `;
      container.appendChild(row);
    });
  };
  fill('A', $('result-a'), $('result-title-a'));
  fill('B', $('result-b'), $('result-title-b'));
}

$('btn-rematch').addEventListener('click', () => {
  socket.emit('rematch');
  toast('已准备，等对手同意');
});
$('btn-home').addEventListener('click', () => {
  socket.emit('room:leave');
  S.state = null;
  S.code = null;
  S.side = null;
  S.lastStep = -1;
  show('lobby');
});

// ---------- 服务端事件 ----------
socket.on('cards', (payload) => {
  S.allCards = payload.cards;
  S.cards = payload.cards.filter((c) => !c.hidden);
  S.sunBudget = payload.sunBudget;
  S.cardMap = new Map(payload.cards.map((c) => [c.id, c]));
  $('budget-text').textContent = String(S.sunBudget);
  $('pool-count').textContent = `${S.cards.length} 张`;
  $('pool-strip').innerHTML = S.cards
    .map((c) => `<span class="pool-mini" title="${c.desc}"><i>${c.emoji}</i>${c.name}<b>${c.sun}</b></span>`)
    .join('');
  buildBoard();
});

socket.on('state', (s) => {
  S.state = s;
  S.offset = s.serverNow - Date.now();
  if (!s.you) {
    show('lobby');
    return;
  }
  S.side = s.you.side;
  S.code = s.code;

  if (s.phase !== S.lastPhase) {
    if (s.phase === 'draft') {
      S.lastStep = -1;
      S.pending = [];
    }
    if (s.phase === 'battle' || s.phase === 'ready') startBattleScreen(s);
    if (s.phase === 'ready') $('countdown').classList.add('show');
    else $('countdown').classList.remove('show');
    S.lastPhase = s.phase;
  }

  if (s.phase === 'lobby') {
    $('room-code').textContent = s.code;
    const b = s.players.B;
    $('slot-a').textContent = `${s.players.A?.name || '…'}（蓝方）`;
    $('slot-b').textContent = b ? `${b.name}（红方）` : '等待对手…';
    $('slot-a').classList.add('ready');
    $('slot-b').classList.toggle('ready', Boolean(b));
    const canStart = S.side === 'A' && Boolean(b);
    $('btn-start').disabled = !canStart;
    $('btn-start').textContent = canStart ? '开始对局' : b ? '等房主开始' : '等对手进来';
    show('room');
  } else if (s.phase === 'draft') {
    renderDraft(s);
    show('draft');
  } else if (s.phase === 'ready' || s.phase === 'battle') {
    show('battle');
  } else if (s.phase === 'result') {
    renderResult(s);
    show('result');
  }
});

socket.on('battle', onBattle);
socket.on('err', (e) => toast(e.message || '出错了'));

socket.on('opponent:left', (e) => {
  toast(e.message || '对手离开了');
  setTimeout(() => {
    if (S.state?.phase === 'result') return;
    S.state = null;
    show('lobby');
  }, 1500);
});

// ---------- 计时器 ----------
function tick() {
  const s = S.state;
  if (s && s.deadline) {
    const remain = Math.max(0, (s.deadline - (Date.now() + S.offset)) / 1000);
    const total = s.phase === 'draft' ? s.draft?.step?.seconds || 15 : 4;
    const pct = Math.max(0, Math.min(100, (remain / total) * 100));
    $('timer-fill').style.width = `${pct}%`;
    $('timer-num').textContent = `${Math.ceil(remain)}s`;
  }
  if (s && s.phase === 'ready' && s.deadline) {
    const remain = Math.ceil(Math.max(0, (s.deadline - (Date.now() + S.offset)) / 1000));
    const cd = $('countdown');
    cd.textContent = remain > 0 ? String(remain) : '开战';
    cd.classList.add('show');
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

if (urlRoom) toast('已填好房间号，输入名字后点加入', 3000);
