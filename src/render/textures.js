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

/** Warm oak planks with dark grain, knots and near-black gaps between the boards. */
export const woodTexture = () =>
  cached('wood', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(7);
      const planks = 4;
      const pw = n / planks;
      for (let p = 0; p < planks; p++) {
        const base = [128 + r() * 30, 80 + r() * 16, 42 + r() * 10];
        g.fillStyle = `rgb(${base.map(Math.round).join(',')})`;
        g.fillRect(0, p * pw, n, pw);
        for (let k = 0; k < 9; k++) {
          const y = p * pw + 1 + r() * (pw - 2);
          g.fillStyle = r() > 0.55 ? '#4a2a12' : '#b88a54';
          g.fillRect(0, Math.floor(y), n, 1);
        }
        g.fillStyle = '#120804'; // the gap between boards
        g.fillRect(0, p * pw, n, 1);
        if (r() > 0.4) {
          g.fillStyle = '#3a1e0a';
          g.beginPath();
          g.ellipse(r() * n, p * pw + pw / 2, 3, 2, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
      speckle(g, n, r, 120, ['#2e1a0c', '#c09060', '#5a361a'], 1, 1);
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

/** Wrought iron: cold blue-grey, hammered and mottled, rusted only in a few deep pits. */
export const rustTexture = () =>
  cached('rust', () =>
    canvasTexture(32, (g, n) => {
      const r = rng(3);
      g.fillStyle = '#30353c';
      g.fillRect(0, 0, n, n);
      speckle(g, n, r, 70, ['#232629', '#424952', '#3a4048'], 1, 4); // hammer marks
      speckle(g, n, r, 18, ['#6e3818', '#8a4a1e', '#4a2410'], 1, 3); // a few rust pits
      speckle(g, n, r, 24, ['#8a949e', '#a4acb4'], 1, 1); // bright worn spots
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
      g.fillStyle = '#4a3818';
      g.fillRect(0, 0, n, n);
      for (let i = 0; i < 140; i++) {
        const shades = ['#a8842f', '#8a6a26', '#b89540', '#6e5420', '#9a7a34'];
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

/**
 * The stranger's coat: heavy dark wool in a deep brownish wine, hanging in vertical
 * folds (light ridges and dark hollows), with a woven speckle. Tiles round the coat.
 */
export const robeTexture = () =>
  cached('robe', () =>
    canvasTexture(128, (g, n) => {
      const r = rng(13);
      // folds: a few uneven bands of light and shadow running down the cloth
      for (let x = 0; x < n; x++) {
        const f = Math.sin((x / n) * Math.PI * 2 * 5 + Math.sin((x / n) * Math.PI * 2 * 2) * 1.3);
        const v = 0.5 + 0.5 * f;
        const c = [42 + 34 * v, 24 + 16 * v, 30 + 18 * v].map(Math.round);
        g.fillStyle = `rgb(${c.join(',')})`;
        g.fillRect(x, 0, 1, n);
      }
      // the folds gather and wander a little as they hang
      for (let i = 0; i < 18; i++) {
        const x = r() * n;
        g.strokeStyle = r() > 0.5 ? 'rgba(10, 4, 8, 0.45)' : 'rgba(120, 80, 84, 0.25)';
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + (r() - 0.5) * 10, n * 0.33, x + (r() - 0.5) * 10, n * 0.66, x + (r() - 0.5) * 8, n);
        g.stroke();
      }
      // woven speckle
      speckle(g, n, r, 700, ['rgba(0,0,0,0.25)', 'rgba(140,100,100,0.18)', 'rgba(60,30,40,0.3)'], 1, 1);
    }),
  );

/** Old skin for the stranger's hands: warm, with darker creases and faint veins. */
export const handTexture = () =>
  cached('hand', () =>
    canvasTexture(32, (g, n) => {
      const r = rng(19);
      g.fillStyle = '#c99c80';
      g.fillRect(0, 0, n, n);
      speckle(g, n, r, 120, ['#b8866a', '#d6ae94', '#a87a60'], 1, 2);
      g.strokeStyle = 'rgba(100, 50, 40, 0.45)';
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(0, r() * n);
        g.lineTo(n, r() * n);
        g.stroke();
      }
      g.strokeStyle = 'rgba(80, 90, 130, 0.25)'; // veins
      g.beginPath();
      g.moveTo(r() * n, 0);
      g.lineTo(r() * n, n);
      g.stroke();
    }),
  );

/**
 * The stranger's face: a crop of the Recueil d'Arras portrait of Bosch (c. 1550,
 * attributed to Jacques Le Boucq; public domain; see ASSETS.md), with his grey
 * hair carried round the back of the head. The face sits at the middle of the
 * texture, which faces the viewer.
 */
export const faceTexture = () =>
  cached('face', () => {
    const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/stranger-face.png`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  });

/**
 * Bruegel's face: a crop of Pieter Bruegel the Elder's pen drawing *The Painter and the Buyer*
 * (c. 1565; public domain; see ASSETS.md), the ink tinted to skin, the beard and the curls to a
 * greying brown. The face sits a little left of the middle (he looks out three-quarters).
 */
export const bruegelFaceTexture = () =>
  cached('bruegelFace', () => {
    const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/bruegel-face.png`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    return tex;
  });

/** The egg with hairline cracks, for a streak that has gone very far. */
export const crackedEggTexture = () =>
  cached('eggCracked', () => {
    const base = eggTexture().image;
    return canvasTexture(64, (g, n) => {
      g.drawImage(base, 0, 0);
      const r = rng(41);
      g.strokeStyle = '#2a1a10';
      for (let c = 0; c < 4; c++) {
        g.beginPath();
        let x = 16 + r() * 32;
        let y = 16 + r() * 32;
        g.moveTo(x, y);
        for (let s = 0; s < 7; s++) {
          x += (r() - 0.5) * 12;
          y += (r() - 0.5) * 12;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    });
  });

/** Spilled yolk streaked with blood, with a soft edge. */
export const yolkTexture = () =>
  cached('yolk', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(51);
      const c = n / 2;
      const grad = g.createRadialGradient(c, c, 2, c, c, c);
      grad.addColorStop(0, 'rgba(214, 140, 30, 1)');
      grad.addColorStop(0.45, 'rgba(190, 100, 24, 1)');
      grad.addColorStop(0.75, 'rgba(150, 30, 20, 0.95)');
      grad.addColorStop(1, 'rgba(90, 10, 10, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
      g.strokeStyle = 'rgba(120, 8, 8, 0.85)';
      g.lineWidth = 2;
      for (let s = 0; s < 7; s++) {
        g.beginPath();
        let x = c + (r() - 0.5) * 10;
        let y = c + (r() - 0.5) * 10;
        g.moveTo(x, y);
        const a = r() * Math.PI * 2;
        for (let k = 0; k < 5; k++) {
          x += Math.cos(a + (r() - 0.5)) * 5;
          y += Math.sin(a + (r() - 0.5)) * 5;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    }),
  );

/** A soft flame blob for fire sprites (white core; tinted per sprite). */
export const flameTexture = () =>
  cached('flame', () =>
    canvasTexture(32, (g, n) => {
      const grad = g.createRadialGradient(n / 2, n * 0.62, 1, n / 2, n * 0.55, n / 2);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.7)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(n / 2, 0);
      g.quadraticCurveTo(n, n * 0.6, n / 2, n);
      g.quadraticCurveTo(0, n * 0.6, n / 2, 0);
      g.fill();
    }),
  );

/**
 * The dim of the dark: clear in the middle (the light round the box), a soft dusky grey from
 * just past its edge outward. For a large plane laid on the ground; `inner`, `outer` are the
 * fade's radii as fractions of the plane's half-width.
 */
export const duskTexture = (inner, outer) =>
  cached(`dusk${inner}-${outer}`, () =>
    canvasTexture(128, (g, n) => {
      const grad = g.createRadialGradient(n / 2, n / 2, (n / 2) * inner, n / 2, n / 2, (n / 2) * outer);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(255,255,255,1)');
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
      // a little grit in it, like the ground's
      const r = rng(31);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.3})`;
        g.fillRect(Math.floor(r() * n), Math.floor(r() * n), 1, 1);
      }
    }),
  );

/** A soft round puff for smoke. */
export const puffTexture = () =>
  cached('puff', () =>
    canvasTexture(32, (g, n) => {
      const grad = g.createRadialGradient(n / 2, n / 2, 1, n / 2, n / 2, n / 2);
      grad.addColorStop(0, 'rgba(255,255,255,0.8)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
    }),
  );

/** Red and white goo, smeared, with a soft edge. */
export const gooTexture = () =>
  cached('goo', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(61);
      const c = n / 2;
      for (let i = 0; i < 26; i++) {
        const a = r() * Math.PI * 2;
        const d = r() * c * 0.7;
        const rad = 3 + r() * 8;
        const grad = g.createRadialGradient(c + Math.cos(a) * d, c + Math.sin(a) * d, 0, c + Math.cos(a) * d, c + Math.sin(a) * d, rad);
        const white = r() > 0.6;
        grad.addColorStop(0, white ? 'rgba(236, 228, 214, 0.95)' : 'rgba(170, 16, 18, 0.95)');
        grad.addColorStop(1, white ? 'rgba(236, 228, 214, 0)' : 'rgba(120, 8, 10, 0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, n, n);
      }
    }),
  );

/**
 * Dirty bandages, wound round and round: off-white strips with darker edges, brown and
 * rust stains, and here and there a slit of red skin showing through.
 */
export const bandageTexture = () =>
  cached('bandage', () =>
    canvasTexture(64, (g, n) => {
      const r = rng(23);
      g.fillStyle = '#c8bc9a';
      g.fillRect(0, 0, n, n);
      // strips wound at a slant
      for (let i = -n; i < n * 2; i += 7) {
        g.strokeStyle = '#8a7c5c';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i - n * 0.35, n);
        g.stroke();
        g.strokeStyle = 'rgba(240, 232, 210, 0.5)';
        g.beginPath();
        g.moveTo(i + 2, 0);
        g.lineTo(i + 2 - n * 0.35, n);
        g.stroke();
      }
      // grime and old blood
      for (let i = 0; i < 14; i++) {
        const c = ['rgba(90, 62, 30, 0.45)', 'rgba(110, 30, 20, 0.4)', 'rgba(60, 50, 30, 0.35)'][Math.floor(r() * 3)];
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(r() * n, r() * n, 2 + r() * 6, 1 + r() * 4, r() * 3, 0, Math.PI * 2);
        g.fill();
      }
      // glimpses of red skin between the wrappings
      for (let i = 0; i < 5; i++) {
        g.fillStyle = '#a8140c';
        const x = r() * n;
        const y = r() * n;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 6, y - 1);
        g.lineTo(x + 5, y + 1.5);
        g.lineTo(x - 1, y + 2);
        g.fill();
      }
      speckle(g, n, r, 120, ['rgba(0,0,0,0.15)', 'rgba(255,250,230,0.2)'], 1, 1);
    }),
  );

/** A page of an old book: cream, ruled with lines of dark blackletter scrawl, a red initial. */
export const pageTexture = (seed = 1) =>
  cached(`page${seed}`, () =>
    canvasTexture(64, (g, n) => {
      const r = rng(seed * 17 + 3);
      g.fillStyle = '#e8dcb8';
      g.fillRect(0, 0, n, n);
      speckle(g, n, r, 60, ['rgba(120,90,40,0.25)', 'rgba(90,70,30,0.2)'], 1, 2);
      // the red initial
      g.fillStyle = '#a8141c';
      g.fillRect(6, 7, 9, 10);
      g.fillStyle = '#e8dcb8';
      g.fillRect(9, 10, 3, 4);
      // lines of text
      g.fillStyle = 'rgba(30, 20, 14, 0.85)';
      for (let y = 8; y < n - 6; y += 5) {
        let x = y < 18 ? 18 : 6;
        while (x < n - 8) {
          const w = 2 + Math.floor(r() * 7);
          g.fillRect(x, y, Math.min(w, n - 6 - x), 2);
          x += w + 1 + Math.floor(r() * 2);
        }
      }
    }),
  );

/** A ball's leather: red and cream in bands, stitched. */
export const ballTexture = () =>
  cached('ball', () =>
    canvasTexture(32, (g, n) => {
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#e6d6a8' : '#a81c18';
        g.fillRect(0, (i * n) / 4, n, n / 4);
      }
      g.fillStyle = 'rgba(40,20,10,0.6)';
      for (let i = 1; i < 4; i++) for (let x = 0; x < n; x += 3) g.fillRect(x, (i * n) / 4 - 1, 1, 2);
    }),
  );

/** A sigil: a glyph of glowing strokes on black (for an additive sprite). New each time. */
export function sigilTexture(seed = 1) {
  return canvasTexture(64, (g, n) => {
    const r = rng(seed);
    g.fillStyle = '#000';
    g.fillRect(0, 0, n, n);
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.lineCap = 'round';
    const c = n / 2;
    // a ring, or part of one
    g.beginPath();
    const a0 = r() * Math.PI * 2;
    g.arc(c, c, n * 0.36, a0, a0 + Math.PI * (1.2 + r() * 0.8));
    g.stroke();
    // strokes across it
    for (let i = 0; i < 3 + Math.floor(r() * 3); i++) {
      g.beginPath();
      const a = r() * Math.PI * 2;
      const b = a + Math.PI * (0.5 + r());
      g.moveTo(c + Math.cos(a) * n * 0.3, c + Math.sin(a) * n * 0.3);
      if (r() < 0.5) g.lineTo(c + (r() - 0.5) * n * 0.2, c + (r() - 0.5) * n * 0.2);
      g.lineTo(c + Math.cos(b) * n * 0.3, c + Math.sin(b) * n * 0.3);
      g.stroke();
    }
    // dots
    g.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) {
      const a = r() * Math.PI * 2;
      g.beginPath();
      g.arc(c + Math.cos(a) * n * 0.42, c + Math.sin(a) * n * 0.42, 2.5, 0, Math.PI * 2);
      g.fill();
    }
  });
}
