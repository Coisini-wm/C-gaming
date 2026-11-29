// 战斗渲染器：把服务端 15Hz 的快照插值成流畅画面
// 纯 Canvas 2D，不依赖任何美术资源（单位用 emoji 绘制，队伍色环区分敌我）

const LANES = 5;
const PAD_X = 34;
const INNER = 932;
const TOP = 26;
const LANE_H = 100;
const R = 30;

const toScreen = (x, y) => ({
  sx: PAD_X + (x / 1000) * INNER,
  sy: TOP + y * LANE_H + LANE_H / 2,
});

const CARD_EMOJI = new Map();

export class BattleRenderer {
  constructor(canvas, cardMap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cardMap = cardMap || new Map();
    this.units = new Map();
    this.fx = [];
    this.texts = [];
    this.time = 0;
    this.raf = null;
    this.running = false;
    this.last = 0;
    this._resize();
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = 1000 * dpr;
    this.canvas.height = 560 * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  reset() {
    this.units.clear();
    this.fx.length = 0;
    this.texts.length = 0;
    this.time = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.time += dt;
      this._update(dt);
      this._draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  /** 接收服务端快照 */
  push(snap) {
    for (const u of snap.units) {
      let s = this.units.get(u.uid);
      if (!s) {
        s = {
          uid: u.uid,
          side: u.side,
          cardId: u.cardId,
          x: u.x,
          y: u.y,
          tx: u.x,
          ty: u.y,
          hp: u.hp,
          thp: u.hp,
          maxHp: u.maxHp,
          alive: u.alive,
          deadAt: 0,
          lastHp: u.hp,
        };
        this.units.set(u.uid, s);
      }
      s.tx = u.x;
      s.ty = u.y;
      s.thp = u.hp;
      s.maxHp = u.maxHp;
      if (u.alive) {
        if (s.thp < s.lastHp) this._spawnDamage(s, s.lastHp - s.thp);
        s.alive = true;
      } else if (s.alive) {
        s.alive = false;
        s.deadAt = this.time;
        this._spawnDeath(s);
      }
      s.lastHp = u.hp;
    }
    for (const f of snap.fx || []) this._spawnFx(f);
  }

  _spawnDamage(u, amount) {
    if (amount < 25) return;
    if (this.texts.length >= 10) return;
    const { sx, sy } = toScreen(u.x, u.y);
    this.texts.push({
      x: sx + (Math.random() - 0.5) * 18,
      y: sy - 26,
      text: `-${Math.round(amount)}`,
      life: 0.55,
      age: 0,
      color: u.side === 'A' ? '#ffd34e' : '#ff8f86',
    });
  }

  _spawnDeath(u) {
    const { sx, sy } = toScreen(u.x, u.y);
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 90;
      this.fx.push({ k: 'particle', x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.55, age: 0, color: '#9fd07a' });
    }
  }

  _spawnFx(f) {
    if (f.k === 'proj') {
      const from = toScreen(f.from.x, f.from.y);
      const to = toScreen(f.to.x, f.to.y);
      this.fx.push({ k: 'proj', from, to, age: 0, life: 0.16, color: typeColor(f.type) });
    } else if (f.k === 'melee') {
      const from = toScreen(f.from.x, f.from.y);
      const to = toScreen(f.to.x, f.to.y);
      this.fx.push({ k: 'slash', from, to, age: 0, life: 0.2, color: typeColor(f.type) });
    } else if (f.k === 'ring' || f.k === 'boom') {
      const { sx, sy } = toScreen(f.x, f.y);
      const isBoom = f.k === 'boom';
      const r = isBoom ? 170 : Math.min(150, (f.r || 100) * 0.8);
      this.fx.push({ k: 'ring', x: sx, y: sy, r, age: 0, life: isBoom ? 0.45 : 0.24, color: typeColor(f.type), big: isBoom });
    }
  }

  _update(dt) {
    for (const u of this.units.values()) {
      const k = 1 - Math.pow(0.001, dt);
      u.x += (u.tx - u.x) * k;
      u.y += (u.ty - u.y) * k;
      u.hp += (u.thp - u.hp) * k;
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i];
      f.age += dt;
      if (f.k === 'particle') {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vy += 260 * dt;
      }
      if (f.age >= f.life) this.fx.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.age += dt;
      t.y -= 34 * dt;
      if (t.age >= t.life) this.texts.splice(i, 1);
    }
  }

  _draw() {
    const ctx = this.ctx;
    const W = 1000;
    const H = 560;

    // 天空
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0e2318');
    sky.addColorStop(0.35, '#173a24');
    sky.addColorStop(1, '#0c1c13');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 草地
    const ground = ctx.createLinearGradient(0, TOP - 20, 0, H);
    ground.addColorStop(0, '#2c5c33');
    ground.addColorStop(0.5, '#274f2d');
    ground.addColorStop(1, '#1b3a22');
    ctx.fillStyle = ground;
    ctx.fillRect(0, TOP - 20, W, H - TOP + 20);

    // 车道条纹
    for (let i = 0; i < LANES; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(0, TOP + i * LANE_H, W, LANE_H);
    }

    // 车道分隔线
    for (let i = 0; i <= LANES; i++) {
      ctx.strokeStyle = 'rgba(255,255,255,0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, TOP + i * LANE_H);
      ctx.lineTo(W, TOP + i * LANE_H);
      ctx.stroke();
    }

    // 双方区域着色
    const left = ctx.createLinearGradient(0, 0, 520, 0);
    left.addColorStop(0, 'rgba(89,160,255,0.12)');
    left.addColorStop(1, 'rgba(89,160,255,0)');
    ctx.fillStyle = left;
    ctx.fillRect(0, TOP - 20, 520, H);
    const right = ctx.createLinearGradient(1000, 0, 480, 0);
    right.addColorStop(0, 'rgba(226,86,74,0.10)');
    right.addColorStop(1, 'rgba(226,86,74,0)');
    ctx.fillStyle = right;
    ctx.fillRect(480, TOP - 20, 520, H);

    // 阵营标签
    ctx.font = '700 13px -apple-system, "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(89,160,255,0.8)';
    ctx.fillText('你', PAD_X + 4, TOP - 10);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(226,86,74,0.75)';
    ctx.fillText('对手', PAD_X + INNER - 4, TOP - 10);

    // 中线
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.setLineDash([9, 11]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(500, TOP - 20);
    ctx.lineTo(500, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // 出生线
    ctx.strokeStyle = 'rgba(89,160,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(70, TOP - 20);
    ctx.lineTo(70, H);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226,86,74,0.35)';
    ctx.beginPath();
    ctx.moveTo(930, TOP - 20);
    ctx.lineTo(930, H);
    ctx.stroke();

    // 单位
    const sorted = [...this.units.values()].sort((a, b) => a.y - b.y);
    for (const u of sorted) this._drawUnit(u);

    // 特效
    for (const f of this.fx) this._drawFx(f);

    // 伤害飘字
    for (const t of this.texts) {
      const p = t.age / t.life;
      ctx.globalAlpha = 1 - p;
      ctx.font = '700 15px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillText(t.text, t.x, t.y);
      ctx.globalAlpha = 1;
    }
  }

  _drawUnit(u) {
    const ctx = this.ctx;
    const { sx, sy } = toScreen(u.x, u.y);
    const dead = !u.alive;
    let alpha = 1;
    if (dead) {
      const p = (this.time - u.deadAt) / 0.5;
      if (p >= 1) return;
      alpha = 1 - p;
    }
    const card = this.cardMap.get(u.cardId) || {};
    const color = u.side === 'A' ? '#59a0ff' : '#e2564a';
    const rgb = u.side === 'A' ? '89,160,255' : '226,86,74';

    ctx.save();
    ctx.globalAlpha = alpha;

    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 26, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 队伍光环
    const glow = ctx.createRadialGradient(sx, sy, 6, sx, sy, R + 16);
    glow.addColorStop(0, `rgba(${rgb},0.30)`);
    glow.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, R + 16, 0, Math.PI * 2);
    ctx.fill();

    // 本体
    ctx.beginPath();
    ctx.arc(sx, sy, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(12,24,16,0.9)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();

    // emoji
    ctx.font = '28px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(card.emoji || '🌱', sx, sy + 1);

    // 血条
    const hpw = 54;
    const ratio = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.62)';
    ctx.fillRect(sx - hpw / 2 - 1, sy - R - 15, hpw + 2, 7);
    ctx.fillStyle = ratio > 0.5 ? '#7ed957' : ratio > 0.22 ? '#ffd34e' : '#e2564a';
    ctx.fillRect(sx - hpw / 2, sy - R - 14, hpw * ratio, 5);

    ctx.restore();
  }

  _drawFx(f) {
    const ctx = this.ctx;
    const p = f.age / f.life;
    ctx.save();
    if (f.k === 'proj') {
      const x = f.from.sx + (f.to.sx - f.from.sx) * p;
      const y = f.from.sy + (f.to.sy - f.from.sy) * p;
      ctx.globalAlpha = 1 - p * 0.5;
      ctx.fillStyle = f.color;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.k === 'slash') {
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const mx = (f.from.sx + f.to.sx) / 2;
      const my = (f.from.sy + f.to.sy) / 2;
      ctx.arc(mx, my, 20 + p * 12, -0.9, 0.9);
      ctx.stroke();
    } else if (f.k === 'ring') {
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = f.color;
      ctx.lineWidth = f.big ? 6 : 3;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * p, 0, Math.PI * 2);
      ctx.stroke();
      if (f.big) {
        ctx.globalAlpha = (1 - p) * 0.25;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * p, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (f.k === 'particle') {
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = f.color;
      ctx.fillRect(f.x, f.y, 3, 3);
    }
    ctx.restore();
  }
}

function typeColor(type) {
  switch (type) {
    case 'ice': return '#7ad9ff';
    case 'fire': return '#ff9a3d';
    case 'explosive': return '#ffd34e';
    case 'magic': return '#c98bff';
    default: return '#d7f5c2';
  }
}
