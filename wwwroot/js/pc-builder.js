'use strict';

import * as THREE from 'three';
import { LiveMonitorScreen, createLabelSprite, updateLabelSprite } from './icons-sprites.js';

// Photorealistic PBR 3D Workstation Rig (Studio Realism) + Theme-Transformable Layers:
// - Studio Realism: Brushed aluminum + clearcoat glass PC tower, AIO liquid cooler hoses, triple-fan RTX GPU,
//   4 illuminated RAM sticks, curved ultrawide live monitor, backlit mechanical keyboard & mouse, reflective obsidian desk
// - Bio-Neural: Dual glowing rotating DNA/Synapse helices & organic aura rings around core
// - Cyber-Holo: 3 Counter-rotating precision gyroscope gimbal rings + luminous tactical floor grid

export class PhotorealisticPC {
  constructor() {
    this.group = new THREE.Group();
    this.themeId = 'studio';

    this.gpuFans = [];
    this.intakeFans = [];
    this.fanRingMats = [];
    this.ramStickMats = [];

    this._buildDeskAndPedestal();
    this._buildMonitor();
    this._buildPeripherals();
    this._buildGlassTower();
    this._buildThemeLayers();

    // Invisible click hitbox covering whole workstation
    this.hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.9, 2.9, 3.6, 24),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitMesh.position.y = 0.25;
    this.hitMesh.userData = { kind: 'pc', id: 'pc' };
    this.group.add(this.hitMesh);

    this.pcLabel = createLabelSprite('MY COMPUTER', 'CPU 0% · CALM', '#38bdf8');
    this.pcLabel.position.set(0, -1.95, 2.45);
    this.pcLabel.scale.set(3.25, 0.81, 1);
    this.group.add(this.pcLabel);
  }

  _buildDeskAndPedestal() {
    const ped = new THREE.Group();
    ped.position.y = -1.25;
    this.group.add(ped);

    // Reflective dark obsidian glass desk surface
    const deskMat = new THREE.MeshPhysicalMaterial({
      color: 0x070d1c,
      metalness: 0.35,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.92
    });
    const desk = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.4, 0.14, 64), deskMat);
    desk.position.y = -0.07;
    ped.add(desk);

    // Recessed subtle LED edge ring around desk
    this.deskEdgeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });
    const edgeRing = new THREE.Mesh(new THREE.TorusGeometry(3.26, 0.025, 12, 96), this.deskEdgeMat);
    edgeRing.rotation.x = Math.PI / 2;
    ped.add(edgeRing);

    // 4 Dynamic Live Telemetry Gauge Arcs inlaid on desk ring
    const arcSpecs = [
      { key: 'cpu', start: Math.PI * 0.06, color: 0x818cf8 },
      { key: 'ram', start: Math.PI * 0.56, color: 0xa855f7 },
      { key: 'gpu', start: Math.PI * 1.06, color: 0xf43f5e },
      { key: 'net', start: Math.PI * 1.56, color: 0x22d3ee }
    ];
    arcSpecs.forEach((sp) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(2.85, 3.01, 36, 1, sp.start, Math.PI * 0.38),
        new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.88, side: THREE.DoubleSide })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.02;
      ped.add(m);
    });

    // Subtle rotating outer holographic compass ticks
    this.compassRing = new THREE.Group();
    ped.add(this.compassRing);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const tick = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.015, i % 3 === 0 ? 0.25 : 0.11),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
      );
      tick.position.set(Math.cos(a) * 3.65, 0.01, Math.sin(a) * 3.65);
      tick.rotation.y = -a + Math.PI / 2;
      this.compassRing.add(tick);
    }
  }

  _buildMonitor() {
    const mon = new THREE.Group();
    mon.position.set(-0.62, 0.62, -0.22);
    mon.rotation.y = 0.14;
    this.group.add(mon);

    const aluMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.88, roughness: 0.22 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.82, roughness: 0.28 });

    // Curved Ultrawide OLED Display with LIVE Dynamic Canvas Texture
    this.monitorScreen = new LiveMonitorScreen();
    const screenGeom = new THREE.CylinderGeometry(4.6, 4.6, 1.58, 40, 1, true, Math.PI - 0.38, 0.76);
    const uvs = screenGeom.attributes.uv;
    for (let i = 0; i < uvs.count; i++) uvs.setX(i, 1 - uvs.getX(i));

    const screenMesh = new THREE.Mesh(
      screenGeom,
      new THREE.MeshBasicMaterial({ map: this.monitorScreen.texture, side: THREE.DoubleSide })
    );
    screenMesh.position.z = 4.44;
    mon.add(screenMesh);

    // Sculpted Brushed-Aluminum Curved Back Shell
    const backGeom = new THREE.CylinderGeometry(4.68, 4.68, 1.72, 40, 1, true, Math.PI - 0.40, 0.80);
    const backMesh = new THREE.Mesh(backGeom, darkMetal);
    backMesh.position.z = 4.44;
    mon.add(backMesh);

    // Slim Metallic Top/Bottom Bezels + Subtle Ambient Bias Backlight
    this.monitorAccentMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    [-0.86, 0.86].forEach((ey) => {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.035, 0.05), aluMat);
      rim.position.set(0, ey, -0.05);
      mon.add(rim);
    });
    const biasLight = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.04), this.monitorAccentMat);
    biasLight.position.set(0, 0.0, -0.32);
    mon.add(biasLight);

    // Sculpted Angled Aluminum Stand Arm & Dual V-Legs
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.38, 0.14), aluMat);
    spine.position.set(0, -1.24, -0.34);
    spine.rotation.x = 0.14;
    mon.add(spine);

    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.96), aluMat);
      leg.position.set(side * 0.42, -1.84, -0.05);
      leg.rotation.y = side * -0.45;
      mon.add(leg);
    });
  }

  _buildPeripherals() {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.55, roughness: 0.35 });

    // Desk Mat with Subtle Glowing Border
    const matPad = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.02, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x0a1120, roughness: 0.78, metalness: 0.1 })
    );
    matPad.position.set(-0.45, -1.23, 1.08);
    matPad.rotation.y = 0.08;
    this.group.add(matPad);

    // Mechanical Keyboard Chassis + Individual Glowing Key Rows
    const kbGroup = new THREE.Group();
    kbGroup.position.set(-0.82, -1.17, 1.08);
    kbGroup.rotation.y = 0.08;
    kbGroup.rotation.x = 0.07;
    this.group.add(kbGroup);

    const kbBase = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.09, 0.62), darkMat);
    kbGroup.add(kbBase);

    this.kbGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.68 });
    const underglow = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.025, 0.66), this.kbGlowMat);
    underglow.position.y = -0.04;
    kbGroup.add(underglow);

    // 4 sleek keycap rows
    const keyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.3 });
    for (let r = 0; r < 4; r++) {
      const row = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.045, 0.10), keyMat);
      row.position.set(0, 0.06, -0.21 + r * 0.14);
      kbGroup.add(row);
    }

    // Ergonomic Wireless Mouse with Neon Scroll-Wheel Strip
    const mouseGroup = new THREE.Group();
    mouseGroup.position.set(0.58, -1.18, 1.12);
    mouseGroup.rotation.y = -0.08;
    this.group.add(mouseGroup);

    const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), darkMat);
    mouseBody.scale.set(0.75, 0.48, 1.38);
    mouseGroup.add(mouseBody);

    const scrollGlow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.11), this.kbGlowMat);
    scrollGlow.position.set(0, 0.085, -0.10);
    mouseGroup.add(scrollGlow);
  }

  _buildGlassTower() {
    const tower = new THREE.Group();
    tower.position.set(1.72, 0.14, 0.10);
    tower.rotation.y = -0.36;
    this.group.add(tower);

    const aluFrame = new THREE.MeshStandardMaterial({ color: 0x182236, metalness: 0.88, roughness: 0.24 });
    const pcbMat = new THREE.MeshStandardMaterial({ color: 0x09101f, metalness: 0.4, roughness: 0.55 });

    // Top, Bottom & Rear Anodized Aluminum Panels (leaves front & left glass crystal clear!)
    const topPanel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 2.08), aluFrame);
    topPanel.position.y = 1.34;
    tower.add(topPanel);

    const botPanel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.12, 2.08), aluFrame);
    botPanel.position.y = -1.32;
    tower.add(botPanel);

    const psuShroud = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.44, 1.98), aluFrame);
    psuShroud.position.set(0, -1.04, 0);
    tower.add(psuShroud);

    // Smoked Clearcoat Tempered-Glass Side & Front Panels
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1730,
      metalness: 0.05,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    const glassShell = new THREE.Mesh(new THREE.BoxGeometry(1.30, 2.66, 2.06), glassMat);
    tower.add(glassShell);

    // Precision Glowing Edge Frame
    this.towerEdgeMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
    const frameLines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.31, 2.67, 2.07)), this.towerEdgeMat);
    tower.add(frameLines);

    // Motherboard + VRM Heatsinks
    const mobo = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.95, 1.62), pcbMat);
    mobo.position.set(0.52, 0.18, -0.05);
    tower.add(mobo);

    const vrmSink = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.18), aluFrame);
    vrmSink.position.set(0.42, 0.65, -0.58);
    tower.add(vrmSink);

    // AIO Liquid CPU Cooler Block + Circular OLED Ring + 2 Sweeping Liquid Cooling Hoses!
    const cpuHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 28), aluFrame);
    cpuHousing.rotation.z = Math.PI / 2;
    cpuHousing.position.set(0.34, 0.56, -0.16);
    tower.add(cpuHousing);

    this.cpuRingMat = new THREE.MeshBasicMaterial({ color: 0x818cf8 });
    this.cpuRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 12, 32), this.cpuRingMat);
    this.cpuRing.rotation.y = Math.PI / 2;
    this.cpuRing.position.set(0.21, 0.56, -0.16);
    tower.add(this.cpuRing);

    // 2 Realistic Matte-Black Curved AIO Liquid Cooling Tubes -> Top Radiator
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x121826, roughness: 0.65, metalness: 0.2 });
    [0.06, -0.06].forEach((off) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.28, 0.56 + off, -0.02),
        new THREE.Vector3(-0.08, 0.62 + off, 0.22),
        new THREE.Vector3(0.05, 1.05, 0.35 + off),
        new THREE.Vector3(0.12, 1.24, 0.15 + off)
      ]);
      tower.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.036, 8, false), tubeMat));
    });

    // Top 240mm Radiator
    const rad = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 1.48), aluFrame);
    rad.position.set(0.08, 1.22, -0.02);
    tower.add(rad);

    // 4 Illuminated Detailed RAM Sticks (Light up proportionally to real RAM %!)
    for (let i = 0; i < 4; i++) {
      const stickBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.64, 0.045), aluFrame);
      stickBody.position.set(0.38, 0.56, 0.22 + i * 0.095);
      tower.add(stickBody);

      const diffuserMat = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.92 });
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.042), diffuserMat);
      diffuser.position.set(0.31, 0.56, 0.22 + i * 0.095);
      tower.add(diffuser);
      this.ramStickMats.push(diffuserMat);
    }

    // Detailed Triple-Fan NVIDIA RTX GPU Shroud + Glowing Side Bar + 3 Spinning Fans!
    const gpuShroud = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 1.58), aluFrame);
    gpuShroud.position.set(0.08, -0.18, -0.02);
    tower.add(gpuShroud);

    this.gpuAccentMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const gpuEdgeBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 1.44), this.gpuAccentMat);
    gpuEdgeBar.position.set(-0.32, -0.15, -0.02);
    tower.add(gpuEdgeBar);

    // 3 Spinning GPU Fans underneath the shroud (visible through glass!)
    [-0.48, 0, 0.48].forEach((fz) => {
      const fan = this._createSpinningFan(0.20, 0x38bdf8);
      fan.group.rotation.x = Math.PI / 2;
      fan.group.position.set(0.08, -0.31, fz);
      tower.add(fan.group);
      this.gpuFans.push(fan.rotor);
      this.fanRingMats.push(fan.ringMat);
    });

    // 3 Front Intake RGB Fans behind tinted front glass!
    [-0.48, 0.20, 0.88].forEach((fy) => {
      const fan = this._createSpinningFan(0.31, 0x38bdf8);
      fan.group.position.set(0, fy, 1.01);
      tower.add(fan.group);
      this.intakeFans.push(fan.rotor);
      this.fanRingMats.push(fan.ringMat);
    });

    // Emerald M.2 NVMe SSD Thermal Shield (pulses on live Disk R/W!)
    this.ssdMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.4 });
    const ssd = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.72), this.ssdMat);
    ssd.position.set(0.42, -0.64, 0.08);
    tower.add(ssd);
  }

  _createSpinningFan(radius, colorHex) {
    const group = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: colorHex });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.09, 10, 28), ringMat);
    group.add(ring);

    const rotor = new THREE.Group();
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 })
    );
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);

    const bladeMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.22, radius * 0.68, 0.015), bladeMat);
      blade.position.set(Math.cos(a) * radius * 0.52, Math.sin(a) * radius * 0.52, 0);
      blade.rotation.z = a - 0.58;
      rotor.add(blade);
    }
    group.add(rotor);
    return { group, rotor, ringMat };
  }

  _buildThemeLayers() {
    // THEME 2 LAYER: Bio-Neural Rotating DNA / Synapse Helices
    this.neuralLayer = new THREE.Group();
    this.neuralLayer.visible = false;
    this.group.add(this.neuralLayer);

    for (let strand = 0; strand < 2; strand++) {
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const a = t * Math.PI * 4 + strand * Math.PI;
        pts.push(new THREE.Vector3(Math.cos(a) * 3.55, -1.1 + t * 3.1, Math.sin(a) * 3.55));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const helix = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 90, 0.032, 8, false),
        new THREE.MeshBasicMaterial({ color: strand === 0 ? 0x10b981 : 0x2dd4bf, transparent: true, opacity: 0.62 })
      );
      this.neuralLayer.add(helix);
    }

    // THEME 3 LAYER: Cyber-Holo 3 Counter-Rotating Precision Gyroscope Gimbal Rings + Tactical Grid
    this.holoLayer = new THREE.Group();
    this.holoLayer.visible = false;
    this.group.add(this.holoLayer);

    this.gimbals = [];
    [3.85, 4.18, 4.52].forEach((r, idx) => {
      const g = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.022, 10, 96),
        new THREE.MeshBasicMaterial({ color: idx === 1 ? 0xff2e93 : 0x00f5ff, transparent: true, opacity: 0.45 })
      );
      g.rotation.set(idx * 0.6, idx * 0.8, 0);
      this.holoLayer.add(g);
      this.gimbals.push(g);
    });

    const holoGrid = new THREE.GridHelper(28, 28, 0x00f5ff, 0x1e1b4b);
    holoGrid.position.y = -1.32;
    holoGrid.material.transparent = true;
    holoGrid.material.opacity = 0.25;
    this.holoLayer.add(holoGrid);
  }

  applyTheme(theme) {
    this.themeId = theme.id;
    this.neuralLayer.visible = theme.id === 'neural';
    this.holoLayer.visible = theme.id === 'holo';

    this.deskEdgeMat.color.setHex(theme.inboundColor);
    this.towerEdgeMat.color.setHex(theme.inboundColor);
    this.monitorAccentMat.color.setHex(theme.inboundColor);
    this.kbGlowMat.color.setHex(theme.inboundColor);
    this.cpuRingMat.color.setHex(theme.cpuColor);
  }

  update(dt, time, smooth, data) {
    // 1. Live curved monitor oscilloscope texture (~20fps)
    if (Math.floor(time * 20) !== Math.floor((time - dt) * 20)) {
      this.monitorScreen.update(time, {
        cpu: smooth.cpu,
        ram: smooth.ram,
        gpu: smooth.gpu,
        netNorm: smooth.netNorm,
        pingMs: data && data.ping ? Math.round(data.ping.latencyMs) : 0
      });
    }

    // 2. Spin RTX GPU & Intake Cooling Fans proportional to real load & temperature!
    const fanSpeed = 3.2 + (smooth.gpu / 100) * 16.0 + Math.max(0, (smooth.gpuTemp - 45) * 0.25);
    this.gpuFans.forEach((r) => { r.rotation.z -= dt * fanSpeed; });
    this.intakeFans.forEach((r) => { r.rotation.z -= dt * (fanSpeed * 0.65); });

    const thermalHex = smooth.gpuTemp > 72 ? 0xf43f5e : (smooth.gpuTemp > 56 ? 0xf59e0b : (this.themeId === 'neural' ? 0x10b981 : (this.themeId === 'holo' ? 0x00f5ff : 0x38bdf8)));
    this.fanRingMats.forEach((m) => m.color.setHex(thermalHex));
    this.gpuAccentMat.color.setHex(thermalHex);

    // 3. CPU Pump Ring Pulse & 4 Illuminated RAM Sticks
    const cpuScale = 0.90 + Math.sin(time * (3.2 + smooth.cpu * 0.08)) * 0.16;
    this.cpuRing.scale.set(cpuScale, cpuScale, 1);

    const lit = Math.max(1, Math.round((smooth.ram / 100) * 4));
    this.ramStickMats.forEach((m, idx) => {
      m.opacity = idx < lit ? 0.95 : 0.12;
      m.color.setHex(idx < lit ? (this.themeId === 'neural' ? 0x2dd4bf : 0xc084fc) : 0x1e293b);
    });

    // 4. SSD Emerald Flash on live Disk I/O
    this.ssdMat.opacity = smooth.diskBps > 8192 ? (0.55 + 0.45 * Math.sin(time * 20)) : 0.26;

    // 5. Compass & Theme Architectural Animations
    this.compassRing.rotation.y += dt * (0.18 + (smooth.cpu / 100) * 0.5);
    if (this.neuralLayer.visible) {
      this.neuralLayer.rotation.y += dt * 0.32;
    }
    if (this.holoLayer.visible) {
      this.gimbals[0].rotation.x += dt * 0.35;
      this.gimbals[1].rotation.y -= dt * 0.42;
      this.gimbals[2].rotation.z += dt * 0.28;
    }

    // 6. Live Hostname & Thermal Label
    if (data) {
      const tPart = data.system.gpu ? ` · GPU ${Math.round(data.system.gpu.tempC)}°C` : '';
      updateLabelSprite(this.pcLabel, data.host.hostname || 'MY PC', `CPU ${Math.round(smooth.cpu)}% · RAM ${data.system.ramPct}%${tPart}`, '#38bdf8');
    }
  }
}
