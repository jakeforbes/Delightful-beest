// Bruegel's portrait of the player (5.6f): a low-fi 2D "Bruegel" filter over a likeness. The
// likeness is a frame from the phone's front camera, or, with no camera (or it refused), a
// view of the beest rendered for the purpose. All of it is done here on the phone; nothing is
// sent anywhere or kept: the painting lives only as long as his visit.
//
// The filter, on a tiny canvas (tuning.bruegel.paintW × paintH, 4:5):
//   1. cropped to 4:5 about the middle (and mirrored, for a selfie), smoothed down to size;
//   2. levels stretched (on the light, all channels alike), and warmed toward his earth colours;
//   3. each pixel matched to a small Bruegel palette (umbers, ochres, flesh, lead white, sap
//      green, vermilion, slate blue), through a 4 × 4 ordered dither: the PS1 look;
//   4. pen lines where the light changes sharply, in dark umber, as in his drawings;
//   5. blown up without smoothing, then over it all a canvas weave, a few fine cracks, a
//      yellowed varnish and a darkened edge.

import { tuning } from '../tuning.js';

// his colours: from the Peasant Wedding and the Hunters in the Snow
const PALETTE = [
  [26, 19, 13], // bone black
  [60, 40, 26], // dark umber
  [102, 68, 40], // burnt umber
  [148, 102, 56], // raw sienna
  [196, 150, 84], // yellow ochre
  [212, 164, 124], // flesh
  [236, 204, 166], // light flesh
  [234, 226, 204], // lead white
  [126, 120, 104], // warm grey
  [72, 82, 54], // dark green
  [116, 124, 74], // sap green
  [152, 46, 30], // vermilion
  [94, 30, 24], // madder
  [68, 84, 100], // slate blue
  [140, 150, 150], // winter sky
];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function nearest(r, g, b) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < PALETTE.length; i++) {
    const p = PALETTE[i];
    const rm = (r + p[0]) / 2;
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; // ("redmean": nearer how the eye sees)
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return PALETTE[best];
}

/**
 * Paint `src` (a video, canvas or image, `sw` × `sh`) as Bruegel would, low-fi. `mirror` for a
 * selfie. Returns a canvas `scale` times the painting's size.
 */
export function paintPortrait(src, sw, sh, { mirror = false, scale = 4 } = {}) {
  const W = tuning.bruegel.paintW;
  const H = tuning.bruegel.paintH;
  // 1. the likeness, 4:5 about the middle (a little above it: the face), smoothed down
  const small = document.createElement('canvas');
  small.width = W;
  small.height = H;
  const c = small.getContext('2d', { willReadFrequently: true });
  let cw = sw;
  let ch = (sw * H) / W;
  if (ch > sh) {
    ch = sh;
    cw = (sh * W) / H;
  }
  const cx = (sw - cw) / 2;
  const cy = Math.max(0, Math.min(sh - ch, (sh - ch) * 0.4));
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  if (mirror) {
    c.translate(W, 0);
    c.scale(-1, 1);
  }
  c.drawImage(src, cx, cy, cw, ch, 0, 0, W, H);
  c.setTransform(1, 0, 0, 1, 0, 0);
  const img = c.getImageData(0, 0, W, H);
  const d = img.data;
  // 2. levels, on the light (the same for all three channels, so the colours keep their balance):
  // its 2nd to 98th centile stretched to the full range; then warmed
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[Math.round(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2])]++;
  let acc = 0;
  let a = 0;
  while (a < 255 && (acc += hist[a]) < W * H * 0.02) a++;
  acc = 0;
  let b2 = 255;
  while (b2 > 0 && (acc += hist[b2]) < W * H * 0.02) b2--;
  const lo = [a, a, a];
  const hi = [Math.max(a + 40, b2), Math.max(a + 40, b2), Math.max(a + 40, b2)];
  const lum = new Float32Array(W * H);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    let r = ((d[i] - lo[0]) / (hi[0] - lo[0])) * 255;
    let g = ((d[i + 1] - lo[1]) / (hi[1] - lo[1])) * 255;
    let b = ((d[i + 2] - lo[2]) / (hi[2] - lo[2])) * 255;
    r = r * 1.06 + 6;
    g = g * 0.98 + 2;
    b = b * 0.84;
    d[i] = Math.max(0, Math.min(255, r));
    d[i + 1] = Math.max(0, Math.min(255, g));
    d[i + 2] = Math.max(0, Math.min(255, b));
    lum[p] = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
  }
  // 4 (found first, on the smooth likeness). the pen lines: where the light changes sharply
  const edge = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const L = (dx, dy) => lum[(y + dy) * W + x + dx];
      const gx = L(1, -1) + 2 * L(1, 0) + L(1, 1) - L(-1, -1) - 2 * L(-1, 0) - L(-1, 1);
      const gy = L(-1, 1) + 2 * L(0, 1) + L(1, 1) - L(-1, -1) - 2 * L(0, -1) - L(1, -1);
      edge[y * W + x] = Math.hypot(gx, gy);
    }
  }
  // 3. to his palette, dithered
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const t = (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * 28;
      let [r, g, b] = nearest(d[i] + t, d[i + 1] + t, d[i + 2] + t);
      const e = edge[y * W + x];
      if (e > 150) {
        const k = Math.min(0.8, (e - 150) / 200);
        r += (48 - r) * k;
        g += (30 - g) * k;
        b += (20 - b) * k;
      }
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  // 5. blown up, and the weave, the cracks, the varnish, the darkened edge
  const out = document.createElement('canvas');
  out.width = W * scale;
  out.height = H * scale;
  const o = out.getContext('2d');
  o.imageSmoothingEnabled = false;
  o.drawImage(small, 0, 0, out.width, out.height);
  const top = o.getImageData(0, 0, out.width, out.height);
  const q = top.data;
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const i = (y * out.width + x) * 4;
      const weave = (x % 3 === 0 ? -7 : 0) + (y % 3 === 0 ? -5 : 0) + (Math.random() - 0.5) * 8;
      const nx = x / out.width - 0.5;
      const ny = y / out.height - 0.5;
      const v = 1 - Math.min(0.45, (nx * nx + ny * ny) * 1.4);
      q[i] = Math.max(0, Math.min(255, (q[i] + weave) * v * 1.0));
      q[i + 1] = Math.max(0, Math.min(255, (q[i + 1] + weave) * v * 0.95));
      q[i + 2] = Math.max(0, Math.min(255, (q[i + 2] + weave) * v * 0.78));
    }
  }
  o.putImageData(top, 0, 0);
  o.strokeStyle = 'rgba(30, 20, 12, 0.28)';
  o.lineWidth = 1;
  for (let k = 0; k < 9; k++) {
    let x = Math.random() * out.width;
    let y = Math.random() * out.height;
    o.beginPath();
    o.moveTo(x, y);
    for (let j = 0; j < 6; j++) {
      x += (Math.random() - 0.5) * 30;
      y += (Math.random() - 0.5) * 30;
      o.lineTo(x, y);
    }
    o.stroke();
  }
  return out;
}

/**
 * With no camera: the beest, as he sees it. Renders the scene from a little in front of it and
 * above, into the painting's size, and reads it back as a canvas to paint from.
 */
export function beestLikeness(renderer, scene, beest, THREE) {
  const W = tuning.bruegel.paintW * 2;
  const H = tuning.bruegel.paintH * 2;
  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const cam = new THREE.PerspectiveCamera(38, W / H, 0.01, 20);
  const p = beest.pos;
  const h = beest.heading ?? 0; // (forward is (cos h, 0, −sin h))
  cam.position.set(p.x + Math.cos(h) * 0.34, p.y + 0.16, p.z - Math.sin(h) * 0.34);
  cam.lookAt(p.x, p.y + 0.08, p.z);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  const px = new Uint8Array(W * H * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
  renderer.setRenderTarget(prev);
  rt.dispose();
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const c = out.getContext('2d');
  const img = c.createImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); // (read back upside down)
  c.putImageData(img, 0, 0);
  return out;
}
