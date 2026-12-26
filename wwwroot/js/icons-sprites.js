'use strict';

import * as THREE from 'three';

// High-DPI Procedural Illustrated Icons & Familiar Visual Figures for 3D Medallions + Live 3D Monitor Screen Texture

const iconTextureCache = new Map();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function getMedallionTexture(icon, color = '#38bdf8') {
  const key = `${icon}:${color}`;
  if (iconTextureCache.has(key)) return iconTextureCache.get(key);

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Outer volumetric radial aura
  const aura = ctx.createRadialGradient(cx, cy, 48, cx, cy, 122);
  aura.addColorStop(0, hexRgba(color, 0.36));
  aura.addColorStop(0.65, hexRgba(color, 0.12));
  aura.addColorStop(1, hexRgba(color, 0));
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, size, size);

  // Sleek dark obsidian glass badge disc
  const discGrad = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, 86);
  discGrad.addColorStop(0, '#162547');
  discGrad.addColorStop(0.65, '#0b1429');
  discGrad.addColorStop(1, '#050914');

  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.fillStyle = discGrad;
  ctx.fill();

  // Outer luminous neon ring
  ctx.lineWidth = 6;
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Glass top reflection crescent
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.clip();
  const shine = ctx.createLinearGradient(0, 38, 0, 120);
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shine;
  ctx.beginPath();
  ctx.ellipse(cx, 66, 70, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Draw familiar, colorful, human-friendly illustrated icon in center
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  drawFamiliarIcon(ctx, icon, color);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  iconTextureCache.set(key, tex);
  return tex;
}

function drawFamiliarIcon(ctx, icon, color) {
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (icon) {
    case 'globe': {
      // Glowing stylized Browser World Globe
      const g = ctx.createRadialGradient(-12, -14, 6, 0, 0, 44);
      g.addColorStop(0, '#7dd3fc');
      g.addColorStop(0.6, '#0284c7');
      g.addColorStop(1, '#0c4a6e');
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#e0f2fe';
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(224,242,254,0.85)';
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 41, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-41, 0); ctx.lineTo(41, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-34, -20); ctx.quadraticCurveTo(0, -10, 34, -20); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-34, 20); ctx.quadraticCurveTo(0, 10, 34, 20); ctx.stroke();
      break;
    }
    case 'gamepad': {
      // Iconic glowing Game Controller
      const g = ctx.createLinearGradient(-46, -24, 46, 30);
      g.addColorStop(0, '#fb7185');
      g.addColorStop(1, '#be123c');
      ctx.fillStyle = g;
      roundRect(ctx, -46, -24, 92, 48, 22);
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#ffe4e6';
      ctx.stroke();
      // D-pad
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5.5;
      ctx.beginPath(); ctx.moveTo(-29, 0); ctx.lineTo(-11, 0); ctx.moveTo(-20, -9); ctx.lineTo(-20, 9); ctx.stroke();
      // Action buttons
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(20, -8, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#67e8f9'; ctx.beginPath(); ctx.arc(31, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#86efac'; ctx.beginPath(); ctx.arc(20, 9, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f9a8d4'; ctx.beginPath(); ctx.arc(9, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'chat': {
      // Familiar glowing Chat / Voice Bubble
      const g = ctx.createLinearGradient(-40, -34, 40, 34);
      g.addColorStop(0, '#d8b4fe');
      g.addColorStop(1, '#7e22ce');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -4, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-22, 24);
      ctx.lineTo(-34, 42);
      ctx.lineTo(-4, 30);
      ctx.closePath();
      ctx.fill();
      // Typing / voice dots
      ctx.fillStyle = '#ffffff';
      for (const dx of [-15, 0, 15]) {
        ctx.beginPath(); ctx.arc(dx, -4, 5.5, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'code': {
      // Modern Dev / AI Terminal Screen
      const g = ctx.createLinearGradient(-42, -32, 42, 32);
      g.addColorStop(0, '#34d399');
      g.addColorStop(1, '#047857');
      roundRect(ctx, -44, -32, 88, 64, 12);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#d1fae5';
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-14, -14); ctx.lineTo(-28, 0); ctx.lineTo(-14, 14);
      ctx.moveTo(14, -14); ctx.lineTo(28, 0); ctx.lineTo(14, 14);
      ctx.moveTo(5, -16); ctx.lineTo(-5, 16);
      ctx.stroke();
      break;
    }
    case 'play': {
      // Video / Music Play Screen
      const g = ctx.createLinearGradient(-44, -30, 44, 30);
      g.addColorStop(0, '#fbbf24');
      g.addColorStop(1, '#d97706');
      roundRect(ctx, -44, -30, 88, 60, 14);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#fef3c7';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-10, -16);
      ctx.lineTo(20, 0);
      ctx.lineTo(-10, 16);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shield': {
      // Gleaming VPN / Antivirus Shield
      const g = ctx.createLinearGradient(0, -44, 0, 44);
      g.addColorStop(0, '#5eead4');
      g.addColorStop(1, '#0f766e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -42);
      ctx.lineTo(36, -24);
      ctx.lineTo(30, 14);
      ctx.quadraticCurveTo(0, 44, 0, 44);
      ctx.quadraticCurveTo(0, 44, -30, 14);
      ctx.lineTo(-36, -24);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#ccfbf1';
      ctx.stroke();
      // Checkmark
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-14, 2); ctx.lineTo(-3, 14); ctx.lineTo(17, -12);
      ctx.stroke();
      break;
    }
    case 'windows': {
      // Crisp 4-pane luminous Windows cube emblem
      const g = ctx.createLinearGradient(-34, -34, 34, 34);
      g.addColorStop(0, '#93c5fd');
      g.addColorStop(1, '#2563eb');
      ctx.fillStyle = g;
      const gap = 4;
      const s = 30;
      roundRect(ctx, -s - gap, -s - gap, s, s, 5); ctx.fill();
      roundRect(ctx, gap, -s - gap, s, s, 5); ctx.fill();
      roundRect(ctx, -s - gap, gap, s, s, 5); ctx.fill();
      roundRect(ctx, gap, gap, s, s, 5); ctx.fill();
      break;
    }
    case 'cloud': {
      // Glowing Cloud & Download Arrow
      const g = ctx.createLinearGradient(0, -30, 0, 30);
      g.addColorStop(0, '#67e8f9');
      g.addColorStop(1, '#0284c7');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(-18, 6, 20, 0, Math.PI * 2);
      ctx.arc(4, -8, 25, 0, Math.PI * 2);
      ctx.arc(24, 6, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-18, 8, 42, 18);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(2, -4); ctx.lineTo(2, 22);
      ctx.moveTo(-8, 12); ctx.lineTo(2, 23); ctx.lineTo(12, 12);
      ctx.stroke();
      break;
    }
    default: {
      // Glowing 3D App Cube
      const g = ctx.createLinearGradient(-34, -34, 34, 34);
      g.addColorStop(0, '#a5b4fc');
      g.addColorStop(1, '#4f46e5');
      roundRect(ctx, -34, -34, 68, 68, 16);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#e0e7ff';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

export function createLabelSprite(title, sub, color = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.userData = { canvas: c, tex, lastText: '' };
  updateLabelSprite(sprite, title, sub, color);
  return sprite;
}

export function updateLabelSprite(sprite, title, sub, color = '#38bdf8') {
  const sig = `${title}|${sub}|${color}`;
  if (sprite.userData.lastText === sig) return;
  sprite.userData.lastText = sig;

  const c = sprite.userData.canvas;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.font = '800 32px "Segoe UI Variable", "Segoe UI", "Noto Sans Georgian", sans-serif';
  const w1 = ctx.measureText(title).width;
  ctx.font = '700 24px "Cascadia Code", Consolas, monospace';
  const w2 = ctx.measureText(sub).width;
  const boxW = Math.min(488, Math.max(w1, w2) + 54);
  const boxH = 98;
  const bx = (c.width - boxW) * 0.5;
  const by = (c.height - boxH) * 0.5;

  roundRect(ctx, bx, by, boxW, boxH, 24);
  ctx.fillStyle = 'rgba(5, 10, 22, 0.86)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = hexRgba(color, 0.55);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 30px "Segoe UI Variable", "Segoe UI", "Noto Sans Georgian", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(title.length > 22 ? title.slice(0, 20) + '…' : title, c.width * 0.5, by + 35);

  ctx.font = '700 23px "Cascadia Code", Consolas, monospace';
  ctx.fillStyle = color;
  ctx.fillText(sub, c.width * 0.5, by + 70);

  sprite.userData.tex.needsUpdate = true;
}

// Dynamic Live Monitor Screen rendered directly ONTO the 3D Ultrawide Curved Monitor!
export class LiveMonitorScreen {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.wave = new Array(44).fill(0.15);
  }

  update(time, metrics) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#07142b');
    bg.addColorStop(1, '#030814');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle scanline grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 24; y < h; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let x = 32; x < w; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }

    // Header
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 18px "Cascadia Code", Consolas, monospace';
    ctx.fillText('COREPULSE // LIVE OS', 22, 32);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(`PING ${metrics.pingMs}ms`, w - 22, 32);
    ctx.textAlign = 'left';

    // Animated live ECG/traffic oscilloscope wave
    const energy = Math.min(1, 0.14 + (metrics.cpu / 100) * 0.55 + metrics.netNorm * 0.65);
    const waveY = 122;
    ctx.beginPath();
    for (let i = 0; i < 44; i++) {
      const px = 20 + (i / 43) * (w - 40);
      const v = Math.sin(time * 7.5 + i * 0.55) * Math.cos(time * 2.1 + i * 0.25) * energy * 42;
      const py = waveY - v;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Secondary outbound wave
    ctx.beginPath();
    for (let i = 0; i < 44; i++) {
      const px = 20 + (i / 43) * (w - 40);
      const v = Math.cos(time * 6.0 + i * 0.48) * energy * 24;
      const py = waveY + 14 - v;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Bottom live bars (CPU, RAM, GPU)
    const bars = [
      { label: 'CPU', val: Math.round(metrics.cpu), color: '#818cf8' },
      { label: 'RAM', val: Math.round(metrics.ram), color: '#a855f7' },
      { label: 'GPU', val: Math.round(metrics.gpu), color: '#f43f5e' }
    ];
    bars.forEach((b, idx) => {
      const bx = 22 + idx * 160;
      const by = 200;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 15px "Cascadia Code", Consolas, monospace';
      ctx.fillText(`${b.label} ${b.val}%`, bx, by - 8);
      roundRect(ctx, bx, by, 142, 14, 7);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.fill();
      roundRect(ctx, bx, by, Math.max(10, (142 * b.val) / 100), 14, 7);
      ctx.fillStyle = b.color;
      ctx.fill();
    });

    this.texture.needsUpdate = true;
  }
}

export function hexRgba(hex, a) {
  if (!hex || hex[0] !== '#') return `rgba(56,189,248,${a})`;
  const h = hex.length === 4 ? '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3] : hex;
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
