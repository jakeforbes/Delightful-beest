// The end of the world, part three: the rebirth (5.9). After the merchant's last visit, in the
// dark, a light glows round an egg. It quivers, shakes, cracks, and hatches: the beest again, as
// it was at its death but whole, and free of hunger and sickness. It hops about, and where it
// lands the garden comes up and the light spreads. Then Adam comes, and Eve after him; birds; the
// beasts, two by two; water. The garden made, the beest rules over it after its own nature:
// royalty holds court, a nurturer tends it with them all following, a tyrant has them cowering.
// The player only watches (no touches but the debug panel's and "begin again").

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeEgg, makeShellShard, crackedEggMaterial, makeLittleBird } from './models.js';
import { makeBeast, makeEdenTuft, makeEdenTree } from './endmodels.js';
import { rng } from '../render/textures.js';
import { ps1Lambert } from '../render/ps1.js';

const smooth = (k) => k * k * (3 - 2 * k);
const BEASTS = ['goat', 'camel', 'giraffe', 'elephant', 'lion'];

/** Eden's meadow: green, soft at its edge, spreading with the light. */
function makeMeadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.7, '#fff');
  r.addColorStop(1, '#000');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  // (speckled with lighter and darker green, as Bosch's turf is)
  const grass = document.createElement('canvas');
  grass.width = grass.height = 128;
  const q = grass.getContext('2d');
  q.fillStyle = '#5a8a34';
  q.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    q.fillStyle = ['#4a7a2a', '#6a9a3a', '#3a6a22', '#7aa848'][i % 4];
    q.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const map = new THREE.CanvasTexture(grass);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 6);
  map.magFilter = THREE.NearestFilter;
  const m = ps1Lambert({ color: 0xb8c8a8, map, alphaMap: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  mesh.renderOrder = -1;
  return mesh;
}

/** A soft round glow, made once. */
let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,250,230,1)');
  r.addColorStop(0.3, 'rgba(255,236,190,0.6)');
  r.addColorStop(1, 'rgba(255,220,160,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

export class Eden {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.t = 0;
    this.phase = 'egg';
    this.folk = []; // Adam, Eve (skeletons of the horde, clothed: driven here)
    this.birds = [];
    this.beasts = [];
  }

  /** The egg, in a glow, in the dark. */
  begin() {
    const s = this.s;
    s.eden = this;
    // anything of the old world that's still about (batched, or come back since), gone
    for (const o of s.scene.children) {
      if (o === s.camera || o.isLight || o === s.groundMesh || o.isPoints || o === s.beest?.mesh) continue;
      o.visible = false;
    }
    this.ambientWas = s.ambient?.intensity ?? 0.42;
    if (s.ambient) s.ambient.intensity = this.ambientWas * tuning.rebirth.voidGround;
    this.meadow = makeMeadow();
    this.meadow.scale.setScalar(0.001);
    s.scene.add(this.meadow);
    this.growing = []; // { mesh, k, sec } coming up out of the ground
    this.planted = 0;
    const egg = makeEgg();
    egg.position.set(0, 0.07, 0);
    egg.rotation.set(0, 0.4, 0.15);
    egg.material = egg.material.clone();
    egg.material.emissive = new THREE.Color(0x3a3020);
    s.scene.add(egg);
    this.egg = egg;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xfff0c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(0, 0.1, 0);
    halo.scale.setScalar(0.7);
    s.scene.add(halo);
    this.halo = halo;
    s.beest.mesh.visible = false;
    s.beest.state = 'scripted';
    // the ground all but gone in the dark: it comes back as the garden spreads
    const gm = s.groundMesh?.material;
    if (gm?.color) {
      this.groundColor = gm.color.clone();
      gm.color.multiplyScalar(tuning.rebirth.voidGround);
    }
    this.lightK = tuning.rebirth.voidLight;
    s.lightGoal = this.lightK;
  }

  // ---------------------------------------------------------------- the egg

  updateEgg(dt) {
    const s = this.s;
    const cfg = tuning.rebirth;
    const t = this.t;
    this.halo.material.opacity = Math.min(0.9, t / 4) * (0.85 + 0.15 * Math.sin(t * 1.3));
    this.halo.scale.setScalar(0.6 + 0.05 * Math.sin(t * 0.9));
    const egg = this.egg;
    let wob = 0;
    const at = (when, dur) => t >= when && t < when + dur;
    if (at(cfg.quiverAt, 1.5)) wob = 0.05;
    if (at(cfg.shakeAt, 2.2)) wob = 0.16;
    if (at(cfg.crackAt, 3)) wob = 0.1;
    if (t >= cfg.crackAt + 3 && t < cfg.hatchAt) wob = 0.04;
    egg.rotation.x = wob * Math.sin(t * 40);
    egg.rotation.z = 0.15 + wob * Math.sin(t * 33);
    if (t >= cfg.quiverAt && !this.quivered) {
      this.quivered = true;
      sfx.tick();
    }
    if (t >= cfg.shakeAt && !this.shaken) {
      this.shaken = true;
      sfx.knock(0.4);
      s.afterDelay(0.4, () => sfx.knock(0.3));
    }
    if (t >= cfg.crackAt && !this.cracked) {
      this.cracked = true;
      const m = crackedEggMaterial();
      m.color.copy(egg.material.color);
      m.emissive = new THREE.Color(0x3a3020);
      egg.material = m;
      sfx.crack(0.8);
    }
    if (t >= cfg.hatchAt) this.hatch();
  }

  /** It hatches: the shell flies apart, and there it is again, whole. */
  hatch() {
    const s = this.s;
    const b = s.beest;
    this.phase = 'spread';
    this.t = 0;
    const r = rng(7);
    this.shards = [];
    for (let i = 0; i < 7; i++) {
      const sh = makeShellShard(r);
      sh.position.copy(this.egg.position);
      sh.scale.setScalar(0.5);
      s.scene.add(sh);
      const a = (i / 7) * Math.PI * 2;
      this.shards.push({ mesh: sh, vel: new THREE.Vector3(Math.cos(a) * 0.5, 0.8 + Math.random() * 0.4, Math.sin(a) * 0.5), spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0), t: 0 });
    }
    this.egg.visible = false;
    sfx.crack(1.1);
    sfx.chirp(1);
    s.afterDelay(0.4, () => sfx.choir(4));
    // the beest: as at its death, but whole (its own colours back, nothing broken, not hungry, not sick)
    b.mesh.traverse((o) => {
      if (o.userData.preChar) {
        o.material = o.userData.preChar;
        o.userData.preChar = null;
      }
    });
    b.mesh.visible = true;
    b.mesh.rotation.set(0, 0, 0);
    b.pos.set(0, 0, 0);
    b.mesh.position.set(0, 0, 0);
    b.state = 'scripted';
    b.belly.hunger = 0;
    b.belly.dead = false;
    b.coughIn = Infinity;
    b.dieAt = Infinity;
    b.darkness = 0;
    b.fallen = 0;
    b.squash = 0;
    for (let i = 0; i < 30; i++) {
      s.flames.spawn({ pos: new THREE.Vector3(0, 0.1, 0), vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8), life: 1.2, size: 0.015, grow: -0.5, colors: [new THREE.Color(0xfffae8), new THREE.Color(0xe8c060)] });
    }
    this.hopIn = 1.5;
  }

  // ---------------------------------------------------------------- the garden spreads

  /** A hop to somewhere near, in the light: where it lands, the garden comes up. */
  hopOn(b, dt) {
    const s = this.s;
    const cfg = tuning.rebirth;
    const H = this.hop;
    if (H) {
      H.k = Math.min(1, H.k + dt / H.dur);
      b.pos.lerpVectors(H.from, H.to, H.k);
      b.pos.y = Math.sin(H.k * Math.PI) * 0.06;
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.y = b.heading;
      b.mesh.scale.y = b.mesh.scale.x * (1 + 0.15 * Math.sin(H.k * Math.PI));
      if (H.k >= 1) {
        this.hop = null;
        b.mesh.scale.y = b.mesh.scale.x;
        if (H.plant) this.plant(H.to);
      }
      return;
    }
    this.hopIn -= dt;
    if (this.hopIn > 0) return;
    this.hopIn = cfg.hopEverySec * (0.7 + Math.random() * 0.6);
    const R = Math.max(0.3, s.lightRadius * 0.7);
    let to = null;
    for (let i = 0; i < 8 && !to; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = b.pos.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.15 + Math.random() * 0.25));
      if (Math.hypot(p.x, p.z) < R) to = p.setY(0);
    }
    to ??= new THREE.Vector3(0, 0, 0);
    b.heading = Math.atan2(-(to.z - b.pos.z), to.x - b.pos.x);
    this.hop = { from: b.pos.clone().setY(0), to, k: 0, dur: 0.45, plant: this.phase === 'spread' || this.phase === 'gather' };
    if (Math.random() < 0.3) sfx.chirp(0.4);
  }

  /** Garden where it landed: a patch of green, flowers; a little light. */
  plant(at, quiet = false) {
    const s = this.s;
    s.stain?.paint?.(at.x, at.z, 1, 0.16, 0.5);
    const grow = (mesh, sec) => {
      mesh.scale.setScalar(0.01);
      mesh.rotation.y = Math.random() * Math.PI * 2;
      s.scene.add(mesh);
      this.growing.push({ mesh, k: 0, sec, size: 0.9 + Math.random() * 0.4 });
    };
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 0.03 + Math.random() * 0.12;
      const m = makeEdenTuft(this.planted * 7 + i);
      m.position.set(at.x + Math.cos(a) * d, 0, at.z + Math.sin(a) * d);
      grow(m, 1.5);
    }
    // now and then a tree, a little way off (not on top of where it hops)
    this.planted++;
    if (!quiet && this.planted % 4 === 0) {
      const a = Math.random() * Math.PI * 2;
      const t = makeEdenTree(this.planted);
      t.position.set(at.x + Math.cos(a) * 0.3, 0, at.z + Math.sin(a) * 0.3);
      grow(t, 5);
    }
    for (let i = 0; i < 6; i++) {
      s.flames.spawn({ pos: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.02, (Math.random() - 0.5) * 0.12)), vel: new THREE.Vector3(0, 0.25, 0), life: 0.9, size: 0.01, grow: -0.4, colors: [new THREE.Color(0xe8ffd0), new THREE.Color(0x80c060)] });
    }
    if (!quiet) sfx.chime(0.15);
  }

  // ---------------------------------------------------------------- they come

  /** Adam, or Eve: a naked man or woman (the naked folk's skin), with hair, walking in out of the dark. */
  bringFolk(who) {
    const s = this.s;
    const a = who === 'Adam' ? Math.PI * 0.9 : Math.PI * 0.1;
    const r = s.lightRadius + 0.4;
    const sk = s.horde.spawn('walk', new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.6), 'common', { skinned: true });
    sk.edenName = who;
    sk.name = who;
    const head = sk.parts?.skull;
    const hairMat = new THREE.MeshLambertMaterial({ color: who === 'Adam' ? 0x3a2414 : 0x8a5a2a });
    if (head) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
      cap.position.y = 0.012;
      head.add(cap);
      if (who === 'Eve') {
        // long hair down her back
        const fall = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.02), hairMat);
        fall.position.set(-0.02, -0.05, 0);
        head.add(fall);
      }
    }
    this.folk.push(sk);
    sfx.sigh();
    return sk;
  }

  /** The dead have no part here: only Adam and Eve walk (skeletons.js asks this first). */
  drive(sk, dt) {
    if (!sk.edenName) return { speed: 0, mood: 'pause' };
    const s = this.s;
    const b = s.beest;
    let goal = sk.edenGoal;
    const rule = this.phase === 'rule' ? this.personality() : null;
    // ruling: where each stands, by its nature
    if (rule === 'royalty') goal = sk.edenName === 'Adam' ? new THREE.Vector3(-0.4, 0, 0.35) : new THREE.Vector3(0.4, 0, 0.35);
    else if (rule === 'nurturer') goal = b.pos.clone().add(new THREE.Vector3(sk.edenName === 'Adam' ? -0.25 : -0.35, 0, sk.edenName === 'Adam' ? 0.12 : -0.12));
    else if (rule === 'tyrant') goal = b.pos.clone().add(new THREE.Vector3(sk.edenName === 'Adam' ? -0.9 : 0.9, 0, 0.6));
    else if (!goal || sk.pos.distanceTo(goal) < 0.05) {
      if ((sk.edenRest = (sk.edenRest ?? 0) - dt) > 0) return { speed: 0, mood: Math.random() < 0.5 ? 'pause' : 'till' };
      sk.edenRest = 2 + Math.random() * 4;
      const a = Math.random() * Math.PI * 2;
      goal = sk.edenGoal = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.4 + Math.random() * Math.max(0.2, s.lightRadius * 0.6));
    }
    const to = goal.clone().sub(sk.pos).setY(0);
    const d = to.length();
    const speed = tuning.skeleton.walkSpeed * 1.1;
    if (d > 0.04) {
      sk.heading = Math.atan2(-to.z, to.x);
      sk.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      return { speed, mood: 'patrol' };
    }
    // there: facing the beest; kneeling to it (royalty), cowering (a tyrant), or at its work
    const f = b.pos.clone().sub(sk.pos);
    sk.heading = Math.atan2(-f.z, f.x);
    if (rule === 'royalty') return { speed: 0, mood: 'worship' };
    if (rule === 'tyrant') return { speed: 0, mood: this.stomp > 0 ? 'stunned' : 'worship' };
    return { speed: 0, mood: rule === 'nurturer' ? 'till' : 'pause' };
  }

  bringBirds() {
    const s = this.s;
    for (let i = 0; i < tuning.rebirth.birds; i++) {
      const mesh = makeLittleBird(Math.floor(Math.random() * 1e6));
      mesh.scale.setScalar(1.2);
      s.scene.add(mesh);
      this.birds.push({ mesh, a: Math.random() * Math.PI * 2, r: 0.4 + Math.random() * 0.6, h: 0.5 + Math.random() * 0.4, speed: 0.6 + Math.random() * 0.5, t: Math.random() * 10 });
    }
    sfx.chirp(0.8);
    s.afterDelay(0.5, () => sfx.chirp(0.6));
  }

  bringPair() {
    const s = this.s;
    const kind = BEASTS[this.beasts.length / 2];
    if (!kind || !s.endgame) return;
    const a = Math.random() * Math.PI * 2;
    const r = s.lightRadius + 0.2;
    for (let i = 0; i < 2; i++) {
      const mesh = makeBeast(kind, this.beasts.length * 17 + 3);
      mesh.scale.setScalar(tuning.endgame.beastSize * (i ? 0.92 : 1));
      const pos = new THREE.Vector3(Math.cos(a + i * 0.15) * r, 0, Math.sin(a + i * 0.15) * r * 0.8);
      mesh.position.copy(pos);
      s.scene.add(mesh);
      this.beasts.push({ kind, mesh, pos, heading: a + Math.PI, state: 'come', goal: new THREE.Vector3(Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.4), t: 0, step: 0, low: 0 });
    }
  }

  personality() {
    const p = this.s.beest?.evolved3?.personality;
    return ['royalty', 'nurturer', 'tyrant'].includes(p) ? p : 'nurturer';
  }

  // ---------------------------------------------------------------- every frame

  update(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.rebirth;
    this.t += gameDt; // (the timeline in game time; what moves, in real time)
    const b = s.beest;
    if (this.phase === 'egg') return this.updateEgg(realDt);
    // the garden coming up
    for (const g of this.growing) {
      if (g.k >= 1) continue;
      g.k = Math.min(1, g.k + realDt / g.sec);
      g.mesh.scale.setScalar(g.size * smooth(g.k));
    }
    // the shell flying apart
    for (const sh of this.shards ?? []) {
      if (sh.mesh.position.y <= 0.01 && sh.vel.y < 0) continue;
      sh.vel.y -= 2.5 * realDt;
      sh.mesh.position.addScaledVector(sh.vel, realDt);
      sh.mesh.rotation.x += sh.spin.x * realDt;
      sh.mesh.rotation.y += sh.spin.y * realDt;
      if (sh.mesh.position.y < 0.01) sh.mesh.position.y = 0.01;
    }
    this.halo.position.set(b.pos.x, 0.12, b.pos.z);
    this.halo.material.opacity = 0.5 + 0.1 * Math.sin(this.t);
    // the light spreads as the garden does
    const k = Math.min(1, this.t / cfg.spreadSec);
    s.lightGoal = cfg.voidLight + (cfg.edenLight - cfg.voidLight) * smooth(k);
    if (this.groundColor) s.groundMesh.material.color.copy(this.groundColor).multiplyScalar(cfg.voidGround + (1 - cfg.voidGround) * smooth(k));
    // and the garden coming up of itself, out over the meadow
    if (this.phase !== 'egg' && this.t > 10) {
      this.selfSow = (this.selfSow ?? 0) - gameDt;
      if (this.selfSow <= 0) {
        this.selfSow = cfg.sowEverySec;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * s.lightRadius * 0.9;
        this.plant(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r), true);
      }
    }
    // the meadow spreading out from where it hatched, and the day coming up over it
    this.meadow.scale.setScalar(Math.max(0.001, s.lightRadius * 1.1 * smooth(Math.min(1, this.t / 8))));
    if (s.ambient) s.ambient.intensity = this.ambientWas * (cfg.voidGround + (cfg.edenAmbient - cfg.voidGround) * smooth(k));
    s.yardView = this.t > 6;
    s.zoomOut = Math.min(0.5, this.t / cfg.spreadSec);
    // they come
    if (this.phase === 'spread' && this.t >= cfg.adamAt) {
      this.phase = 'gather';
      this.bringFolk('Adam');
    }
    if (this.phase === 'gather') {
      if (this.folk.length < 2 && this.t >= cfg.eveAt) this.bringFolk('Eve');
      if (!this.birdsCame && this.t >= cfg.birdsAt) {
        this.birdsCame = true;
        this.bringBirds();
      }
      if (this.t >= cfg.beastsAt && this.beasts.length / 2 < Math.min(BEASTS.length, Math.floor((this.t - cfg.beastsAt) / cfg.pairEverySec) + 1)) this.bringPair();
      if (!this.waters && this.t >= cfg.waterAt) {
        this.waters = s.waters?.debugPond?.() ?? true;
        s.afterDelay(1.2, () => s.waters?.debugPond?.());
        sfx.trickle(0.6);
      }
      if (this.t >= cfg.ruleAt) {
        this.phase = 'rule';
        this.ruleT = 0;
        this.startRule();
      }
    }
    // the beest: hopping, planting; ruling, by its nature
    if (this.phase === 'rule') {
      this.ruleT += gameDt;
      this.rule(b, realDt);
    }
    else this.hopOn(b, realDt);
    // the birds wheeling over it
    for (const bd of this.birds) {
      bd.t += realDt;
      bd.a += bd.speed * realDt / bd.r;
      const c = this.phase === 'rule' && this.personality() === 'royalty' ? new THREE.Vector3(0, 0, 0) : b.pos;
      bd.mesh.position.set(c.x + Math.cos(bd.a) * bd.r, bd.h + 0.08 * Math.sin(bd.t * 2), c.z + Math.sin(bd.a) * bd.r * 0.7);
      bd.mesh.rotation.y = -bd.a - Math.PI / 2;
      const P = bd.mesh.userData;
      for (const [i, w] of (P.wings ?? []).entries()) w.rotation.x = (i ? 1 : -1) * (0.3 + 0.9 * Math.abs(Math.sin(bd.t * 20)));
    }
    // the beasts at their gentle ways
    for (const bst of this.beasts) {
      if (this.phase === 'rule' && !bst.ruled) this.ruleBeast(bst);
      s.endgame.updateBeast(bst, realDt, gameDt);
    }
  }

  // ---------------------------------------------------------------- ruling

  startRule() {
    const s = this.s;
    const p = this.personality();
    sfx.choir(3);
    if (p === 'royalty') {
      // a low mound of turf at the middle, for its seat
      const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.07, 14), new THREE.MeshLambertMaterial({ color: 0x4a7a34 }));
      mound.position.set(0, 0.035, 0);
      s.scene.add(mound);
      this.mound = mound;
    }
    this.hop = null;
  }

  /** Where each beast keeps, now it rules: round its seat (royalty), at its heels (nurturer), off at a distance (tyrant). */
  ruleBeast(bst) {
    const p = this.personality();
    const i = this.beasts.indexOf(bst);
    bst.ruled = true;
    if (p === 'royalty') {
      const a = (i / this.beasts.length) * Math.PI * 2;
      bst.goal = new THREE.Vector3(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.6);
      bst.state = 'wander';
      bst.at = false;
      bst.stay = true;
    }
  }

  rule(b, dt) {
    const s = this.s;
    const p = this.personality();
    if (p === 'royalty') {
      // up on its seat at the middle, holding court: the rest gathered round it, kneeling
      const seat = new THREE.Vector3(0, 0.07, 0);
      b.pos.lerp(seat, Math.min(1, dt * 1.5));
      b.mesh.position.copy(b.pos);
      b.heading = Math.PI / 2 + Math.sin(this.ruleT * 0.3) * 0.6; // (looking about its court)
      b.mesh.rotation.y = b.heading;
      if (Math.random() < dt * 0.3) sfx.chirp(0.5);
      for (const bst of this.beasts) if (bst.stay && bst.at) bst.busy = -1e9;
      if (Math.random() < dt * 6) s.flames.spawn({ pos: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.5, (Math.random() - 0.5) * 0.4), vel: new THREE.Vector3(0, -0.1, 0), life: 2, size: 0.01, grow: -0.3, colors: [new THREE.Color(0xfffae0), new THREE.Color(0xe0b040)] });
    } else if (p === 'tyrant') {
      // it stamps about; they cower, and give way before it
      this.stomp = Math.max(0, (this.stomp ?? 0) - dt);
      this.stompIn = (this.stompIn ?? 3) - dt;
      if (this.stompIn <= 0) {
        this.stompIn = 4 + Math.random() * 3;
        this.stomp = 1;
        sfx.growl(0.8);
        s.shake = 0.01;
        s.afterDelay(0.3, () => (s.shake = 0));
        for (const bst of this.beasts) {
          const away = bst.pos.clone().sub(b.pos).setY(0).normalize();
          bst.goal = bst.pos.clone().addScaledVector(away, 0.4);
          bst.state = 'wander';
          bst.at = false;
        }
      }
      this.hopOn(b, dt);
    } else {
      // it tends the garden, hopping on, the garden coming up where it lands; they follow it
      this.phase = 'rule';
      this.hopOn(b, dt);
      if (Math.random() < dt * 1.5) this.plant(b.pos.clone().setY(0));
      for (const bst of this.beasts) {
        if (bst.at && Math.random() < dt * 0.3) {
          bst.goal = b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6));
          bst.state = 'graze';
          bst.at = false;
        }
      }
    }
    this.ruling = p;
  }

  meters() {
    return { eden: `${this.phase} ${this.t.toFixed(0)}s${this.ruling ? `, ${this.ruling}` : ''}, ${this.folk.length} folk, ${this.beasts.length} beasts, ${this.birds.length} birds` };
  }
}
