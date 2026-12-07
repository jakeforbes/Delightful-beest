// The ground's stain: heaven's green against hell's plague. See 5.6 (pits and water) in
// docs/design.md.
//
// A grid of coarse pixels laid over the ground, each somewhere between plague (−1: brown and
// sickly yellow) and garden (+1: green), with a faint glow of its own in the dark. Water and the
// fountain spread green round them; pits into the abyss, fetid water and the hell-hare spread
// plague. Each spreads outward a pixel at a time, further as it ages, and where they meet they
// eat into each other. Plague breeds flies and sickens the beest; green heals and calms it.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { BOX } from './models.js';

const GREEN_DARK = [26, 62, 20];
const GREEN_BRIGHT = [70, 138, 44];
const BROWN = [70, 44, 16];
const BROWN_LIGHT = [104, 68, 24];
const YELLOW = [150, 124, 30];
const YELLOW_LIGHT = [196, 170, 52];

const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export class Stain {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    const cfg = tuning.stain;
    const n = (this.n = cfg.cells);
    this.size = cfg.size; // m across
    this.cell = this.size / n;
    this.v = new Float32Array(n * n);
    this.jit = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) this.jit[i] = Math.random();
    // each pixel's grain: some take a stain only faintly, so it lies speckled, not flat
    this.grain = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) this.grain[i] = Math.random() < 0.25 ? 0.35 + Math.random() * 0.3 : 1;
    this.data = new Uint8Array(n * n * 4);
    this.tex = new THREE.DataTexture(this.data, n, n, THREE.RGBAFormat);
    this.tex.colorSpace = THREE.SRGBColorSpace; // (the colours above are as seen)
    this.tex.magFilter = THREE.NearestFilter;
    this.tex.minFilter = THREE.NearestFilter;
    this.tex.needsUpdate = true;
    // unlit: it glows faintly against the dark ground
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(this.size, this.size), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false }));
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = 0.0025;
    this.mesh.renderOrder = 1;
    session.scene.add(this.mesh);
    this.reach = new Map(); // how far each source has spread so far
    this.tick = 0;
    this.flyIn = cfg.flyEverySec;
    this.dirty = false;
  }

  /** The cell under (x, z), or -1 off the grid. */
  index(x, z) {
    const n = this.n;
    const i = Math.floor((x / this.size + 0.5) * n);
    const j = Math.floor((z / this.size + 0.5) * n);
    if (i < 0 || j < 0 || i >= n || j >= n) return -1;
    return j * n + i;
  }

  /** (the box's own floor isn't stained: it's wood and straw, or the fountain's pool) */
  inBox(x, z) {
    return Math.abs(x) < BOX.w / 2 + 0.01 && Math.abs(z) < BOX.d / 2 + 0.01;
  }

  /** Green (> 0) or plague (< 0) here, −1 … 1. */
  at(x, z) {
    if (this.inBox(x, z)) return 0;
    const k = this.index(x, z);
    return k < 0 ? 0 : this.v[k];
  }

  /** Push the ground round (x, z) toward green (sign 1) or plague (sign −1). */
  paint(x, z, sign, radius, amount) {
    const c = this.cell;
    const r = Math.ceil(radius / c);
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        const px = x + di * c;
        const pz = z + dj * c;
        const d = Math.hypot(di * c, dj * c);
        if (d > radius || this.inBox(px, pz)) continue;
        if (Math.random() > 1 - 0.5 * (d / radius)) continue; // (ragged at the edge)
        const k = this.index(px, pz);
        if (k < 0) continue;
        this.v[k] = Math.max(-1, Math.min(1, this.v[k] + sign * amount));
      }
    }
    this.dirty = true;
  }

  /** What spreads, and how far it may: { key, x, z, sign, max, inner }. */
  sources() {
    const s = this.s;
    const cfg = tuning.stain;
    const out = [];
    for (const h of s.wares2?.holes ?? []) if (h.open) out.push({ key: h, x: h.at.x, z: h.at.z, sign: -1, max: cfg.pitReach });
    for (const body of s.waters?.bodies ?? []) {
      for (const site of body.sites) if (site.water) out.push({ key: site, x: site.pos.x, z: site.pos.z, sign: body.fetid ? -1 : 1, max: cfg.pondReach });
    }
    const F = s.fountain;
    if (F?.f && F.f.rise >= 1) out.push({ key: 'fountain', x: 0, z: 0, sign: 1, max: cfg.fountainReach + cfg.fountainPerStage * F.stage, inner: 0.6 });
    for (const g of s.cherubs?.gardens ?? []) out.push({ key: g, x: g.pos.x, z: g.pos.z, sign: 1, max: cfg.gardenReach });
    return out;
  }

  /** Each source spreads a little further: pixels pushed its way, thicker toward its middle. */
  spread(dt) {
    const cfg = tuning.stain;
    for (const src of this.sources()) {
      let r = this.reach.get(src.key) ?? src.inner ?? 0.05;
      r = Math.min(src.max, r + cfg.growPerSec * dt);
      this.reach.set(src.key, r);
      const inner = src.inner ?? 0;
      const samples = Math.ceil(Math.PI * (r * r - inner * inner) * cfg.density * dt);
      for (let i = 0; i < samples; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = inner + (r - inner) * Math.sqrt(Math.random());
        if (Math.random() > 1 - 0.6 * ((d - inner) / Math.max(0.01, r - inner)) ** 2) continue;
        const x = src.x + Math.cos(a) * d;
        const z = src.z + Math.sin(a) * d;
        if (this.inBox(x, z)) continue;
        const k = this.index(x, z);
        if (k < 0) continue;
        this.v[k] = Math.max(-1, Math.min(1, this.v[k] + src.sign * cfg.step));
      }
      this.dirty = true;
    }
  }

  /** How much ground is green (sign 1) or plague (sign −1), past half-way, in m². */
  area(sign) {
    let n = 0;
    for (let i = 0; i < this.v.length; i++) if (this.v[i] * sign > 0.5) n++;
    return n * this.cell * this.cell;
  }

  /** A pixel of plague, at random (or null). */
  plaguePixel() {
    for (let t = 0; t < 60; t++) {
      const k = Math.floor(Math.random() * this.v.length);
      if (this.v[k] < -0.5) {
        const n = this.n;
        return new THREE.Vector3(((k % n) + 0.5) * this.cell - this.size / 2, 0, (Math.floor(k / n) + 0.5) * this.cell - this.size / 2);
      }
    }
    return null;
  }

  /** Repaint the pixels (with now and then one glinting brighter). */
  draw(time) {
    const d = this.data;
    const v = this.v;
    const tw = Math.floor(time * 2);
    for (let k = 0; k < v.length; k++) {
      const x = v[k];
      const o = k * 4;
      const a = Math.abs(x);
      if (a < 0.08) {
        d[o + 3] = 0;
        continue;
      }
      const j = this.jit[k];
      const q = Math.ceil(a * this.grain[k] * 4) / 4; // coarse steps, like the PS1's
      if (q <= 0) {
        d[o + 3] = 0;
        continue;
      }
      // plague: mostly brown, flecked with sickly yellow; green: grass shades
      const c = x > 0 ? mix(GREEN_DARK, GREEN_BRIGHT, j) : j < 0.7 ? mix(BROWN, BROWN_LIGHT, j / 0.7) : mix(YELLOW, YELLOW_LIGHT, (j - 0.7) / 0.3);
      const glint = ((Math.floor(j * 997) + tw) % 37 === 0 ? 1.5 : 1) * (0.75 + 0.25 * q);
      d[o] = Math.min(255, c[0] * glint);
      d[o + 1] = Math.min(255, c[1] * glint);
      d[o + 2] = Math.min(255, c[2] * glint);
      d[o + 3] = (40 + 120 * q) * (0.75 + 0.25 * j);
    }
    this.tex.needsUpdate = true;
  }

  /** realDt for the glint, gameDt for spreading and what it does. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.stain;
    this.tick += gameDt;
    if (this.tick < cfg.tickSec) return;
    const step = this.tick;
    this.tick = 0;
    this.spread(step);
    // what it does to the beest standing on it
    const b = s.beest;
    if (b && !['dead', 'taken', 'evolving', 'held'].includes(b.state) && !b.abyss) {
      const here = this.at(b.pos.x, b.pos.z);
      if (here < -0.5) {
        b.traits.vigour = Math.max(0.1, b.traits.vigour - cfg.sickensPerSec * step);
        b.temper = Math.min(1, b.temper + cfg.crossesPerSec * step);
        if (Math.random() < step * 0.05) sfx.cough(0.5);
      } else if (here > 0.5) {
        b.injury = Math.max(0, (b.injury ?? 0) - cfg.healsPerSec * step);
        b.temper = Math.max(-1, b.temper - cfg.calmsPerSec * step);
      }
    }
    // plague breeds flies
    const plague = this.area(-1);
    this.plagueArea = plague;
    this.gardenArea = this.area(1);
    if (plague >= cfg.fliesFromArea && s.spawnFly) {
      this.flyIn -= step;
      if (this.flyIn <= 0) {
        this.flyIn = cfg.flyEverySec;
        const p = this.plaguePixel();
        // (a fly's 'home' here is the spot of plague it came up out of)
        if (p && (s.flies?.length ?? 0) < cfg.maxFlies) s.spawnFly({ body: { translation: () => ({ x: p.x, y: 0.01, z: p.z }) }, mesh: { position: p.clone().setY(0.01) }, flies: 1, gone: false });
      }
    }
    this.draw(s.time);
  }

  meters() {
    if (!this.plagueArea && !this.gardenArea) return {};
    return { ground: `green ${(this.gardenArea ?? 0).toFixed(2)} m², plague ${(this.plagueArea ?? 0).toFixed(2)} m²` };
  }
}
