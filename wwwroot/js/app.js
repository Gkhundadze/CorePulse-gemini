'use strict';

import { I18N } from './i18n.js';
import { CorePulse3DScene } from './scene-3d.js';
import { DualWaveChart, drawProtocolDonut } from './charts.js';

const qs = (s) => document.querySelector(s);
const qsa = (s) => Array.from(document.querySelectorAll(s));

const state = {
  lang: 'ka',
  view: 'unified', // 'unified' | 'pc' | 'globe' | 'analytics'
  theme: 'studio', // 'studio' | 'neural' | 'holo'
  mode: 'live',
  filter: 'all',
  zen: false,
  selected: null,
  latest: null
};

// Native C# WebView2 IPC bridge helper
function sendNative(payload) {
  try {
    if (window.chrome && window.chrome.webview) {
      window.chrome.webview.postMessage(payload);
    }
  } catch { }
}

const netChart = new DualWaveChart(qs('#netSparkline'), 48, '#22d3ee', '#f472b6');
const pingChart = new DualWaveChart(qs('#pingSparkline'), 48, '#34d399', '#fbbf24');
const tooltipEl = qs('#canvasTooltip');

const scene3d = new CorePulse3DScene(qs('#stage3d'), {
  onHover: (hit, mx, my) => renderTooltip(hit, mx, my),
  onSelect: (sel) => {
    state.selected = sel;
    renderInspector();
    renderProcessList();
  },
  onRequestView: (targetView) => switchView(targetView)
});

// Formatting helpers
function fmtSpeed(bps) {
  const v = Number(bps) || 0;
  if (v >= 1048576) return `${(v / 1048576).toFixed(2)} MB/s`;
  if (v >= 1024) return `${(v / 1024).toFixed(1)} KB/s`;
  return `${Math.round(v)} B/s`;
}

function fmtBytes(b) {
  const v = Number(b) || 0;
  if (v >= 1073741824) return `${(v / 1073741824).toFixed(2)} GB`;
  if (v >= 1048576) return `${(v / 1048576).toFixed(1)} MB`;
  if (v >= 1024) return `${(v / 1024).toFixed(0)} KB`;
  return `${Math.round(v)} B`;
}

function fmtRam(mb) {
  const v = Number(mb) || 0;
  return v >= 1024 ? `${(v / 1024).toFixed(2)} GB` : `${Math.round(v)} MB`;
}

function fmtUptime(sec) {
  const s = Math.floor(sec || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return state.lang === 'ka' ? `${h} სთ ${m} წთ` : `${h}h ${m}m`;
}

function fmtClock(ts) {
  return new Date(ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function t(key) {
  const dict = I18N[state.lang] || I18N.ka;
  return dict[key] !== undefined ? dict[key] : key;
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(msg) {
  const el = qs('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

function applyTranslations() {
  document.documentElement.lang = state.lang;
  qsa('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (typeof t(k) === 'string') el.textContent = t(k);
  });
  qs('#btnLang').textContent = state.lang === 'ka' ? 'ქარ' : 'ENG';
  qs('#btnAdmin').title = t('unlockAdminTitle');
  scene3d.setLang(state.lang);
  if (state.latest) renderAll(state.latest);
}

// Receive 1Hz Live Telemetry from Native C# Host
if (window.chrome && window.chrome.webview) {
  window.chrome.webview.addEventListener('message', (evt) => {
    const data = typeof evt.data === 'string' ? JSON.parse(evt.data) : evt.data;
    if (!data || !data.system) return;
    state.latest = data;
    scene3d.updateTelemetry(data);
    renderAll(data);
  });
}

function renderAll(d) {
  // Mode & Admin ETW badge
  const badge = qs('#liveBadge');
  badge.classList.toggle('demo', d.mode === 'demo');
  badge.classList.toggle('live', d.mode !== 'demo');
  qs('#liveBadgeText').textContent = d.mode === 'demo' ? t('badgeDemo') : (d.etwActive ? t('badgeLiveEtw') : t('badgeLive'));

  qs('#btnAdmin').classList.toggle('hidden', d.isAdmin || d.mode === 'demo');

  // Monitor button indicator
  if (d.monitors && d.monitors.length > 0) {
    qs('#btnMonitor').textContent = `🖥️ ${d.currentMonitorIndex + 1}/${d.monitors.length}`;
  }
  qs('#btnAutostart').textContent = d.autoStartEnabled ? t('autostartOn') : t('autostartOff');

  renderTicker(d);
  renderLeftVitals(d);
  renderFeed(d);
  renderProcessList();
  renderConnectionsList(d);
  renderSecurityTab(d);
  if (state.selected) renderInspector();
  if (state.view === 'analytics') renderAnalytics(d);
}

function renderTicker(d) {
  const dict = I18N[state.lang];
  const top = (d.processes && d.processes[0]) ? d.processes[0].title : 'Windows';
  const rx = fmtSpeed(d.network.rxBytesPerSec);
  const ping = Math.round(d.ping ? d.ping.latencyMs : 0);
  const cpu = Math.round(d.system.cpuPct);
  const dot = qs('#tickerDot');

  if (cpu >= 65) {
    dot.style.background = '#fb7185';
    dot.style.boxShadow = '0 0 10px #fb7185';
    qs('#tickerText').textContent = dict.tickerBusy(cpu, top, rx, ping);
  } else {
    dot.style.background = '#34d399';
    dot.style.boxShadow = '0 0 10px #34d399';
    qs('#tickerText').textContent = dict.tickerCalm(d.system.processCount || d.processes.length, top, rx, ping);
  }
}

function renderLeftVitals(d) {
  // Network & Ping
  const nic = (d.network.nics && d.network.nics[0]) ? d.network.nics[0].name : 'Network';
  qs('#nicNameBadge').textContent = nic;
  qs('#valRxSpeed').textContent = fmtSpeed(d.network.rxBytesPerSec);
  qs('#valTxSpeed').textContent = fmtSpeed(d.network.txBytesPerSec);
  qs('#valRxPkts').textContent = `${d.network.rxPacketsPerSec} pkt/s`;
  qs('#valTxPkts').textContent = `${d.network.txPacketsPerSec} pkt/s`;
  qs('#valSessionTotal').textContent = `↓ ${fmtBytes(d.network.sessionRxBytes)} · ↑ ${fmtBytes(d.network.sessionTxBytes)}`;
  netChart.push(d.network.rxBytesPerSec, d.network.txBytesPerSec);

  if (d.ping) {
    qs('#valPingMs').textContent = `${Math.round(d.ping.latencyMs)} ms`;
    qs('#valPingJitter').textContent = `±${d.ping.jitterMs}ms`;
    const qMap = { excellent: ['pingExc', ''], good: ['pingGood', ''], fair: ['pingFair', 'warn'], poor: ['pingPoor', 'bad'], offline: ['pingOff', 'bad'] };
    const [qKey, qCls] = qMap[d.ping.quality] || ['pingGood', ''];
    const pBadge = qs('#valPingQuality');
    pBadge.textContent = t(qKey);
    pBadge.className = 'ping-badge ' + qCls;
    qs('#pingDot').style.background = qCls === 'bad' ? '#f43f5e' : (qCls === 'warn' ? '#fbbf24' : '#34d399');
    pingChart.push(d.ping.latencyMs);
  }

  // CPU + Mini Core Bars
  const cpu = Math.round(d.system.cpuPct);
  qs('#valCpuPct').textContent = `${cpu}%`;
  qs('#barCpu').style.width = `${Math.min(100, cpu)}%`;
  const cpuExtras = [];
  if (d.system.cpuTempC) cpuExtras.push(`${Math.round(d.system.cpuTempC)}°C`);
  if (d.system.cpuClockGhz) cpuExtras.push(`${d.system.cpuClockGhz} GHz`);
  if (d.system.cpuPowerW) cpuExtras.push(`${Math.round(d.system.cpuPowerW)}W`);
  qs('#valCpuExtra').textContent = cpuExtras.length ? cpuExtras.join(' · ') : (d.host.cpuModel || `${d.host.cpuCores} Cores`);

  const cpuTag = qs('#tagCpuState');
  cpuTag.className = 'status-tag' + (cpu >= 75 ? ' hot' : (cpu >= 45 ? ' warn' : ''));
  cpuTag.textContent = cpu >= 75 ? t('stateHeavy') : (cpu >= 45 ? t('stateActive') : t('stateCalm'));

  const coresEl = qs('#coreMiniBars');
  const loads = (d.system.coreLoads || []).slice(0, 24);
  if (coresEl.children.length !== loads.length) {
    coresEl.innerHTML = loads.map(() => '<div class="core-mini"></div>').join('');
  }
  loads.forEach((lv, i) => {
    const bar = coresEl.children[i];
    if (bar) bar.style.height = `${Math.max(12, lv)}%`;
  });

  // RAM
  qs('#valRamPct').textContent = `${d.system.ramPct}%`;
  qs('#barRam').style.width = `${Math.min(100, d.system.ramPct)}%`;
  qs('#valRamDetail').textContent = `${d.system.ramUsedGB} / ${d.system.ramTotalGB} GB`;
  qs('#valProcCount').textContent = `${d.system.processCount} proc`;

  // GPU
  const gpu = d.system.gpu;
  const gpuCard = qs('#gpuCard');
  if (gpu) {
    gpuCard.classList.remove('hidden');
    qs('#valGpuPct').textContent = `${Math.round(gpu.utilPct)}%`;
    qs('#barGpu').style.width = `${Math.min(100, gpu.utilPct)}%`;
    qs('#valGpuName').textContent = gpu.name.replace('NVIDIA GeForce ', '');
    qs('#valGpuTemp').textContent = `${Math.round(gpu.tempC)}°C · ${(gpu.memUsedMB / 1024).toFixed(1)}G · ${Math.round(gpu.powerW)}W`;
  } else {
    gpuCard.classList.add('hidden');
  }

  // Disk & Battery
  qs('#valDiskIo').textContent = `R ${fmtSpeed(d.system.diskReadPerSec)} · W ${fmtSpeed(d.system.diskWritePerSec)}`;
  qs('#drivesList').innerHTML = (d.system.drives || []).map((dr) => `
    <div class="drive-row">
      <div class="drive-row-top">
        <strong>${esc(dr.name)} ${dr.label ? `<span style="color:#64748b;font-weight:400">${esc(dr.label)}</span>` : ''}</strong>
        <span class="mono">${dr.freeGB} GB free / ${dr.totalGB} GB</span>
      </div>
      <div class="drive-bar-track">
        <div class="drive-bar-fill ${dr.usedPct >= 85 ? 'high' : ''}" style="width:${Math.min(100, dr.usedPct)}%"></div>
      </div>
    </div>
  `).join('');

  const bat = d.system.battery;
  const batRow = qs('#batteryRow');
  if (bat && bat.present) {
    batRow.classList.remove('hidden');
    const stText = bat.charging ? t('batteryCharging') : (bat.pluggedIn ? t('batteryPlugged') : t('batteryOnBat'));
    const wPart = bat.powerW ? ` · ${bat.powerW}W` : '';
    qs('#valBatteryLabel').textContent = `${bat.pluggedIn ? '⚡' : '🔋'} ${stText}${wPart}`;
    qs('#valBatteryPct').textContent = `${bat.percent}%`;
  } else {
    batRow.classList.add('hidden');
  }
}

function renderFeed(d) {
  const el = qs('#feedList');
  const sc = el.scrollTop;
  el.innerHTML = (d.events || []).slice(0, 20).map((ev) => `
    <div class="feed-item ${ev.type || 'inbound'}">
      <div class="feed-text">${esc(state.lang === 'ka' ? ev.ka : ev.en)}</div>
      <div class="feed-time mono">${fmtClock(ev.ts)}</div>
    </div>
  `).join('');
  el.scrollTop = sc;
}

function renderProcessList() {
  const d = state.latest;
  if (!d) return;
  const el = qs('#procList');
  const sc = el.scrollTop;
  const selId = state.selected && state.selected.kind === 'process' ? state.selected.id : null;

  el.innerHTML = (d.processes || []).slice(0, 20).map((p) => {
    const cat = state.lang === 'ka' ? p.catKa : p.catEn;
    const net = (p.rxBytesPerSec + p.txBytesPerSec) > 0
      ? `↓ ${fmtSpeed(p.rxBytesPerSec)}`
      : (p.connCount > 0 ? `${p.connCount} links` : 'Local');
    return `
      <div class="proc-row ${selId === p.id ? 'selected' : ''}" data-proc-id="${esc(p.id)}">
        <div class="proc-left">
          <span class="proc-swatch" style="background:${p.color};box-shadow:0 0 8px ${p.color}"></span>
          <div class="proc-meta">
            <span class="proc-name">${esc(p.title)}</span>
            <span class="proc-cat">${esc(cat)}</span>
          </div>
        </div>
        <div class="proc-right">
          <span class="proc-net mono">${net}</span>
          <span class="proc-res mono">CPU ${p.cpuPct.toFixed(1)}% · ${fmtRam(p.ramMB)}</span>
        </div>
      </div>
    `;
  }).join('');
  el.scrollTop = sc;
}

function renderConnectionsList(d) {
  const el = qs('#connList');
  const sc = el.scrollTop;
  const conns = d.connections || [];
  if (conns.length === 0) {
    el.innerHTML = `<div class="beginner-tip">${esc(t('noConns'))}</div>`;
    return;
  }
  el.innerHTML = conns.slice(0, 38).map((c) => `
    <div class="conn-row" data-proc-id="${esc(c.processKey)}">
      <div class="conn-top">
        <span class="conn-app">${esc(c.flag || '🌐')} ${esc(c.processTitle)}</span>
        <span class="conn-proto ${c.encrypted ? 'enc' : ''} mono">${c.encrypted ? '🔒 ' : ''}${esc(c.portProto)}</span>
      </div>
      <div class="conn-dest">
        <span class="truncate">${esc(c.remoteLabel)}${c.city ? ' · ' + esc(c.city) : ''} (${esc(c.remoteIp)}:${c.remotePort})</span>
        <span class="mono">${esc(c.proto)}</span>
      </div>
    </div>
  `).join('');
  el.scrollTop = sc;
}

function renderSecurityTab(d) {
  if (!d.security) return;
  qs('#valSecScore').textContent = d.security.score;
  qs('#valSecEnc').textContent = `🔒 ${d.security.encryptedCount}`;
  qs('#valSecUnenc').textContent = `⚠️ ${d.security.unencryptedCount}`;

  const el = qs('#secAlertsList');
  const alerts = d.security.alerts || [];
  if (alerts.length === 0) {
    el.innerHTML = `<div class="sec-alert info">${esc(t('secAllGood'))}</div>`;
  } else {
    el.innerHTML = alerts.map((a) => `
      <div class="sec-alert ${a.severity === 'info' ? 'info' : ''}" data-proc-id="${esc(a.processId)}">
        <div>${esc(state.lang === 'ka' ? a.ka : a.en)}</div>
      </div>
    `).join('');
  }
}

function renderInspector() {
  const card = qs('#inspectorCard');
  const sel = state.selected;
  const d = state.latest;
  if (!sel || !d) { card.classList.add('hidden'); return; }

  card.classList.remove('hidden');
  const dot = qs('#inspDot');
  const actionsEl = qs('#inspActions');
  const linksWrap = qs('#inspLinksWrap');

  if (sel.kind === 'pc') {
    dot.style.background = '#22d3ee';
    qs('#inspTitle').textContent = d.host.hostname || t('pcOverviewTitle');
    qs('#inspSub').textContent = `${d.host.cpuCores} Cores · ${d.host.osVersion}`;
    qs('#inspDesc').textContent = t('pcOverviewDesc');
    qs('#inspGrid').innerHTML = `
      <div class="insp-stat"><span>${t('statCpu')}</span><strong class="mono">${Math.round(d.system.cpuPct)}% ${d.system.cpuTempC ? '· ' + Math.round(d.system.cpuTempC) + '°C' : ''}</strong></div>
      <div class="insp-stat"><span>${t('statRam')}</span><strong class="mono">${d.system.ramUsedGB}/${d.system.ramTotalGB} GB</strong></div>
      <div class="insp-stat"><span>${t('statUptime')}</span><strong class="mono">${fmtUptime(d.host.uptimeSec)}</strong></div>
      <div class="insp-stat"><span>${t('statGpu')}</span><strong class="mono">${d.system.gpu ? `${Math.round(d.system.gpu.tempC)}°C · ${Math.round(d.system.gpu.powerW)}W` : '—'}</strong></div>
    `;
    actionsEl.classList.add('hidden');
    linksWrap.classList.add('hidden');
    return;
  }

  if (sel.kind === 'process') {
    const p = (d.processes || []).find((x) => x.id === sel.id) || sel.data;
    if (!p) { card.classList.add('hidden'); return; }
    dot.style.background = p.color;
    qs('#inspTitle').textContent = p.title;
    qs('#inspSub').textContent = `${state.lang === 'ka' ? p.catKa : p.catEn} · ${p.instances} ${t('statInstances')}`;
    qs('#inspDesc').textContent = state.lang === 'ka' ? p.descKa : p.descEn;
    qs('#inspGrid').innerHTML = `
      <div class="insp-stat"><span>${t('statCpu')}</span><strong class="mono">${p.cpuPct.toFixed(1)}%</strong></div>
      <div class="insp-stat"><span>${t('statRam')}</span><strong class="mono">${fmtRam(p.ramMB)}</strong></div>
      <div class="insp-stat"><span>${t('statRx')} / ${t('statTx')}</span><strong class="mono" style="color:#67e8f9">${fmtSpeed(p.rxBytesPerSec)}</strong></div>
      <div class="insp-stat"><span>${t('statSession')}</span><strong class="mono">${fmtBytes(p.sessionRxBytes + p.sessionTxBytes)}</strong></div>
    `;

    // Native Desktop Action Buttons (Open Folder + End Process)
    actionsEl.classList.remove('hidden');
    actionsEl.innerHTML = `
      ${p.exePath ? `<button class="act-btn" id="btnInspFolder">${esc(t('btnOpenFolder'))}</button>` : ''}
      ${p.category !== 'system' && p.id !== 'corepulse' ? `<button class="act-btn danger" id="btnInspKill">${esc(t('btnKillProc'))}</button>` : ''}
    `;
    const btnFolder = qs('#btnInspFolder');
    if (btnFolder) btnFolder.onclick = () => sendNative({ action: 'openFileLocation', path: p.exePath });
    const btnKill = qs('#btnInspKill');
    if (btnKill) btnKill.onclick = () => {
      if (confirm(I18N[state.lang].confirmKill(p.title))) {
        sendNative({ action: 'killProcess', name: p.name });
        showToast(`${p.title} terminated`);
      }
    };

    linksWrap.classList.remove('hidden');
    const links = p.connections || [];
    qs('#inspLinks').innerHTML = links.length
      ? links.slice(0, 12).map((c) => `
        <div class="insp-link-row" data-copy-ip="${esc(c.remoteIp)}" title="${esc(state.lang === 'ka' ? c.portKa : c.portEn)}">
          <span class="insp-link-host">${esc(c.flag || '🌐')} ${esc(c.remoteLabel)} <span style="color:#64748b">:${c.remotePort}</span></span>
          <span class="insp-link-proto mono">${c.encrypted ? '🔒 ' : ''}${esc(c.portProto)}</span>
        </div>
      `).join('')
      : `<div class="insp-link-row"><span style="color:#94a3b8">${esc(t('noConns'))}</span></div>`;
    return;
  }

  if (sel.kind === 'remote') {
    const r = (d.remotes || []).find((x) => x.id === sel.id) || sel.data;
    if (!r) { card.classList.add('hidden'); return; }
    dot.style.background = r.color;
    qs('#inspTitle').textContent = `${r.flag || '🌐'} ${r.label}`;
    qs('#inspSub').textContent = r.city ? `${r.city}, ${r.country}` : t('remotePortal');
    qs('#inspDesc').textContent = state.lang === 'ka' ? r.ka : r.en;
    qs('#inspGrid').innerHTML = `
      <div class="insp-stat"><span>${t('statConns')}</span><strong class="mono">${r.connections}</strong></div>
      <div class="insp-stat"><span>${t('statRx')}</span><strong class="mono" style="color:#67e8f9">${fmtSpeed(r.rxBytesPerSec)}</strong></div>
      <div class="insp-stat"><span>${t('statTx')}</span><strong class="mono" style="color:#f9a8d4">${fmtSpeed(r.txBytesPerSec)}</strong></div>
      <div class="insp-stat"><span>Protocols</span><strong class="mono">${esc((r.protocols || []).join(', '))}</strong></div>
    `;
    actionsEl.classList.add('hidden');
    linksWrap.classList.add('hidden');
  }
}

function renderAnalytics(d) {
  // 1. Live Per-Core CPU Heatmap
  const loads = d.system.coreLoads || [];
  qs('#anCpuSummary').textContent = `Total ${Math.round(d.system.cpuPct)}% · ${loads.length} Cores${d.system.cpuClockGhz ? ' · ' + d.system.cpuClockGhz + ' GHz' : ''}`;
  qs('#anCoresGrid').innerHTML = loads.map((lv, idx) => {
    const col = lv > 75 ? '#f43f5e' : (lv > 45 ? '#fbbf24' : '#22d3ee');
    return `
      <div class="core-tile">
        <div class="core-tile-top"><span>C${idx}</span><strong class="mono">${lv}%</strong></div>
        <div class="core-bar-bg"><div class="core-bar-fg" style="width:${lv}%;background:${col}"></div></div>
      </div>
    `;
  }).join('');

  // 2. Protocol Breakdown Donut
  drawProtocolDonut(qs('#protoDonut'), d.protocolBreakdown || [], state.lang);
  qs('#protoLegend').innerHTML = (d.protocolBreakdown || []).map((sl) => `
    <div class="d-leg-row">
      <div class="d-leg-left">
        <span class="d-leg-dot" style="background:${sl.color}"></span>
        <span class="truncate">${esc(state.lang === 'ka' ? sl.ka : sl.en)}</span>
      </div>
      <strong class="mono">${sl.pct}%</strong>
    </div>
  `).join('');

  // 3. Session GB Leaderboard
  const leaders = d.sessionLeaders || [];
  qs('#anSessionSum').textContent = `↓ ${fmtBytes(d.network.sessionRxBytes)} · ↑ ${fmtBytes(d.network.sessionTxBytes)}`;
  if (leaders.length === 0) {
    qs('#anLeadersList').innerHTML = `<div class="beginner-tip">${esc(t('anNoSession'))}</div>`;
  } else {
    const maxTot = Math.max(1, leaders[0].totalBytes);
    qs('#anLeadersList').innerHTML = leaders.map((l) => {
      const pct = Math.max(4, Math.round((l.totalBytes / maxTot) * 100));
      return `
        <div class="leader-row">
          <div class="leader-top">
            <strong>${esc(l.title)}</strong>
            <span class="mono" style="color:#67e8f9">↓ ${fmtBytes(l.rxBytes)} · ↑ ${fmtBytes(l.txBytes)}</span>
          </div>
          <div class="leader-bar-bg"><div class="leader-bar-fg" style="width:${pct}%;background:${l.color}"></div></div>
        </div>
      `;
    }).join('');
  }

  // 4. Ping & Hardware Thermal/Power Matrix
  if (d.ping) qs('#anPingSummary').textContent = `${Math.round(d.ping.latencyMs)} ms · ±${d.ping.jitterMs} ms · Loss ${d.ping.packetLossPct}%`;
  qs('#anHwMatrix').innerHTML = `
    <div class="insp-stat"><span>CPU Temp / Power</span><strong class="mono">${d.system.cpuTempC ? d.system.cpuTempC + '°C' : 'Admin ETW'} ${d.system.cpuPowerW ? '· ' + d.system.cpuPowerW + 'W' : ''}</strong></div>
    <div class="insp-stat"><span>GPU Temp / Power</span><strong class="mono">${d.system.gpu ? d.system.gpu.tempC + '°C · ' + d.system.gpu.powerW + 'W' : '—'}</strong></div>
    <div class="insp-stat"><span>SSD Temp</span><strong class="mono">${d.system.ssdTempC ? d.system.ssdTempC + '°C' : '—'}</strong></div>
    <div class="insp-stat"><span>Threads / Uptime</span><strong class="mono">${d.system.threadCount} · ${fmtUptime(d.host.uptimeSec)}</strong></div>
  `;
}

function renderTooltip(hit, mx, my) {
  if (!hit || state.view === 'analytics') { tooltipEl.classList.add('hidden'); return; }
  let html = '';
  if (hit.kind === 'pc' && state.latest) {
    const d = state.latest;
    html = `
      <div class="tt-head"><span class="tt-dot" style="background:#22d3ee"></span><span class="tt-title">${esc(d.host.hostname || t('pcOverviewTitle'))}</span></div>
      <div class="tt-cat">${d.host.cpuCores} Cores · ${d.host.osVersion}</div>
      <div class="tt-desc">${esc(t('pcOverviewDesc'))}</div>
      <div class="tt-metrics">
        <span class="tt-pill">CPU ${Math.round(d.system.cpuPct)}%</span>
        <span class="tt-pill">RAM ${d.system.ramPct}%</span>
        <span class="tt-pill">Ping ${d.ping ? Math.round(d.ping.latencyMs) : 0}ms</span>
      </div>
      <div class="tt-hint">${esc(t('clickDetails'))}</div>
    `;
  } else if (hit.kind === 'process') {
    const p = hit.data;
    html = `
      <div class="tt-head"><span class="tt-dot" style="background:${p.color}"></span><span class="tt-title">${esc(p.title)}</span></div>
      <div class="tt-cat">${esc(state.lang === 'ka' ? p.catKa : p.catEn)}</div>
      <div class="tt-desc">${esc(state.lang === 'ka' ? p.descKa : p.descEn)}</div>
      <div class="tt-metrics">
        <span class="tt-pill">CPU ${p.cpuPct.toFixed(1)}%</span>
        <span class="tt-pill">RAM ${fmtRam(p.ramMB)}</span>
        <span class="tt-pill">↓ ${fmtSpeed(p.rxBytesPerSec)}</span>
      </div>
      <div class="tt-hint">${esc(t('clickDetails'))}</div>
    `;
  } else if (hit.kind === 'earth' || hit.kind === 'home_beacon') {
    const isHome = hit.kind === 'home_beacon';
    html = `
      <div class="tt-head"><span class="tt-dot" style="background:${isHome ? '#fbbf24' : '#38bdf8'}"></span><span class="tt-title">${esc(isHome ? '🇬🇪 თბილისი · MY PC' : t('earthTitle'))}</span></div>
      <div class="tt-desc">${esc(isHome ? t('pcOverviewDesc') : t('earthDesc'))}</div>
      <div class="tt-hint">${esc(isHome ? t('clickDetails') : t('earthClickHint'))}</div>
    `;
  } else if (hit.kind === 'remote') {
    const r = hit.data;
    html = `
      <div class="tt-head"><span class="tt-dot" style="background:${r.color}"></span><span class="tt-title">${esc(r.flag || '🌐')} ${esc(r.label)}</span></div>
      <div class="tt-cat">${esc(r.city ? `${r.city}, ${r.country}` : t('remotePortal'))}</div>
      <div class="tt-desc">${esc(state.lang === 'ka' ? r.ka : r.en)}</div>
      <div class="tt-metrics">
        <span class="tt-pill">${r.connections} links</span>
        <span class="tt-pill">↓ ${fmtSpeed(r.rxBytesPerSec)}</span>
        <span class="tt-pill">↑ ${fmtSpeed(r.txBytesPerSec)}</span>
      </div>
      <div class="tt-hint">${esc(t('clickDetails'))}</div>
    `;
  }

  tooltipEl.innerHTML = html;
  tooltipEl.classList.remove('hidden');
  const tw = tooltipEl.offsetWidth || 270;
  const th = tooltipEl.offsetHeight || 120;
  let left = mx + 18;
  let top = my - 14;
  if (left + tw > window.innerWidth - 14) left = mx - tw - 18;
  if (top + th > window.innerHeight - 14) top = window.innerHeight - th - 14;
  if (top < 70) top = 70;
  tooltipEl.style.left = `${left}px`;
  tooltipEl.style.top = `${top}px`;
}

// View Switcher (3D Computer / 3D GeoIP Globe / Deep Analytics Overlay)
function switchView(v) {
  state.view = v;
  qsa('#viewGroup .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  const overlay = qs('#analyticsOverlay');
  if (v === 'analytics') {
    overlay.classList.remove('hidden');
    if (state.latest) renderAnalytics(state.latest);
  } else {
    overlay.classList.add('hidden');
    scene3d.setViewMode(v);
  }
}

qsa('#viewGroup .seg-btn').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
qs('#btnCloseAnalytics').addEventListener('click', () => switchView('unified'));

// 3-Theme Switcher (Studio Realism / Bio-Neural / Cyber-Holo)
qsa('#themeGroup .seg-btn').forEach((b) => b.addEventListener('click', () => {
  qsa('#themeGroup .seg-btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  const th = b.dataset.theme;
  state.theme = th;
  document.body.classList.remove('theme-studio', 'theme-neural', 'theme-holo');
  document.body.classList.add(`theme-${th}`);
  scene3d.applyTheme(th);
}));

// Filter Pills
qsa('#filterGroup .seg-btn').forEach((b) => b.addEventListener('click', () => {
  qsa('#filterGroup .seg-btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  state.filter = b.dataset.filter;
  scene3d.setFilter(state.filter);
}));

// Live / Demo Mode
qsa('#modeGroup .seg-btn').forEach((b) => b.addEventListener('click', () => {
  qsa('#modeGroup .seg-btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  state.mode = b.dataset.mode;
  state.selected = null;
  scene3d.setSelected(null);
  renderInspector();
  sendNative({ action: 'setMode', mode: state.mode });
}));

// Native Desktop Controls
qs('#btnAdmin').addEventListener('click', () => sendNative({ action: 'restartAsAdmin' }));
qs('#btnAutostart').addEventListener('click', () => sendNative({ action: 'toggleAutostart' }));
qs('#btnMonitor').addEventListener('click', () => {
  if (!state.latest || !state.latest.monitors || state.latest.monitors.length < 2) return;
  const next = (state.latest.currentMonitorIndex + 1) % state.latest.monitors.length;
  sendNative({ action: 'moveToMonitor', index: next });
});
qs('#btnLang').addEventListener('click', () => {
  state.lang = state.lang === 'ka' ? 'en' : 'ka';
  applyTranslations();
});

function toggleZen() {
  state.zen = !state.zen;
  document.body.classList.toggle('zen-mode', state.zen);
  qs('#btnZen').classList.toggle('active', state.zen);
  scene3d.setZenMode(state.zen);
}
qs('#btnZen').addEventListener('click', toggleZen);

// Custom Native Frameless Window Drag & Buttons
qsa('.drag-handle').forEach((el) => {
  el.addEventListener('mousedown', (e) => {
    if (e.button === 0) sendNative({ action: 'windowDrag' });
  });
});
qs('#btnMin').addEventListener('click', () => sendNative({ action: 'windowMinimize' }));
qs('#btnMax').addEventListener('click', () => sendNative({ action: 'windowMaximize' }));
qs('#btnTray').addEventListener('click', () => sendNative({ action: 'windowTray' }));
qs('#btnClose').addEventListener('click', () => sendNative({ action: 'windowClose' }));

// Tabs
qsa('#rightTabs .tab-btn').forEach((b) => b.addEventListener('click', () => {
  qsa('#rightTabs .tab-btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  const tab = b.dataset.tab;
  qsa('.tab-pane').forEach((p) => p.classList.remove('active'));
  qs(`#pane${tab.charAt(0).toUpperCase() + tab.slice(1)}`).classList.add('active');
}));

// Inspector Close & List Clicks
qs('#btnCloseInspector').addEventListener('click', () => {
  state.selected = null;
  scene3d.setSelected(null);
  renderInspector();
  renderProcessList();
});

qsa('[data-inspect="pc"]').forEach((el) => el.addEventListener('click', () => {
  state.selected = { kind: 'pc', id: 'pc', data: state.latest };
  scene3d.setSelected(state.selected);
  renderInspector();
}));

function selectProcById(id) {
  if (!state.latest || !id) return;
  const p = (state.latest.processes || []).find((x) => x.id === id);
  if (!p) return;
  state.selected = { kind: 'process', id, data: p };
  scene3d.setSelected(state.selected);
  renderInspector();
  renderProcessList();
}

qs('#procList').addEventListener('click', (e) => {
  const row = e.target.closest('.proc-row');
  if (row) selectProcById(row.dataset.procId);
});
qs('#connList').addEventListener('click', (e) => {
  const row = e.target.closest('.conn-row');
  if (row) selectProcById(row.dataset.procId);
});
qs('#secAlertsList').addEventListener('click', (e) => {
  const row = e.target.closest('.sec-alert');
  if (row && row.dataset.procId) selectProcById(row.dataset.procId);
});
qs('#inspLinks').addEventListener('click', (e) => {
  const row = e.target.closest('[data-copy-ip]');
  if (row && row.dataset.copyIp) {
    sendNative({ action: 'copyText', text: row.dataset.copyIp });
    showToast(`Copied IP: ${row.dataset.copyIp}`);
  }
});

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') toggleZen();
  if (e.key === 'F11') { e.preventDefault(); sendNative({ action: 'toggleFullscreen' }); }
  if (e.key === 'Escape') {
    if (state.view === 'analytics') switchView('pc');
    else if (state.selected) {
      state.selected = null;
      scene3d.setSelected(null);
      renderInspector();
      renderProcessList();
    }
  }
});

applyTranslations();
