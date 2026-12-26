'use strict';

import * as THREE from 'three';
import { createLabelSprite, updateLabelSprite } from './icons-sprites.js';

// Photorealistic 2K NASA Blue Marble + Night City Lights + Specular Ocean + Cloud Layer + Rayleigh Atmosphere
// Supports 3 distinct visual themes (Studio Realism / Bio-Neural Aurora / Cyber-Matrix Holo)

const EARTH_VERT = `
  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;
  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vPosWorld = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const EARTH_FRAG = `
  uniform sampler2D uDayTex;
  uniform sampler2D uNightTex;
  uniform sampler2D uSpecTex;
  uniform vec3 uSunDir;
  uniform float uThemeMode; // 0 = studio realism, 1 = bio-neural aurora, 2 = cyber holo
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vPosWorld;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(cameraPosition - vPosWorld);

    vec3 dayCol = texture2D(uDayTex, vUv).rgb;
    vec3 nightCol = texture2D(uNightTex, vUv).rgb;
    float oceanMask = texture2D(uSpecTex, vUv).r;

    float ndl = dot(N, L);
    // Smooth cinematic terminator: warm twilight band between daylight and city lights
    float dayFactor = smoothstep(-0.18, 0.36, ndl);
    float nightFactor = smoothstep(0.18, -0.25, ndl);
    float twilight = exp(-pow((ndl + 0.02) * 5.2, 2.0));

    // Sun specular glint exclusively on oceans
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * oceanMask * max(0.0, ndl) * 0.65;

    // Fresnel atmospheric rim scatter
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);

    vec3 finalCol;

    if (uThemeMode < 0.5) {
      // THEME 0: STUDIO REALISM — NASA Blue Marble + Golden Night City Lights + Twilight Rim
      vec3 litDay = dayCol * (0.28 + 0.95 * max(0.0, ndl)) + vec3(0.45, 0.72, 1.0) * spec;
      vec3 cityGlow = nightCol * vec3(1.55, 1.18, 0.72) * (0.55 + 1.15 * nightFactor);
      vec3 baseNight = dayCol * vec3(0.08, 0.14, 0.26) * (1.0 - dayFactor);
      finalCol = mix(baseNight, litDay, dayFactor) + cityGlow;
      finalCol += vec3(0.95, 0.42, 0.18) * twilight * 0.16;
      finalCol += vec3(0.22, 0.68, 1.0) * fresnel * 0.55;
    } else if (uThemeMode < 1.5) {
      // THEME 1: BIO-NEURAL — Deep Abyssal Emerald Earth + Bioluminescent Teal City Veins + Aurora
      float landLum = dot(dayCol, vec3(0.3, 0.59, 0.11));
      vec3 deepSea = vec3(0.015, 0.075, 0.095);
      vec3 bioLand = vec3(0.04, 0.24, 0.22) * (0.45 + landLum * 1.4);
      vec3 surface = mix(bioLand, deepSea, oceanMask * 0.85) * (0.45 + 0.65 * max(0.0, ndl));
      vec3 bioCities = nightCol * vec3(0.35, 1.65, 1.15) * 1.45;
      float aurora = sin(vUv.x * 24.0 + uTime * 1.4) * smoothstep(0.62, 0.92, abs(vUv.y * 2.0 - 1.0));
      finalCol = surface + bioCities + vec3(0.15, 0.95, 0.62) * fresnel * 0.68;
      finalCol += vec3(0.1, 0.85, 0.55) * max(0.0, aurora) * 0.35;
    } else {
      // THEME 2: CYBER-HOLO — Tactical Dark Carbon Globe + Scanline Grid + Crisp Neon Continents
      float landMask = 1.0 - oceanMask;
      float gridLon = smoothstep(0.96, 1.0, abs(sin(vUv.x * 3.14159 * 36.0)));
      float gridLat = smoothstep(0.96, 1.0, abs(sin(vUv.y * 3.14159 * 18.0)));
      float grid = max(gridLon, gridLat) * 0.28;
      float scan = smoothstep(0.94, 1.0, sin(vUv.y * 45.0 - uTime * 3.2)) * 0.18;

      vec3 holoBase = mix(vec3(0.02, 0.04, 0.10), vec3(0.05, 0.22, 0.36), landMask);
      vec3 holoCities = nightCol * vec3(0.2, 1.45, 1.85) * 1.65;
      finalCol = holoBase + holoCities + vec3(0.0, 0.95, 1.0) * (grid + scan + fresnel * 0.85);
    }

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const ATMO_VERT = `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const ATMO_FRAG = `
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = dot(normalize(vNormal), normalize(vView));
    float rim = pow(clamp(1.0 - abs(d), 0.0, 1.0), 3.4);
    gl_FragColor = vec4(uColor, rim * 0.72);
  }
`;

export function latLonToGlobeVec3(lat, lon, radius) {
  // Matches Three.js SphereGeometry equirectangular UV mapping pixel-for-pixel!
  const latR = lat * (Math.PI / 180);
  const lonR = lon * (Math.PI / 180);
  return new THREE.Vector3(
    radius * Math.cos(latR) * Math.cos(lonR),
    radius * Math.sin(latR),
    -radius * Math.cos(latR) * Math.sin(lonR)
  );
}

export class PhotorealisticEarth {
  constructor(radius = 4.35) {
    this.radius = radius;
    this.group = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.arcs = [];
    this.pinMeshes = [];
    this.themeId = 'studio';

    const loader = new THREE.TextureLoader();
    const dayTex = loader.load('/textures/earth_day.jpg');
    const nightTex = loader.load('/textures/earth_night.jpg');
    const specTex = loader.load('/textures/earth_specular.jpg');
    const cloudTex = loader.load('/textures/earth_clouds.png');

    dayTex.colorSpace = THREE.SRGBColorSpace;
    nightTex.colorSpace = THREE.SRGBColorSpace;
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    [dayTex, nightTex, specTex, cloudTex].forEach((t) => { t.anisotropy = 8; });

    // 1. Custom GLSL Photorealistic Earth Sphere
    this.earthUniforms = {
      uDayTex: { value: dayTex },
      uNightTex: { value: nightTex },
      uSpecTex: { value: specTex },
      // Sun positioned over West Atlantic / Europe twilight so Georgia & Europe city lights shine clearly alongside realistic blue oceans!
      uSunDir: { value: new THREE.Vector3(0.62, 0.35, 0.70).normalize() },
      uThemeMode: { value: 0.0 },
      uTime: { value: 0.0 }
    };

    const earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERT,
      fragmentShader: EARTH_FRAG,
      uniforms: this.earthUniforms
    });

    this.earthMesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 72, 54), earthMat);
    this.earthMesh.userData = { kind: 'earth', id: 'earth' };
    this.group.add(this.earthMesh);

    // 2. Real Drifting 3D Cloud Layer
    this.cloudMat = new THREE.MeshLambertMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.014, 56, 42), this.cloudMat);
    this.group.add(this.cloudMesh);

    // 3. Rayleigh Fresnel Atmospheric Halo
    this.atmoUniforms = { uColor: { value: new THREE.Color(0x38bdf8) } };
    const atmoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.135, 56, 42),
      new THREE.ShaderMaterial({
        vertexShader: ATMO_VERT,
        fragmentShader: ATMO_FRAG,
        uniforms: this.atmoUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide
      })
    );
    this.group.add(atmoMesh);

    // 4. Subtle Equatorial Holographic Orbit Ring around Earth
    this.orbitRing = new THREE.Mesh(
      new THREE.RingGeometry(radius * 1.24, radius * 1.26, 96),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
    );
    this.orbitRing.rotation.x = Math.PI * 0.46;
    this.group.add(this.orbitRing);

    // 5. Tbilisi, Georgia Home Beacon (41.715°N, 44.827°E) — clickable to fly back to 3D PC!
    this.homeLocal = latLonToGlobeVec3(41.7151, 44.8271, radius * 1.018);

    const homeCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 18, 18),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    homeCore.position.copy(this.homeLocal);
    homeCore.userData = { kind: 'home_beacon', id: 'pc' };
    this.group.add(homeCore);
    this.homeHitMesh = homeCore;

    // Vertical golden beacon beam rising from Tbilisi
    const homeNorm = this.homeLocal.clone().normalize();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.045, 0.72, 12),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.78 })
    );
    beam.position.copy(this.homeLocal).addScaledVector(homeNorm, 0.36);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), homeNorm);
    this.group.add(beam);

    this.homeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    this.homeRing.position.copy(this.homeLocal).multiplyScalar(1.008);
    this.homeRing.lookAt(this.homeLocal.clone().multiplyScalar(2));
    this.group.add(this.homeRing);

    this.homeLabel = createLabelSprite('🇬🇪 თბილისი', 'ჩემი PC · კლიკი', '#fbbf24');
    this.homeLabel.position.copy(this.homeLocal).multiplyScalar(1.22);
    this.homeLabel.scale.set(2.45, 0.61, 1);
    this.group.add(this.homeLabel);

    this.group.add(this.dynamicGroup);
  }

  applyTheme(theme) {
    this.themeId = theme.id;
    this.earthUniforms.uThemeMode.value = theme.earthMode;
    this.atmoUniforms.uColor.value.setHex(theme.atmoColor);
    this.orbitRing.material.color.setHex(theme.atmoColor);
    this.orbitRing.material.opacity = theme.id === 'holo' ? 0.38 : 0.16;
    this.cloudMat.opacity = theme.id === 'studio' ? 0.36 : (theme.id === 'neural' ? 0.22 : 0.08);
  }

  setLang(lang) {
    updateLabelSprite(
      this.homeLabel,
      lang === 'ka' ? '🇬🇪 თბილისი' : '🇬🇪 Tbilisi',
      lang === 'ka' ? 'ჩემი PC · კლიკი' : 'MY PC · CLICK',
      '#fbbf24'
    );
  }

  getHomeWorldPos() {
    this.group.updateWorldMatrix(true, false);
    return this.homeLocal.clone().applyMatrix4(this.group.matrixWorld);
  }

  getDestinationWorldPos(lat, lon) {
    this.group.updateWorldMatrix(true, false);
    const local = latLonToGlobeVec3(lat, lon, this.radius * 1.02);
    return local.applyMatrix4(this.group.matrixWorld);
  }

  rebuildArcs(remotes, showLabels = true) {
    while (this.dynamicGroup.children.length > 0) {
      const ch = this.dynamicGroup.children.pop();
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material && !ch.isSprite) ch.material.dispose();
    }
    this.arcs = [];
    this.pinMeshes = [];

    const geoRemotes = (remotes || []).filter((r) => r.hasGeo);
    const R = this.radius;

    geoRemotes.forEach((rem) => {
      const dest = latLonToGlobeVec3(rem.lat, rem.lon, R * 1.018);
      const dist = this.homeLocal.distanceTo(dest);
      if (dist < 0.2) return;

      const destNorm = dest.clone().normalize();
      const mid = this.homeLocal.clone().add(dest).multiplyScalar(0.5).normalize()
        .multiplyScalar(R + Math.min(3.1, 0.72 + dist * 0.27));

      const curve = new THREE.QuadraticBezierCurve3(this.homeLocal, mid, dest);

      // Real 3D Glowing Volumetric Tube Conduit (not a jagged 1px line!)
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 44, 0.022, 6, false),
        new THREE.MeshBasicMaterial({
          color: rem.color,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      tube.userData = { remoteId: rem.id };
      this.dynamicGroup.add(tube);

      // Glowing Destination Beacon Sphere + 3D Traffic Tower Pillar
      const trafficScale = Math.min(1.5, 0.25 + Math.log10(1 + (rem.rxBytesPerSec + rem.txBytesPerSec) / 2048) * 0.34);
      const towerH = this.themeId === 'holo' ? trafficScale * 0.95 : trafficScale * 0.42;
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.055, towerH, 10),
        new THREE.MeshBasicMaterial({ color: rem.color, transparent: true, opacity: 0.85 })
      );
      tower.position.copy(dest).addScaledVector(destNorm, towerH * 0.5);
      tower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), destNorm);
      this.dynamicGroup.add(tower);

      const pin = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 14, 14),
        new THREE.MeshBasicMaterial({ color: rem.color })
      );
      pin.position.copy(dest);
      pin.userData = { kind: 'remote', id: rem.id, data: rem };
      this.dynamicGroup.add(pin);
      this.pinMeshes.push(pin);

      // Larger invisible hitbox for effortless clicking
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 10, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.copy(dest);
      hit.userData = { kind: 'remote', id: rem.id, data: rem };
      this.dynamicGroup.add(hit);
      this.pinMeshes.push(hit);

      if (showLabels) {
        const sub = rem.rxBytesPerSec > 1024 ? `${rem.label} · ↓ ${fmtShort(rem.rxBytesPerSec)}` : rem.label;
        const lbl = createLabelSprite(`${rem.flag || '🌐'} ${rem.city || rem.country || rem.label}`, sub, rem.color);
        lbl.position.copy(dest).multiplyScalar(1.17);
        lbl.scale.set(2.3, 0.57, 1);
        this.dynamicGroup.add(lbl);
      }

      this.arcs.push({ curve, rem, destLocal: dest, tube });
    });
  }

  update(dt, time) {
    this.earthUniforms.uTime.value = time;
    this.cloudMesh.rotation.y += dt * 0.018;
    this.orbitRing.rotation.z += dt * 0.08;
    const pulse = 1 + Math.sin(time * 4.2) * 0.28;
    this.homeRing.scale.set(pulse, pulse, 1);
  }
}

function fmtShort(bps) {
  const v = Number(bps) || 0;
  if (v >= 1048576) return `${(v / 1048576).toFixed(1)} MB/s`;
  if (v >= 1024) return `${(v / 1024).toFixed(0)} KB/s`;
  return `${Math.round(v)} B/s`;
}
