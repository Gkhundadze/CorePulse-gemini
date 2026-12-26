'use strict';

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { THEMES } from './themes.js';
import { PhotorealisticPC } from './pc-builder.js';
import { PhotorealisticEarth } from './earth-builder.js';
import { getMedallionTexture, createLabelSprite, updateLabelSprite } from './icons-sprites.js';

// Custom GLSL Volumetric Particle Shader (supports soft comet bokeh & sharp digital shard modes)
const PARTICLE_VERT = `
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = color;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (360.0 / max(1.0, -mvPos.z));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PARTICLE_FRAG = `
  uniform float uShardMode; // 0 = velvety round bokeh, 1 = sharp diamond digital shard
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = uShardMode > 0.5 ? (abs(uv.x) + abs(uv.y)) * 0.85 : length(uv);
    if (d > 0.5) discard;
    float core = exp(-d * d * (uShardMode > 0.5 ? 36.0 : 22.0));
    float halo = pow(max(0.0, 1.0 - d * 2.0), uShardMode > 0.5 ? 1.5 : 2.3);
    vec3 col = mix(vColor, vec3(1.0), core * 0.78);
    gl_FragColor = vec4(col, (halo * 0.85 + core * 0.7) * vAlpha);
  }
`;

// Custom GLSL Flowing-Pulse Energy Conduit Tube Shader
const CONDUIT_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CONDUIT_FRAG = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSpeed;
  varying vec2 vUv;
  void main() {
    float wave = 0.5 + 0.5 * sin(vUv.x * 18.0 - uTime * uSpeed);
    float pulse = pow(wave, 3.0);
    float edgeFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
    vec3 col = mix(uColor, vec3(1.0), pulse * 0.42);
    gl_FragColor = vec4(col, (0.28 + pulse * 0.72) * uOpacity * edgeFade);
  }
`;

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) * 0.5;
}

export class CorePulse3DScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.viewMode = 'unified'; // 'unified' | 'pc' | 'globe'
    this.theme = THEMES.studio;
    this.filter = 'all';
    this.lang = 'ka';
    this.zenMode = false;

    this.data = null;
    this.time = 0;
    this.lastTs = performance.now();
    this.userDragging = false;
    this.idleTimer = 0;
    this.hovered = null;
    this.selected = null;

    this.smooth = { cpu: 12, ram: 45, gpu: 15, gpuTemp: 47, netNorm: 0.15, diskBps: 0 };

    // Smoothly morphed spatial targets for PC, Earth & Camera
    this.pcTargetPos = new THREE.Vector3(-5.8, -0.35, 0.6);
    this.pcTargetScale = 0.88;
    this.pcTargetRotY = 0.42;

    this.earthTargetPos = new THREE.Vector3(6.0, 0.25, -0.6);
    this.earthTargetScale = 0.85;
    this.earthTargetRotY = -0.55;

    this.camTargetPos = new THREE.Vector3(0, 4.4, 20.6);
    this.camLookAt = new THREE.Vector3(0, 0.1, 0);
    this.camTransition = 0;

    this.procNodes = new Map();
    this.conduits = [];
    this.ripples = [];
    this.packets = [];

    this._initThree();
    this._buildStarfield();
    this._buildCoreEntities();
    this._buildParticleBuffer();
    this._bindEvents();
    this.applyTheme('studio');
    this.setViewMode('unified', true);

    this._animate(performance.now());
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.theme.bgHex, this.theme.fogDensity);

    this.camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.1, 220);
    this.camera.position.copy(this.camTargetPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(this.theme.bgHex, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.container.appendChild(this.renderer.domElement);

    // Genuine Studio PBR Environment Reflections (brushed aluminum & clearcoat glass!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.58;
    pmrem.dispose();

    // Optical GPU Bloom Pipeline
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      this.theme.bloomStrength,
      this.theme.bloomRadius,
      this.theme.bloomThreshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Smooth Damped OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 7.5;
    this.controls.maxDistance = 36;
    this.controls.maxPolarAngle = Math.PI * 0.74;
    this.controls.minPolarAngle = Math.PI * 0.12;
    this.controls.addEventListener('start', () => { this.userDragging = true; this.camTransition = 0; });
    this.controls.addEventListener('end', () => { this.userDragging = false; this.idleTimer = 0; });

    // Cinema Three-Point Studio + Rim Lights
    this.scene.add(new THREE.AmbientLight(0x94bfff, 0.55));
    const key = new THREE.DirectionalLight(0xe0f2fe, 1.85);
    key.position.set(10, 14, 14);
    this.scene.add(key);

    this.rimLightA = new THREE.PointLight(0x38bdf8, 4.0, 42);
    this.rimLightA.position.set(-10, 5, 8);
    this.scene.add(this.rimLightA);

    this.rimLightB = new THREE.PointLight(0xa855f7, 3.6, 42);
    this.rimLightB.position.set(10, 6, -8);
    this.scene.add(this.rimLightB);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-9, -9);
    this.mousePx = { x: 0, y: 0 };
  }

  _buildStarfield() {
    const count = 820;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const alphas = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const r = 28 + Math.random() * 68;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = Math.random();
      col[i * 3] = tint > 0.7 ? 0.95 : 0.65;
      col[i * 3 + 1] = tint > 0.4 ? 0.88 : 0.78;
      col[i * 3 + 2] = 1.0;
      sizes[i] = 0.55 + Math.random() * 1.45;
      alphas[i] = 0.22 + Math.random() * 0.55;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geom.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

    this.starfield = new THREE.Points(geom, new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: { uShardMode: { value: 0.0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    }));
    this.scene.add(this.starfield);
  }

  _buildCoreEntities() {
    this.pc = new PhotorealisticPC();
    this.scene.add(this.pc.group);

    this.earth = new PhotorealisticEarth(4.35);
    this.scene.add(this.earth.group);

    this.nodesGroup = new THREE.Group();
    this.conduitsGroup = new THREE.Group();
    this.ripplesGroup = new THREE.Group();
    this.scene.add(this.conduitsGroup);
    this.scene.add(this.nodesGroup);
    this.scene.add(this.ripplesGroup);
  }

  _buildParticleBuffer() {
    // 4,200 GPU points = up to 300 rich 14-segment velvety comet trails in 1 draw call!
    this.maxPoints = 4200;
    this.pPos = new Float32Array(this.maxPoints * 3);
    this.pCol = new Float32Array(this.maxPoints * 3);
    this.pSize = new Float32Array(this.maxPoints);
    this.pAlpha = new Float32Array(this.maxPoints);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    geom.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1));
    geom.setAttribute('aAlpha', new THREE.BufferAttribute(this.pAlpha, 1));

    this.particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: { uShardMode: { value: 0.0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    });

    this.particleMesh = new THREE.Points(geom, this.particleMat);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
  }

  applyTheme(themeId) {
    const th = THEMES[themeId] || THEMES.studio;
    this.theme = th;

    this.renderer.setClearColor(th.bgHex, 1);
    this.scene.fog = new THREE.FogExp2(th.bgHex, th.fogDensity);
    this.bloomPass.strength = th.bloomStrength;
    this.bloomPass.radius = th.bloomRadius;
    this.bloomPass.threshold = th.bloomThreshold;

    this.rimLightA.color.setHex(th.inboundColor);
    this.rimLightB.color.setHex(th.outboundColor);
    this.particleMat.uniforms.uShardMode.value = th.particleStyle === 'shard' ? 1.0 : 0.0;

    this.pc.applyTheme(th);
    this.earth.applyTheme(th);

    // Rebuild 3D App Node geometries so their visual figures transform completely for the theme!
    for (const node of this.procNodes.values()) {
      this.nodesGroup.remove(node.group);
    }
    this.procNodes.clear();
    this.packets = [];

    if (this.data) {
      this._syncAppNodes(this.data);
      this.earth.rebuildArcs(this.data.remotes, this.viewMode !== 'pc');
      this._rebuildConduits();
    }
  }

  setViewMode(mode, immediate = false) {
    this.viewMode = mode;
    this.packets = [];

    if (mode === 'unified') {
      // Intuitive Bridge: Realistic 3D PC (Left) <-> Apps Bridge (Center) <-> Photorealistic NASA Earth (Right)
      this.pcTargetPos.set(-5.8, -0.35, 0.5);
      this.pcTargetScale = 0.86;
      this.pcTargetRotY = 0.44;

      this.earthTargetPos.set(6.0, 0.25, -0.5);
      this.earthTargetScale = 0.86;
      this.earthTargetRotY = -0.65; // Faces Georgia/Europe/Atlantic toward viewer!

      this.camTargetPos.set(0, 4.4, 21.2);
      this.camLookAt.set(0, 0.1, 0);
    } else if (mode === 'pc') {
      // Close-up Studio 3D PC + Orbiting Apps + Earth floating in upper horizon sky
      this.pcTargetPos.set(0, -0.3, 0);
      this.pcTargetScale = 1.02;
      this.pcTargetRotY = 0;

      this.earthTargetPos.set(0, 5.4, -14.2);
      this.earthTargetScale = 0.62;
      this.earthTargetRotY = -0.55;

      this.camTargetPos.set(0, 7.2, 16.0);
      this.camLookAt.set(0, 0.35, 0);
    } else {
      // Full Close-up Photorealistic 2K NASA Earth Globe centered directly on Tbilisi, Georgia!
      this.pcTargetPos.set(0, 0, 0);
      this.pcTargetScale = 0.001;
      this.pcTargetRotY = 0;

      this.earthTargetPos.set(0, 0, 0);
      this.earthTargetScale = 1.06;
      this.earthTargetRotY = 0;

      const homeDir = this.earth.homeLocal.clone().normalize();
      this.camTargetPos.copy(homeDir.multiplyScalar(13.6));
      this.camTargetPos.y += 1.6;
      this.camLookAt.set(0, 0, 0);
    }

    if (immediate) {
      this.pc.group.position.copy(this.pcTargetPos);
      this.pc.group.scale.setScalar(this.pcTargetScale);
      this.pc.group.rotation.y = this.pcTargetRotY;
      this.earth.group.position.copy(this.earthTargetPos);
      this.earth.group.scale.setScalar(this.earthTargetScale);
      this.earth.group.rotation.y = this.earthTargetRotY;
      this.camera.position.copy(this.camTargetPos);
      this.controls.target.copy(this.camLookAt);
    } else {
      this.camTransition = 1.0;
    }

    if (this.data) {
      this._syncAppNodes(this.data);
      this.earth.rebuildArcs(this.data.remotes, mode !== 'pc');
      this._rebuildConduits();
    }
  }

  setFilter(f) { this.filter = f; }
  setLang(l) { this.lang = l; this.earth.setLang(l); }
  setZenMode(z) { this.zenMode = z; }
  setSelected(sel) { this.selected = sel; }

  updateTelemetry(payload) {
    this.data = payload;
    this._syncAppNodes(payload);
    this.earth.rebuildArcs(payload.remotes, this.viewMode !== 'pc');
    this._rebuildConduits();
  }

  _createThemeAppFigure(proc) {
    const group = new THREE.Group();
    const style = this.theme.nodeStyle;
    const col = new THREE.Color(proc.color);

    if (style === 'orb') {
      // THEME 2 (Bio-Neural): Breathing Translucent Bioluminescent Glass Orb + Twin Orbiting Satellites
      const orbMat = new THREE.MeshPhysicalMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.25,
        roughness: 0.12,
        metalness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
      });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.88, 24, 24), orbMat);
      group.add(orb);

      const satGroup = new THREE.Group();
      for (let i = 0; i < 2; i++) {
        const sat = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 12, 12),
          new THREE.MeshBasicMaterial({ color: i === 0 ? 0x2dd4bf : 0xfbbf24 })
        );
        sat.position.set(i === 0 ? 1.05 : -1.05, i === 0 ? 0.22 : -0.22, 0);
        satGroup.add(sat);
      }
      group.add(satGroup);
      group.userData.animPart = satGroup;
    } else if (style === 'prism') {
      // THEME 3 (Cyber-Holo): Rotating Geometric Hex-Prism Crystal + Dual Laser Scan Rings
      const prism = new THREE.Mesh(
        new THREE.CylinderGeometry(0.82, 0.82, 0.26, 6),
        new THREE.MeshPhysicalMaterial({ color: 0x091024, metalness: 0.8, roughness: 0.2, transparent: true, opacity: 0.72 })
      );
      prism.rotation.x = Math.PI / 2;
      group.add(prism);

      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.CylinderGeometry(0.88, 0.88, 0.30, 6)),
        new THREE.LineBasicMaterial({ color: col })
      );
      wire.rotation.x = Math.PI / 2;
      group.add(wire);

      const bracket = new THREE.Mesh(
        new THREE.TorusGeometry(1.06, 0.025, 8, 6),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })
      );
      group.add(bracket);
      group.userData.animPart = bracket;
    } else {
      // THEME 1 (Studio Realism): Sleek VisionOS Beveled Glass Medallion Ring
      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.86, 0.055, 16, 48),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.9, roughness: 0.18 })
      );
      group.add(bezel);

      const glowRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.028, 12, 48),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85 })
      );
      glowRing.rotation.x = Math.PI * 0.42;
      group.add(glowRing);
      group.userData.animPart = glowRing;
    }

    // Crisp High-DPI Familiar Illustrated App Icon Sprite
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getMedallionTexture(proc.icon, proc.color),
      transparent: true,
      depthWrite: false
    }));
    spr.scale.set(1.62, 1.62, 1);
    group.add(spr);

    // Clickable Hitbox
    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 14, 14),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.userData = { kind: 'process', id: proc.id, data: proc };
    group.add(hitMesh);

    const sub = (proc.rxBytesPerSec + proc.txBytesPerSec) > 1024
      ? `↓ ${fmtShort(proc.rxBytesPerSec)}`
      : `CPU ${proc.cpuPct.toFixed(0)}%`;
    const label = createLabelSprite(proc.title, sub, proc.color);
    label.position.set(0, -1.28, 0);
    label.scale.set(2.5, 0.62, 1);
    group.add(label);

    return { group, sprite: spr, label, hitMesh, animPart: group.userData.animPart };
  }

  _syncAppNodes(payload) {
    const maxApps = this.viewMode === 'unified' ? 7 : (this.viewMode === 'globe' ? 6 : 9);
    const activeProcs = (payload.processes || []).slice(0, maxApps);
    const keepIds = new Set(activeProcs.map((p) => p.id));

    for (const [id, n] of this.procNodes.entries()) {
      if (!keepIds.has(id)) {
        this.nodesGroup.remove(n.group);
        this.procNodes.delete(id);
      }
    }

    const n = Math.max(1, activeProcs.length);
    activeProcs.forEach((proc, idx) => {
      let tx = 0, ty = 0, tz = 0, angle = 0;

      if (this.viewMode === 'unified') {
        // Intuitive Center Bridge between Left PC (-5.8) and Right Earth (+6.0)
        const frac = n === 1 ? 0.5 : idx / (n - 1);
        const arc = (frac - 0.5) * Math.PI * 0.72;
        tx = -0.15 + Math.sin(arc * 2) * 0.65;
        ty = 3.15 - frac * 6.0;
        tz = Math.cos(arc) * 2.15 - 0.5;
        angle = arc;
      } else if (this.viewMode === 'pc') {
        // Full 360° Orbital Ring around the 3D PC Workstation
        angle = -Math.PI * 0.5 + (idx / n) * Math.PI * 2;
        tx = Math.cos(angle) * 6.2;
        tz = Math.sin(angle) * 6.2;
        ty = 0.55 + Math.sin(idx * 1.6) * 0.5;
      } else {
        // Globe View: Sleek floating App Halo orbiting beside Georgia on the left arc!
        const frac = n === 1 ? 0.5 : idx / (n - 1);
        const a = -0.78 + frac * 1.56;
        // Position neatly in camera-visible orbital flank of the Earth
        const homeDir = this.earth.homeLocal.clone().normalize();
        const up = new THREE.Vector3(0, 1, 0);
        const side = new THREE.Vector3().crossVectors(up, homeDir).normalize();
        const pos = homeDir.clone().multiplyScalar(6.5)
          .addScaledVector(side, -5.8 - Math.cos(a) * 1.1)
          .addScaledVector(up, Math.sin(a) * 4.4);
        tx = pos.x; ty = pos.y; tz = pos.z;
        angle = a;
      }

      const sub = (proc.rxBytesPerSec + proc.txBytesPerSec) > 1024
        ? `↓ ${fmtShort(proc.rxBytesPerSec)}`
        : `CPU ${proc.cpuPct.toFixed(0)}%`;

      const existing = this.procNodes.get(proc.id);
      if (existing) {
        existing.target.set(tx, ty, tz);
        existing.angle = angle;
        existing.data = proc;
        existing.hitMesh.userData.data = proc;
        updateLabelSprite(existing.label, proc.title, sub, proc.color);
      } else {
        const built = this._createThemeAppFigure(proc);
        built.group.position.set(tx * 0.6, ty, tz * 0.6);
        this.nodesGroup.add(built.group);
        this.procNodes.set(proc.id, {
          id: proc.id,
          ...built,
          target: new THREE.Vector3(tx, ty, tz),
          angle,
          pulse: 0,
          data: proc
        });
      }
    });
  }

  _rebuildConduits() {
    while (this.conduitsGroup.children.length > 0) {
      const ch = this.conduitsGroup.children.pop();
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }
    this.conduits = [];

    const pcPos = this.pcTargetPos.clone().add(new THREE.Vector3(0.4, 0.25, 0));
    const earthHome = this.earth.homeLocal.clone()
      .multiplyScalar(this.earthTargetScale)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.earthTargetRotY)
      .add(this.earthTargetPos);

    const remotesById = new Map((this.data?.remotes || []).map((r) => [r.id, r]));

    for (const pNode of this.procNodes.values()) {
      const proc = pNode.data;
      const pPos = pNode.target;

      // Conduit A: PC Core <-> App Figure (or Tbilisi Home Beacon <-> App Figure in Globe view)
      const anchorStart = this.viewMode === 'globe' ? earthHome : pcPos;
      const midA = anchorStart.clone().add(pPos).multiplyScalar(0.5);
      midA.y += this.viewMode === 'unified' ? 0.75 : 1.15;
      const curveA = new THREE.QuadraticBezierCurve3(anchorStart, midA, pPos);
      this._addGlowingTube(curveA, proc.color, 0.022, proc.id, null, 'core', 3.4);

      // Conduit B: App Figure <-> Exact Destination on Photorealistic 3D Earth!
      if (this.filter !== 'system' && this.viewMode !== 'globe') {
        const linkedRemotes = (proc.remoteGroupIds || [])
          .map((id) => remotesById.get(id))
          .filter((r) => r && r.hasGeo)
          .slice(0, 2);

        if (linkedRemotes.length > 0) {
          linkedRemotes.forEach((rem) => {
            const destOnEarth = this.earth.arcs.find((a) => a.rem.id === rem.id)?.destLocal;
            const worldDest = destOnEarth
              ? destOnEarth.clone().multiplyScalar(this.earthTargetScale)
                  .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.earthTargetRotY)
                  .add(this.earthTargetPos)
              : earthHome;

            const midB = pPos.clone().add(worldDest).multiplyScalar(0.5);
            midB.y += 1.25;
            midB.z += 0.6;
            const curveB = new THREE.QuadraticBezierCurve3(pPos, midB, worldDest);
            this._addGlowingTube(curveB, rem.color, 0.020, proc.id, rem.id, 'net', -4.2);
          });
        } else if (proc.connCount > 0) {
          const midB = pPos.clone().add(earthHome).multiplyScalar(0.5);
          midB.y += 1.1;
          this._addGlowingTube(new THREE.QuadraticBezierCurve3(pPos, midB, earthHome), proc.color, 0.017, proc.id, 'earth', 'net', -3.6);
        }
      }
    }
  }

  _addGlowingTube(curve, colorHex, radius, procId, remoteId, kind, speed) {
    const uniforms = {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
      uOpacity: { value: this.theme.conduitOpacity },
      uSpeed: { value: speed }
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: CONDUIT_VERT,
      fragmentShader: CONDUIT_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 34, radius, 6, false), mat);
    mesh.userData = { procId, remoteId, kind, curve, uniforms };
    this.conduitsGroup.add(mesh);
    this.conduits.push(mesh);
  }

  _spawnImpactRipple(pos, colorHex) {
    if (this.ripples.length > 18) return;
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 36),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    mesh.position.copy(pos);
    mesh.rotation.x = -Math.PI / 2;
    this.ripplesGroup.add(mesh);
    this.ripples.push({ mesh, age: 0 });
  }

  _spawnPackets(dt) {
    if (!this.data || this.packets.length > 290) return;

    const inCol = new THREE.Color(this.theme.inboundColor);
    const outCol = new THREE.Color(this.theme.outboundColor);
    const cpuCol = new THREE.Color(this.theme.cpuColor);
    const diskCol = new THREE.Color(this.theme.diskColor);

    // 1. Spawn along Global Earth Arcs (always alive in Unified & Globe views!)
    if (this.viewMode !== 'pc' && this.filter !== 'system') {
      for (const arc of this.earth.arcs) {
        const rxP = Math.min(0.42, 0.05 + Math.log10(1 + arc.rem.rxBytesPerSec / 1024) * 0.11);
        const txP = Math.min(0.28, 0.03 + Math.log10(1 + arc.rem.txBytesPerSec / 1024) * 0.08);
        if (Math.random() < rxP * dt * 20) {
          this.packets.push({
            globeCurve: arc.curve, reverse: true, t: 0, speed: 0.42 + Math.random() * 0.22,
            color: inCol.clone(), size: 0.42, remoteId: arc.rem.id, procId: arc.rem.processes?.[0] || null,
            phase: Math.random() * Math.PI * 2, trail: []
          });
        }
        if (Math.random() < txP * dt * 20) {
          this.packets.push({
            globeCurve: arc.curve, reverse: false, t: 0, speed: 0.45 + Math.random() * 0.22,
            color: outCol.clone(), size: 0.36, remoteId: arc.rem.id, procId: arc.rem.processes?.[0] || null,
            phase: Math.random() * Math.PI * 2, trail: []
          });
        }
      }
    }

    // 2. Spawn along PC <-> App <-> Earth Conduits!
    for (const cMesh of this.conduits) {
      const ud = cMesh.userData;
      const pNode = this.procNodes.get(ud.procId);
      if (!pNode) continue;
      const proc = pNode.data;

      if (ud.kind === 'net' && this.filter !== 'system') {
        const rxRate = Math.min(0.55, 0.05 + Math.log10(1 + proc.rxBytesPerSec / 1024) * 0.13);
        const txRate = Math.min(0.38, 0.03 + Math.log10(1 + proc.txBytesPerSec / 1024) * 0.09);

        if (Math.random() < rxRate * dt * 18) {
          this.packets.push({
            worldCurve: ud.curve, reverse: true, t: 0, speed: 0.56 + Math.random() * 0.28,
            color: inCol.clone(), size: 0.44 + Math.min(0.26, Math.log10(1 + proc.rxBytesPerSec / 4096) * 0.08),
            procId: ud.procId, remoteId: ud.remoteId, species: 'inbound',
            phase: Math.random() * Math.PI * 2, trail: []
          });
        }
        if (Math.random() < txRate * dt * 18) {
          this.packets.push({
            worldCurve: ud.curve, reverse: false, t: 0, speed: 0.60 + Math.random() * 0.28,
            color: this.filter === 'security' ? new THREE.Color(this.theme.alertColor) : outCol.clone(),
            size: 0.38 + Math.min(0.22, Math.log10(1 + proc.txBytesPerSec / 4096) * 0.07),
            procId: ud.procId, remoteId: ud.remoteId, species: 'outbound',
            phase: Math.random() * Math.PI * 2, trail: []
          });
        }
      } else if (ud.kind === 'core') {
        // Inbound/Outbound bridge segment into PC + CPU Compute + Disk I/O pulses!
        const netActive = proc.rxBytesPerSec + proc.txBytesPerSec > 512 || proc.connCount > 0;
        if (netActive && this.filter !== 'system' && Math.random() < 0.14 * dt * 18) {
          const isIn = Math.random() < 0.62;
          this.packets.push({
            worldCurve: ud.curve, reverse: isIn, t: 0, speed: 0.66 + Math.random() * 0.28,
            color: (isIn ? inCol : outCol).clone(), size: isIn ? 0.42 : 0.36,
            procId: ud.procId, remoteId: null, species: isIn ? 'inbound' : 'outbound',
            phase: Math.random() * Math.PI * 2, trail: []
          });
        }
        if ((this.filter === 'all' || this.filter === 'system') && Math.random() < Math.min(0.35, 0.02 + proc.cpuPct * 0.01) * dt * 18) {
          this.packets.push({
            worldCurve: ud.curve, reverse: Math.random() > 0.5, t: 0, speed: 0.85 + Math.random() * 0.35,
            color: cpuCol.clone(), size: 0.34, procId: ud.procId, remoteId: null, species: 'cpu',
            phase: Math.random() * Math.PI * 2, trail: []
          });
        }
        const io = (proc.ioReadPerSec || 0) + (proc.ioWritePerSec || 0);
        if ((this.filter === 'all' || this.filter === 'system') && io > 4096 && Math.random() < 0.09 * dt * 18) {
          this.packets.push({
            worldCurve: ud.curve, reverse: true, t: 0, speed: 0.72,
            color: diskCol.clone(), size: 0.38, procId: ud.procId, remoteId: null, species: 'disk',
            phase: Math.random() * Math.PI * 2, trail: []
          });
        }
      }
    }
  }

  _updateParticles(dt) {
    const focus = this.hovered || this.selected;
    const pStyle = this.theme.particleStyle;
    const tailLen = pStyle === 'shard' ? 8 : 14;
    this.earth.group.updateWorldMatrix(true, false);

    for (let i = this.packets.length - 1; i >= 0; i--) {
      const pk = this.packets[i];
      pk.t += dt * pk.speed;
      if (pk.t >= 1) {
        if (pk.species === 'inbound' && this.viewMode !== 'globe' && Math.random() < 0.16) {
          const hitPos = this.pc.group.position.clone().add(new THREE.Vector3(0, -1.18, 0));
          this._spawnImpactRipple(hitPos, this.theme.inboundColor);
        }
        const pn = pk.procId ? this.procNodes.get(pk.procId) : null;
        if (pn) pn.pulse = Math.min(1, pn.pulse + 0.35);
        this.packets.splice(i, 1);
        continue;
      }

      // Smooth cubic ease-in-out velocity modulation along trajectories!
      const easedT = pStyle === 'shard' ? pk.t : easeInOutSine(pk.t);
      const u = pk.reverse ? 1 - easedT : easedT;

      let pos;
      if (pk.globeCurve) {
        pos = pk.globeCurve.getPoint(u).applyMatrix4(this.earth.group.matrixWorld);
      } else {
        pos = pk.worldCurve.getPoint(u);
      }

      // Theme-specific 3D trajectory physics!
      if (pStyle === 'helix') {
        // Bio-Neural organic corkscrew double-helix weave
        const env = Math.sin(pk.t * Math.PI);
        const spiral = pk.t * 18.0 + pk.phase;
        pos.x += Math.cos(spiral) * 0.22 * env;
        pos.y += Math.sin(spiral) * 0.22 * env;
      } else if (pStyle === 'comet') {
        // Subtle aerodynamic laminar shimmer
        const env = Math.sin(pk.t * Math.PI);
        pos.y += Math.sin(pk.t * 9.0 + pk.phase) * 0.06 * env;
      }

      pk.trail.unshift(pos);
      if (pk.trail.length > tailLen) pk.trail.pop();
    }

    // Write velvety multi-segment trails into single GPU buffer
    let ptr = 0;
    for (let i = 0; i < this.packets.length && ptr < this.maxPoints - tailLen; i++) {
      const pk = this.packets[i];
      let alphaMult = 1.0;
      if (focus) {
        if (focus.kind === 'process' && pk.procId !== focus.id) alphaMult = 0.12;
        if (focus.kind === 'remote' && pk.remoteId !== focus.id) alphaMult = 0.12;
      }

      for (let j = 0; j < pk.trail.length; j++) {
        const pt = pk.trail[j];
        const fade = 1 - j / pk.trail.length;
        this.pPos[ptr * 3] = pt.x;
        this.pPos[ptr * 3 + 1] = pt.y;
        this.pPos[ptr * 3 + 2] = pt.z;
        this.pCol[ptr * 3] = pk.color.r;
        this.pCol[ptr * 3 + 1] = pk.color.g;
        this.pCol[ptr * 3 + 2] = pk.color.b;
        this.pSize[ptr] = pk.size * (0.28 + fade * 0.92);
        this.pAlpha[ptr] = fade * fade * alphaMult;
        ptr++;
      }
    }

    for (let k = ptr; k < this.maxPoints; k++) this.pAlpha[k] = 0;
    const g = this.particleMesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
    g.attributes.aAlpha.needsUpdate = true;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());
    const dom = this.renderer.domElement;

    dom.addEventListener('pointermove', (e) => {
      const rect = dom.getBoundingClientRect();
      this.mousePx.x = e.clientX;
      this.mousePx.y = e.clientY;
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._raycast();
    });

    dom.addEventListener('pointerleave', () => {
      this.pointer.set(-9, -9);
      if (this.hovered) {
        this.hovered = null;
        dom.style.cursor = 'grab';
        if (this.callbacks.onHover) this.callbacks.onHover(null, 0, 0);
      }
    });

    let down = { x: 0, y: 0 };
    dom.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    dom.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      this._raycast();
      if (!this.hovered) {
        if (this.selected) {
          this.selected = null;
          if (this.callbacks.onSelect) this.callbacks.onSelect(null);
        }
        return;
      }

      // Intuitive Spatial Navigation!
      // Clicking Tbilisi Beacon on Earth flies smoothly back to your 3D PC!
      if (this.hovered.kind === 'home_beacon') {
        if (this.callbacks.onRequestView) this.callbacks.onRequestView('pc');
        return;
      }
      // Clicking Earth while in PC or Unified view flies straight into full 3D Earth Globe!
      if (this.hovered.kind === 'earth' && this.viewMode !== 'globe') {
        if (this.callbacks.onRequestView) this.callbacks.onRequestView('globe');
        return;
      }

      this.selected = { ...this.hovered };
      if (this.callbacks.onSelect) this.callbacks.onSelect(this.selected);
    });
  }

  _raycast() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = [];

    for (const n of this.procNodes.values()) targets.push(n.hitMesh);
    for (const p of this.earth.pinMeshes) targets.push(p);
    targets.push(this.earth.homeHitMesh);
    if (this.viewMode !== 'globe') {
      targets.push(this.pc.hitMesh);
      targets.push(this.earth.earthMesh);
    }

    const hits = this.raycaster.intersectObjects(targets, false);
    let found = null;
    if (hits.length > 0) {
      const ud = hits[0].object.userData;
      found = { kind: ud.kind, id: ud.id, data: (ud.kind === 'pc' || ud.kind === 'home_beacon') ? this.data : ud.data };
    }

    const prevKey = this.hovered ? `${this.hovered.kind}:${this.hovered.id}` : '';
    const nextKey = found ? `${found.kind}:${found.id}` : '';
    this.hovered = found;
    this.renderer.domElement.style.cursor = found ? 'pointer' : 'grab';

    if (prevKey !== nextKey || found) {
      if (this.callbacks.onHover) this.callbacks.onHover(found, this.mousePx.x, this.mousePx.y);
    }
  }

  resize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    this.composer.setSize(this.width, this.height);
  }

  _animate(now) {
    requestAnimationFrame((t) => this._animate(t));
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.time += dt;

    if (this.data) {
      const l = Math.min(1, dt * 5);
      this.smooth.cpu += (this.data.system.cpuPct - this.smooth.cpu) * l;
      this.smooth.ram += (this.data.system.ramPct - this.smooth.ram) * l;
      const gu = this.data.system.gpu ? this.data.system.gpu.utilPct : 0;
      const gt = this.data.system.gpu ? this.data.system.gpu.tempC : 45;
      this.smooth.gpu += (gu - this.smooth.gpu) * l;
      this.smooth.gpuTemp += (gt - this.smooth.gpuTemp) * l;
      const nt = this.data.network.rxBytesPerSec + this.data.network.txBytesPerSec;
      this.smooth.netNorm += (Math.min(1, Math.log10(1 + nt / 2048) / 4.2) - this.smooth.netNorm) * l;
      this.smooth.diskBps = (this.data.system.diskReadPerSec || 0) + (this.data.system.diskWritePerSec || 0);
    }

    // Smoothly morph PC & Earth transforms between Unified / PC / Globe views!
    const morph = Math.min(1, dt * 4.5);
    this.pc.group.position.lerp(this.pcTargetPos, morph);
    const curPcScale = this.pc.group.scale.x + (this.pcTargetScale - this.pc.group.scale.x) * morph;
    this.pc.group.scale.setScalar(curPcScale);
    this.pc.group.visible = curPcScale > 0.02;
    this.pc.group.rotation.y += (this.pcTargetRotY - this.pc.group.rotation.y) * morph;

    this.earth.group.position.lerp(this.earthTargetPos, morph);
    const curEScale = this.earth.group.scale.x + (this.earthTargetScale - this.earth.group.scale.x) * morph;
    this.earth.group.scale.setScalar(curEScale);
    if (this.viewMode === 'pc') {
      this.earth.group.rotation.y += dt * 0.08;
    } else {
      this.earth.group.rotation.y += (this.earthTargetRotY - this.earth.group.rotation.y) * morph;
    }

    // Starfield subtle drift
    this.starfield.rotation.y += dt * 0.012;

    // Smooth camera fly-through or subtle ambient cinematic float
    if (this.camTransition > 0) {
      this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 4.2));
      this.controls.target.lerp(this.camLookAt, Math.min(1, dt * 4.5));
      this.camTransition = Math.max(0, this.camTransition - dt * 0.85);
    } else if (!this.userDragging) {
      this.idleTimer += dt;
      if (this.idleTimer > 2.2) {
        if (this.viewMode === 'unified') {
          // Gentle horizontal cinema breathing so left PC & right Earth stay perfectly framed!
          this.camera.position.x = Math.sin(this.time * 0.22) * 1.45;
          this.camera.position.y = 4.4 + Math.cos(this.time * 0.18) * 0.45;
        } else {
          const spd = this.viewMode === 'globe' ? 0.05 : 0.085;
          const pos = this.camera.position;
          const c = Math.cos(spd * dt), s = Math.sin(spd * dt);
          const nx = pos.x * c - pos.z * s;
          const nz = pos.x * s + pos.z * c;
          pos.x = nx; pos.z = nz;
        }
      }
    }
    this.controls.update();

    // Update PC & Earth animations
    if (this.pc.group.visible) this.pc.update(dt, this.time, this.smooth, this.data);
    this.earth.update(dt, this.time);

    // Update App Nodes + Theme-specific animations
    const focus = this.hovered || this.selected;
    for (const n of this.procNodes.values()) {
      const floatY = Math.sin(this.time * 1.5 + n.angle * 2) * 0.14;
      n.group.position.x += (n.target.x - n.group.position.x) * Math.min(1, dt * 5);
      n.group.position.z += (n.target.z - n.group.position.z) * Math.min(1, dt * 5);
      n.group.position.y += (n.target.y + floatY - n.group.position.y) * Math.min(1, dt * 5);
      n.pulse = Math.max(0, n.pulse - dt * 2.5);

      if (n.animPart) {
        if (this.theme.nodeStyle === 'orb') n.animPart.rotation.y += dt * 1.8;
        else if (this.theme.nodeStyle === 'prism') n.animPart.rotation.z -= dt * 1.4;
        else n.animPart.rotation.z += dt * (0.9 + n.data.cpuPct * 0.03);
      }

      const isFocused = !focus || focus.kind === 'pc' || focus.kind === 'earth' ||
        (focus.kind === 'process' && focus.id === n.id) ||
        (focus.kind === 'remote' && (n.data.remoteGroupIds || []).includes(focus.id));
      const sc = (isFocused ? 1.0 : 0.80) + n.pulse * 0.08 + (focus && focus.id === n.id ? 0.12 : 0);
      n.group.scale.lerp(new THREE.Vector3(sc, sc, sc), Math.min(1, dt * 8));
      n.sprite.material.opacity = isFocused ? 1.0 : 0.24;
      n.label.material.opacity = isFocused ? 1.0 : 0.18;
    }

    // Update GLSL Flowing Conduit Shaders
    for (const c of this.conduits) {
      const ud = c.userData;
      ud.uniforms.uTime.value = this.time;
      if (ud.kind === 'net' && this.filter === 'system') {
        c.visible = false;
        continue;
      }
      c.visible = true;
      let op = this.theme.conduitOpacity;
      if (focus && focus.kind !== 'pc' && focus.kind !== 'earth') {
        const match = (focus.kind === 'process' && ud.procId === focus.id) ||
                      (focus.kind === 'remote' && ud.remoteId === focus.id);
        op = match ? 0.92 : 0.06;
      }
      ud.uniforms.uOpacity.value = op;
    }

    // Update impact ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.age += dt * 1.45;
      const s = 1 + rp.age * 7.2;
      rp.mesh.scale.set(s, s, 1);
      rp.mesh.material.opacity = Math.max(0, 0.72 * (1 - rp.age));
      if (rp.age >= 1) {
        this.ripplesGroup.remove(rp.mesh);
        rp.mesh.geometry.dispose();
        rp.mesh.material.dispose();
        this.ripples.splice(i, 1);
      }
    }

    this._spawnPackets(dt);
    this._updateParticles(dt);

    this.composer.render();
  }
}

function fmtShort(bps) {
  const v = Number(bps) || 0;
  if (v >= 1048576) return `${(v / 1048576).toFixed(1)} MB/s`;
  if (v >= 1024) return `${(v / 1024).toFixed(0)} KB/s`;
  return `${Math.round(v)} B/s`;
}
