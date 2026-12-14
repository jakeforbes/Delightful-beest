// What lives down there, at the bottom of the holes. See 5.7d (what lives down there) in
// docs/design.md.
//
// Every hole goes down to the same dark, and something lives in it. Gold wakes it: once
// `abyss.eyesAt` coins have gone down the holes (s.coinsDown), two goat's eyes look up out of the
// dark, deep down any hole you look into, blinking, watching you (and whatever falls past). No face
// yet. And as it watches, very faintly, far down, it hums: the Dies Irae, line by line, as a monk
// would. From above, now and then, the eyes show in an open hole's black mouth too.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { ps1Basic } from '../render/ps1.js';

// The Dies Irae (13th century, public domain), its first two lines, low (D3 the final), each
// note [Hz, beats]: "Di-es i-rae, di-es il-la" / "Sol-vet sae-clum in fa-vil-la"
const C3 = 130.81;
const D3 = 146.83;
const E3 = 164.81;
const F3 = 174.61;
const G3 = 196.0;
const LINES = [
  [[F3, 1], [E3, 1], [F3, 1], [D3, 1], [E3, 1], [C3, 1], [D3, 1], [D3, 2.5]],
  [[F3, 1], [F3, 1], [G3, 1], [F3, 1], [E3, 1], [D3, 1], [C3, 1], [E3, 1], [F3, 1], [E3, 1], [D3, 2.5]],
];

/** An almond: an eye's shape, `w` from the middle to each corner, `h` up and down at the middle. */
function almond(w, h) {
  const sh = new THREE.Shape();
  sh.moveTo(-w, 0);
  sh.bezierCurveTo(-w * 0.6, h * 1.3, w * 0.55, h * 1.3, w, h * 0.12); // (the outer corner a hair raised)
  sh.bezierCurveTo(w * 0.55, -h * 1.3, -w * 0.6, -h * 1.3, -w, 0);
  return new THREE.ShapeGeometry(sh, 6);
}

/**
 * A pair of goat's eyes (flat, face up, as seen down a hole): almond-shaped, slanting, amber, each
 * with a black bar of a pupil lying across it, and a glint. `head`: the dark of a head behind.
 */
export function makeEyes(size, gap, depthTest = false, head = false, pair = true) {
  const g = new THREE.Group();
  // behind them, down the shaft, the dark of a head against the red (no face: not yet)
  if (head) {
    const dark = ps1Basic({ color: 0x020101, depthTest, depthWrite: false, fog: false, transparent: true });
    const h = new THREE.Mesh(new THREE.CircleGeometry(1, 14), dark);
    h.scale.set(gap * 2.6, gap * 2.1, 1);
    h.position.set(0, -gap * 0.25, -0.0002);
    h.renderOrder = -1;
    g.add(h);
    g.userData.headMat = dark;
  }
  const amber = ps1Basic({ color: 0xc89a34, depthTest, depthWrite: false, fog: false, transparent: true });
  const rim = ps1Basic({ color: 0x5a3a10, depthTest, depthWrite: false, fog: false, transparent: true });
  const black = ps1Basic({ color: 0x020101, depthTest, depthWrite: false, fog: false, transparent: true });
  const shine = ps1Basic({ color: 0xfff4d8, depthTest, depthWrite: false, fog: false, transparent: true });
  const eyes = [];
  for (const sd of pair ? [-1, 1] : [1]) {
    const eye = new THREE.Group();
    eye.position.x = sd * gap;
    g.add(eye);
    const lids = new THREE.Group(); // (squeezed shut to blink)
    lids.scale.x = sd; // (each one's outer corner outward)
    lids.rotation.z = sd * 0.1; // (slanting a little up and out)
    eye.add(lids);
    const edge = new THREE.Mesh(almond(size * 1.7, size * 0.9), rim);
    lids.add(edge);
    const ball = new THREE.Mesh(almond(size * 1.52, size * 0.78), amber);
    ball.position.z = 0.00005;
    lids.add(ball);
    // the pupil: a bar across, its ends rounded off
    const pupil = new THREE.Group();
    pupil.position.z = 0.0001;
    lids.add(pupil);
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.2, size * 0.34), black);
    pupil.add(bar);
    for (const e of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.CircleGeometry(size * 0.17, 6), black);
      end.position.x = e * size * 0.6;
      pupil.add(end);
    }
    const glint = new THREE.Mesh(new THREE.CircleGeometry(size * 0.11, 5), shine);
    glint.position.set(-size * 0.45, size * 0.22, 0.0002);
    lids.add(glint);
    eyes.push({ eye: lids, ball, pupil, sd });
  }
  g.rotation.x = -Math.PI / 2; // (lying face up)
  g.userData = { ...g.userData, eyes, mats: [amber, rim, black, shine] };
  return g;
}

export class Dweller {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.peer = null; // looking down a hole: { eyes, open, blinkIn, blink, humIn, stopHum, look }
  }

  /** Has the gold woken it? */
  get awake() {
    return (this.s.coinsDown ?? 0) >= tuning.abyss.eyesAt;
  }

  /** The view's gone down a hole (belfry.js Peering): its eyes, deep in the shaft, if it's awake. */
  peerStart(peering) {
    const cfg = tuning.abyss;
    const r = tuning.shovel.holeRadius;
    const eyes = makeEyes(r * cfg.eyeSize, r * cfg.eyeGap, false, true);
    eyes.traverse((o) => (o.renderOrder = 40 + Math.max(0, o.renderOrder))); // (over the shaft's bands and its glow: nearer than the bottom; its head first)
    peering.shaft.add(eyes);
    this.peer = { peering, eyes, open: this.awake ? 0.001 : 0, blinkIn: 1.5, blink: 0, humIn: cfg.humFirstSec, stopHum: null, look: new THREE.Vector2() };
    eyes.visible = false;
  }

  /** A coin's landed far below (down the hole being looked into): is it the one that wakes it? */
  coinLanded() {
    const P = this.peer;
    if (!P || !this.awake || P.open > 0) return;
    // up they open, looking up at you
    P.open = 0.001;
    P.humIn = tuning.abyss.humFirstSec + 1;
    this.s.afterDelay?.(0.4, () => sfx.darkStir(0.4));
  }

  peerEnd() {
    const P = this.peer;
    if (!P) return;
    P.stopHum?.();
    P.eyes.removeFromParent();
    this.peer = null;
  }

  /**
   * Every frame, looking down: the eyes where a point that deep would show through the mouth
   * (`seenAt`, as the shaft's bands are), opening, blinking, looking about; the hum, now and then.
   */
  peerUpdate(realDt, dt, seenAt) {
    const P = this.peer;
    if (!P) return;
    const s = this.s;
    const cfg = tuning.abyss;
    const { eyes } = P;
    if (P.open <= 0) {
      eyes.visible = false;
      return;
    }
    P.open = Math.min(1, P.open + realDt / cfg.openSec);
    const at = P.peering.hole.at;
    const cam = s.camera.position;
    const v = seenAt(cam, at, cfg.eyeDepth);
    const r = tuning.shovel.holeRadius;
    let dx = v.x - at.x;
    let dz = v.z - at.z;
    const room = r * (1 - v.k) * 0.8;
    const d = Math.hypot(dx, dz);
    if (d > room) {
      dx *= room / d;
      dz *= room / d;
    }
    eyes.visible = true;
    eyes.position.set(dx, 0.001, dz);
    eyes.scale.setScalar(Math.max(0.02, v.k));
    // blinking, now and then (twice, sometimes)
    P.blinkIn -= dt;
    if (P.blinkIn <= 0) {
      P.blinkIn = cfg.blinkEverySec[0] + Math.random() * (cfg.blinkEverySec[1] - cfg.blinkEverySec[0]);
      P.blink = 1;
      if (Math.random() < 0.3) s.afterDelay(0.35, () => (P.blink = 1)); // (twice, sometimes)
    }
    P.blink = Math.max(0, P.blink - realDt * 6);
    const lid = Math.max(0.06, P.open * (1 - Math.sin(Math.PI * P.blink)));
    // where it looks: up at you, mostly; after whatever's falling past; now and then aside
    const f = P.peering.falling;
    const want = new THREE.Vector2();
    if (f) want.set(f.mesh.position.x - at.x, -(f.mesh.position.z - at.z)).clampLength(0, 1);
    else if (Math.sin(s.time * 0.37) > 0.85) want.set(Math.sin(s.time * 0.9), Math.cos(s.time * 0.6) * 0.5);
    P.look.lerp(want, Math.min(1, realDt * 3));
    for (const e of eyes.userData.eyes) {
      e.eye.scale.set(e.sd, lid, 1);
      e.pupil.position.set(e.sd * P.look.x * r * cfg.eyeSize * 0.4, P.look.y * r * cfg.eyeSize * 0.15, 0.0001); // (in the lids' frame: mirrored on the left)
    }
    for (const m of eyes.userData.mats) m.opacity = Math.min(1, P.open * 1.5);
    eyes.userData.headMat.opacity = 0.85 * Math.min(1, P.open * 2);
    // the hum, very faint, far down: a line, a long silence, the next
    if (P.open >= 1) {
      P.humIn -= dt;
      if (P.humIn <= 0) {
        const line = LINES[(P.line = ((P.line ?? -1) + 1) % LINES.length)];
        P.stopHum = sfx.humLine(line, { beat: cfg.humBeatSec, gain: cfg.humGain });
        const len = line.reduce((a, [, b]) => a + b, 0) * cfg.humBeatSec;
        P.humIn = len + cfg.humGapSec[0] + Math.random() * (cfg.humGapSec[1] - cfg.humGapSec[0]);
      }
    }
  }

  /** Every frame (the world's view): awake, its eyes show in a hole's black mouth now and then. */
  update(realDt, dt) {
    const s = this.s;
    if (!this.awake) return;
    const cfg = tuning.abyss;
    const r = tuning.shovel.holeRadius;
    for (const h of s.wares2?.holes ?? []) {
      if (!h.open || !h.mesh) continue;
      if (!h.eyes) {
        h.eyes = makeEyes(r * cfg.eyeSize * 0.4, r * cfg.eyeGap * 0.4, true);
        h.eyes.position.y = 0.0065; // (just over the pit's black and its glow)
        h.eyes.traverse((o) => (o.renderOrder = 5)); // (drawn after the glow, which would wash over them)
        h.mesh.add(h.eyes);
        h.peekIn = 2 + Math.random() * 4;
        h.peek = 0;
      }
      // a peek: up out of the dark for a while, then gone again
      h.peekIn -= dt;
      if (h.peekIn <= 0 && h.peek <= 0) {
        h.peek = cfg.peekSec;
        h.peekIn = cfg.peekEverySec[0] + Math.random() * (cfg.peekEverySec[1] - cfg.peekEverySec[0]);
      }
      h.peek = Math.max(0, h.peek - dt);
      const k = h.peek > 0 ? Math.min(1, Math.min(cfg.peekSec - h.peek, h.peek) / 0.8) : 0;
      h.eyes.visible = k > 0.01;
      for (const m of h.eyes.userData.mats) m.opacity = k;
      const blink = Math.sin(s.time * 0.8 + h.at.x * 9) > 0.97 ? 0.1 : 1;
      for (const e of h.eyes.userData.eyes) e.eye.scale.set(e.sd, blink, 1);
    }
  }
}
