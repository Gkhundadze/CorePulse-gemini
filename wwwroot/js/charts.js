'use strict';

// High-DPI Telemetry Charts: Dual Network Wave, Ping/Jitter Wave, Protocol Donut

export class DualWaveChart {
  constructor(canvas, maxPoints = 48, colorA = '#22d3ee', colorB = '#f472b6') {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.maxPoints = maxPoints;
    this.colorA = colorA;
    this.colorB = colorB;
    this.a = new Array(maxPoints).fill(0);
    this.b = new Array(maxPoints).fill(0);
  }

  push(va, vb = null) {
    this.a.push(va);
    if (this.a.length > this.maxPoints) this.a.shift();
    if (vb !== null) {
      this.b.push(vb);
      if (this.b.length > this.maxPoints) this.b.shift();
    }
    this.draw(vb !== null);
  }

  draw(hasB) {
    const c = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth || 250;
    const h = c.clientHeight || 56;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148,163,184,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      const y = (h / 3) * i;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const maxVal = hasB
      ? Math.max(...this.a, ...this.b, 4096) * 1.18
      : Math.max(...this.a, 80) * 1.15;

    if (hasB) this._wave(ctx, this.b, maxVal, w, h, this.colorB);
    this._wave(ctx, this.a, maxVal, w, h, this.colorA);
    ctx.restore();
  }

  _wave(ctx, arr, maxVal, w, h, stroke) {
    const pad = 5;
    const step = w / (arr.length - 1);
    const pts = arr.map((v, i) => ({
      x: i * step,
      y: h - pad - (Math.min(v, maxVal) / maxVal) * (h - pad * 2)
    }));

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, stroke + '40');
    grad.addColorStop(1, stroke + '00');

    ctx.beginPath();
    ctx.moveTo(pts[0].x, h);
    ctx.lineTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const xc = (pts[i - 1].x + pts[i].x) * 0.5;
      const yc = (pts[i - 1].y + pts[i].y) * 0.5;
      ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.lineTo(last.x, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const xc = (pts[i - 1].x + pts[i].x) * 0.5;
      const yc = (pts[i - 1].y + pts[i].y) * 0.5;
      ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
    }
    ctx.lineTo(last.x, last.y);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.shadowColor = stroke;
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

export function drawProtocolDonut(canvas, slices, lang) {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 180;
  const h = canvas.clientHeight || 180;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * 0.38;
  const total = Math.max(1, (slices || []).reduce((s, x) => s + x.count, 0));

  let angle = -Math.PI * 0.5;
  (slices || []).forEach((sl) => {
    const span = (sl.count / total) * Math.PI * 2;
    if (span <= 0) return;
    ctx.beginPath();
    ctx.arc(cx, cy, r, angle + 0.03, angle + span - 0.03);
    ctx.strokeStyle = sl.color;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.shadowColor = sl.color;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    angle += span;
  });

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 24px "Cascadia Code", Consolas, monospace';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(String(total), cx, cy - 6);
  ctx.font = '600 10px "Segoe UI Variable", sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(lang === 'ka' ? 'კავშირი' : 'LINKS', cx, cy + 14);
  ctx.restore();
}
