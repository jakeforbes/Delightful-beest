// Procedural placeholder textures, painted on small canvases in a Bosch-ish
// palette. They stand in until real public-domain Bosch/Bruegel crops are added
// (see ASSETS.md). Small and nearest-filtered for the PS1 look.

import * as THREE from 'three';

/** Small seeded random generator, so textures look the same every run. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(size, paint, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  paint(g, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function speckle(g, size, r, count, colors, min = 1, max = 2) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    const s = min + r() * (max - min);
    g.fillRect(Math.floor(r() * size), Math.floor(r() * size), s, s);
  }
}

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

/** Dark umber planks with grain and knots. */
export const woodTexture = () =>
  cached('wood', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(7);
      const planks = 4;
      const pw = n / planks;
      for (let p = 0; p < planks; p++) {
        const base = [74 + r() * 18, 46 + r() * 10, 26 + r() * 8];
        g.fillStyle = `rgb(${base.map(Math.round).join(',')})`;
        g.fillRect(0, p * pw, n, pw);
        for (let k = 0; k < 9; k++) {
          const y = p * pw + 1 + r() * (pw - 2);
          g.fillStyle = r() > 0.5 ? '#3a2414' : '#7d5a34';
          g.fillRect(0, Math.floor(y), n, 1);
        }
        g.fillStyle = '#1b0f07';
        g.fillRect(0, p * pw, n, 1);
        if (r() > 0.4) {
          g.fillStyle = '#2a170a';
          g.beginPath();
          g.ellipse(r() * n, p * pw + pw / 2, 3, 2, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      speckle(g, n, r, 120, ['#24150b', '#8a6a44', '#4a2e18'], 1, 1);
    }),
  );

/** Darker wood for the inside of the box. */
export const innerWoodTexture = () =>
  cached('innerWood', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(11);
      g.fillStyle = '#2b1a0e';
      g.fillRect(0, 0, n, n);
      for (let k = 0; k < 30; k++) {
        g.fillStyle = r() > 0.5 ? '#1a0f07' : '#3d2614';
        g.fillRect(0, Math.floor(r() * n), n, 1);
      }
    }),
  );

/** Rusty iron. */
export const rustTexture = () =>
  cached('rust', () =>
    canvasTexture(32, (g, n) => {
      const r = rng(3);
      g.fillStyle = '#3b3430';
      g.fillRect(0, 0, n, n);
      speckle(g, n, r, 90, ['#7a3a16', '#9c5420', '#5b2a12', '#2a2420'], 1, 4);
      speckle(g, n, r, 30, ['#b8743a', '#6d6560'], 1, 1);
    }),
  );

/** Pale bone-cream egg with brown speckles and faint veins. */
export const eggTexture = () =>
  cached('egg', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(21);
      g.fillStyle = '#d9cbb0';
      g.fillRect(0, 0, n, n);
      speckle(g, n, r, 160, ['#cdbb9c', '#e4d8c2', '#c7b08c'], 1, 3);
      g.strokeStyle = 'rgba(150, 70, 70, 0.35)';
      for (let v = 0; v < 5; v++) {
        g.beginPath();
        let x = r() * n;
        let y = r() * n;
        g.moveTo(x, y);
        for (let s = 0; s < 6; s++) {
          x += (r() - 0.5) * 14;
          y += (r() - 0.5) * 14;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      speckle(g, n, r, 50, ['#6b4528', '#4a2c18', '#8a5a34'], 1, 2);
    }),
  );

/** Straw: tangled yellow strands. */
export const strawTexture = () =>
  cached('straw', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(5);
      g.fillStyle = '#6b5222';
      g.fillRect(0, 0, n, n);
      for (let i = 0; i < 140; i++) {
        const shades = ['#c9a44a', '#a8842f', '#e0c06a', '#8a6a26', '#b89540'];
        g.strokeStyle = shades[Math.floor(r() * shades.length)];
        g.beginPath();
        const x = r() * n;
        const y = r() * n;
        const a = r() * Math.PI;
        const l = 6 + r() * 16;
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    }),
  );

/** Dark earth for the ground of the void. */
export const groundTexture = () =>
  cached('ground', () =>
    canvasTexture(
      64,
      (g, n) => {
        const r = rng(9);
        g.fillStyle = '#1c140d';
        g.fillRect(0, 0, n, n);
        speckle(g, n, r, 400, ['#140e09', '#2a1e14', '#231910', '#33261a'], 1, 3);
      },
      6,
    ),
  );

/** Coarse dark cloth for the stranger's robe. */
export const robeTexture = () =>
  cached('robe', () =>
    canvasTexture(32, (g, n) => {
      const r = rng(13);
      g.fillStyle = '#2a1f2a';
      g.fillRect(0, 0, n, n);
      for (let x = 0; x < n; x += 3) {
        g.fillStyle = r() > 0.5 ? '#1a121a' : '#3a2b36';
        g.fillRect(x, 0, 1, n);
      }
    }),
  );

/** Weathered face for the stranger. */
export const faceTexture = () =>
  cached('face', () =>
    canvasTexture(32, (g, n) => {
      const r = rng(17);
      g.fillStyle = '#b58f6e';
      g.fillRect(0, 0, n, n);
      speckle(g, n, r, 60, ['#9c765a', '#c8a080', '#8a6248'], 1, 2);
      // eyes and a long mouth, roughly where the front of the sphere maps
      g.fillStyle = '#1a0d08';
      g.fillRect(12, 13, 2, 2);
      g.fillRect(18, 13, 2, 2);
      g.fillRect(13, 20, 6, 1);
    }),
  );
