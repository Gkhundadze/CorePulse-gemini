'use strict';

// 3 Distinct Cinema-Grade Visual Worlds (Geometry + Earth Shader + Particle Physics + HUD Palette)

export const THEMES = {
  studio: {
    id: 'studio',
    ka: 'სტუდია',
    en: 'Studio Realism',
    icon: '🌌',
    bgHex: 0x040711,
    fogDensity: 0.011,
    bloomStrength: 0.72,
    bloomRadius: 0.48,
    bloomThreshold: 0.28,
    inboundColor: 0x38bdf8,
    outboundColor: 0xfb7185,
    cpuColor: 0x818cf8,
    diskColor: 0x34d399,
    alertColor: 0xfbbf24,
    atmoColor: 0x38bdf8,
    earthMode: 0,      // 0 = NASA Day/Night Realism
    nodeStyle: 'tile', // Beveled VisionOS glass tiles
    particleStyle: 'comet', // Velvety laminar plasma comets
    conduitOpacity: 0.44
  },
  neural: {
    id: 'neural',
    ka: 'ნეირონი',
    en: 'Bio-Neural',
    icon: '🧬',
    bgHex: 0x020c10,
    fogDensity: 0.013,
    bloomStrength: 0.92,
    bloomRadius: 0.62,
    bloomThreshold: 0.20,
    inboundColor: 0x2dd4bf,
    outboundColor: 0xfbbf24,
    cpuColor: 0x10b981,
    diskColor: 0xa3e635,
    alertColor: 0xf43f5e,
    atmoColor: 0x10b981,
    earthMode: 1,      // 1 = Bioluminescent Aurora Earth
    nodeStyle: 'orb',  // Breathing organic glass orbs + satellites
    particleStyle: 'helix', // Double-helix corkscrew organic pulses
    conduitOpacity: 0.48
  },
  holo: {
    id: 'holo',
    ka: 'ჰოლოგრამა',
    en: 'Cyber Holo',
    icon: '⚡',
    bgHex: 0x05030e,
    fogDensity: 0.014,
    bloomStrength: 1.05,
    bloomRadius: 0.42,
    bloomThreshold: 0.18,
    inboundColor: 0x00f5ff,
    outboundColor: 0xff2e93,
    cpuColor: 0xffcc00,
    diskColor: 0x00ff9d,
    alertColor: 0xff5500,
    atmoColor: 0x00f5ff,
    earthMode: 2,        // 2 = Tactical Laser-Scanned Hologram Globe + 3D City Towers
    nodeStyle: 'prism',  // Rotating geometric hex-prisms + laser brackets
    particleStyle: 'shard', // High-speed digital packet shards
    conduitOpacity: 0.55
  }
};
