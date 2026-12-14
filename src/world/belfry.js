// Looking down a hole, and the church bell. See 5.7d (looking down a hole; the church bell) in
// docs/design.md.
//
// Press and hold on an open hole and the view goes down to look into it: a shaft of earth going
// down and down to a red glow. The bag opens; drag a thing out of it over the hole and let go, and
// it falls, tumbling, out of sight. A long while after, far below, it's heard landing, faintly,
// echoing. Tap anywhere else to look up again.
//
// Drop the hand bell, and when it lands it rings, and the ringing comes back up the shaft and
// swells, and the ground shakes. The view pulls back, and up out of the ground where the hole was
// rises a church bell in its frame. Tap it and it tolls, deep: whatever is fighting stops, and for
// a while (churchBell.peaceSec) nothing starts a fight.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { ps1Basic } from '../render/ps1.js';
import { makeChurchBell } from './models.js';
import { G_WORLD, groups } from './groups.js';
import { closeHole } from './wares2.js';

const SHAFT = 10; // bands of the shaft, top to bottom
const DEEP = 1.8; // how deep the shaft seems (m)

/** The shaft down a hole: bands of earth, darker and narrower going down, a red glow at the end. */
function makeShaft(r) {
  const g = new THREE.Group();
  const bands = [];
  const top = new THREE.Color(0x3e2a18);
  const black = new THREE.Color(0x0a0604);
  for (let i = 0; i < SHAFT; i++) {
    const k = i / (SHAFT - 1);
    const c = top.clone().lerp(black, Math.pow(k, 0.3)); // (black soon: it's pitch dark down there)
    if (i % 2) c.multiplyScalar(0.78); // (the earth in layers)
    if (i === SHAFT - 1) c.setHex(0x030101);
    const m = new THREE.Mesh(new THREE.CircleGeometry(r * (i === SHAFT - 1 ? 0.9 : 1), 16), ps1Basic({ color: c, depthTest: false, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 10 + i;
    g.add(m);
    bands.push({ mesh: m, depth: 0.02 + k * k * DEEP });
  }
  // at the bottom, pitch black, but for a dim ring of red light far down
  const core = new THREE.Mesh(new THREE.RingGeometry(r * 0.3, r * 0.42, 16), ps1Basic({ color: 0x7a1206, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  core.rotation.x = -Math.PI / 2;
  core.renderOrder = 10 + SHAFT;
  g.add(core);
  bands.push({ mesh: core, depth: DEEP, core: true });
  g.userData.bands = bands;
  return g;
}

/** Where a point `depth` straight down the hole at `at` shows, on the ground: its centre and scale. */
export function seenAt(cam, at, depth) {
  const k = cam.y / (cam.y + depth);
  return { x: cam.x + (at.x - cam.x) * k, z: cam.z + (at.z - cam.z) * k, k };
}

/** A blocking visit: the view down a hole. */
export class Peering {
  /** @param {import('./session.js').Session} s */
  constructor(s, hole) {
    this.s = s;
    this.hole = hole;
    this.blocking = true; // the world holds still while you look
    this.ownCamera = true;
    this.pickables = []; // (only the bag: see Session.pick)
    this.phase = 'look'; // look | falling | swell | quake
    this.t = 0;
    this.r = tuning.shovel.holeRadius;
    this.shaft = makeShaft(this.r);
    this.shaft.position.set(hole.at.x, 0.006, hole.at.z);
    s.scene.add(this.shaft);
    // (the hole's own flat glow would show over the shaft)
    this.glow = hole.mesh?.userData.glow;
    if (this.glow) this.glow.visible = false;
    // down over the hole, looking (very nearly) straight down into it
    s.camGoal = { pos: hole.at.clone().add(new THREE.Vector3(0, 0.8, 0.06)), look: hole.at.clone(), fov: 44, rate: 2.5 };
    s.bag.peer(this);
    s.dweller?.peerStart(this); // (what lives down there: its eyes, if it's awake: dweller.js)
    sfx.darkStir(0.5);
  }

  /** A tap that isn't on the bag: look up again (unless something's falling). */
  onTapAt(ndc, hit) {
    if (this.s.bag.owns(hit?.entity)) return false;
    if (this.phase === 'look') this.leave();
    return true;
  }

  /** A thing let go of over the screen: down the hole, if it's over its mouth. Returns true if so. */
  drop(item, ndc) {
    if (this.phase !== 'look') return false;
    const cam = this.s.camera;
    const at = this.hole.at;
    const c = at.clone().project(cam);
    const edge = at.clone().add(new THREE.Vector3(this.r, 0, 0)).project(cam);
    const rr = Math.hypot((edge.x - c.x) * cam.aspect, edge.y - c.y);
    if (Math.hypot((ndc.x - c.x) * cam.aspect, ndc.y - c.y) > rr * tuning.peer.dropReach) return false;
    // it leaves the bag's plane for the world, where it was on the screen, and falls
    const m = item.holder;
    this.s.scene.attach(m);
    m.traverse((o) => {
      if (!o.material) return;
      o.material.depthTest = false;
      o.material.transparent = true;
      o.renderOrder = 50;
    });
    this.falling = { item, mesh: m, from: m.position.clone(), fromScale: m.scale.x, spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3) };
    this.s.bag.discard(item);
    this.phase = 'falling';
    this.t = 0;
    sfx.abyssDrop(tuning.peer.fallSec);
    return true;
  }

  leave() {
    const s = this.s;
    this.shaft.removeFromParent();
    if (this.glow) this.glow.visible = true;
    this.falling?.mesh.removeFromParent();
    s.bag.unpeer();
    s.dweller?.peerEnd();
    s.visit = null;
    if (!s.yardView) s.setCamera('hatchling', 1.5);
    s.shake = 0;
  }

  /** realDt for the movement, dt (game time) for the waits. */
  update(realDt, dt) {
    const s = this.s;
    const cfg = tuning.peer;
    this.t += dt;
    s.smoke.update(realDt);
    // the shaft's bands, each where a ring that deep down would show through the mouth
    const cam = s.camera.position;
    const at = this.hole.at;
    for (const band of this.shaft.userData.bands) {
      const v = seenAt(cam, at, band.depth);
      // (kept inside the mouth)
      let dx = v.x - at.x;
      let dz = v.z - at.z;
      const room = this.r * (1 - v.k) * 0.95;
      const d = Math.hypot(dx, dz);
      if (d > room) {
        dx *= room / d;
        dz *= room / d;
      }
      band.mesh.position.set(dx, 0, dz);
      band.mesh.scale.setScalar(Math.max(0.02, v.k));
      if (band.core) {
        // the glow breathes; with the bell ringing below, it goes gold
        const gold = this.phase === 'swell' || this.phase === 'quake' ? Math.min(1, this.t / 2) : 0;
        const c = band.mesh.material.color;
        c.setHex(0x7a1206).lerp(new THREE.Color(0xe0a030), gold);
        c.multiplyScalar(0.8 + 0.2 * Math.sin(s.time * 3 + this.t * 2));
      }
    }
    s.dweller?.peerUpdate(realDt, dt, seenAt);
    // spores welling up the shaft, out of the dark: the mushroom wood has woken
    if (this.spores > 0) {
      this.spores -= dt;
      if (this.spores > 2.6 && !this.sporeSound) {
        this.sporeSound = true;
        sfx.darkStir(0.7);
        sfx.shimmer?.(0.4);
      }
      for (let i = 0; i < 3; i++) {
        if (Math.random() > realDt * 25) continue;
        const a = Math.random() * Math.PI * 2;
        s.smoke.spawn({
          pos: at.clone().add(new THREE.Vector3(Math.cos(a) * this.r * 0.5 * Math.random(), 0.01, Math.sin(a) * this.r * 0.5 * Math.random())),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.1),
          life: 2,
          size: 0.007,
          grow: 0.6,
          colors: [new THREE.Color(0xd8f0c8), new THREE.Color(0x80b098)],
          opacity: 0.7,
        });
      }
      if (this.spores <= 0) this.sporeSound = false;
    }
    if (this.phase === 'falling') {
      const f = this.falling;
      const k = Math.min(1, this.t / cfg.fallSec);
      // over the mouth first, then down and down, tumbling, shrinking away into the dark
      const k1 = Math.min(1, k / 0.15);
      const k2 = Math.max(0, (k - 0.15) / 0.85);
      const mouth = at.clone().setY(0.02);
      const p = f.from.clone().lerp(mouth, k1 * (2 - k1));
      p.y -= k2 * k2 * DEEP;
      f.mesh.position.copy(p);
      f.mesh.scale.setScalar(f.fromScale + (0.6 - f.fromScale) * k1);
      f.mesh.rotation.x += f.spin.x * realDt * k2;
      f.mesh.rotation.z += f.spin.z * realDt * k2;
      const fade = 1 - Math.max(0, (k2 - 0.6) / 0.4);
      f.mesh.traverse((o) => o.material && (o.material.opacity = fade));
      if (k >= 1) f.mesh.visible = false;
      if (this.t >= cfg.landSec) {
        f.mesh.removeFromParent();
        const kind = f.item.kind;
        this.falling = null;
        if (kind === 'wafers' && f.item.ent?.left === 4) s.orb?.summon(this.hole.at); // (the whole parcel: the black orb, orb.js)
        if (kind === 'bell') {
          sfx.bellBelow(tuning.churchBell.quakeAfterSec + tuning.churchBell.quakeSec);
          this.phase = 'swell';
        } else {
          sfx.farLanding({ shovel: 'wood', mirror: 'metal', bell: 'metal', sword: 'metal', cog: 'metal', bone: 'wood', skull: 'wood', coin: 'metal' }[kind] ?? 'soft');
          if (kind === 'coin') {
            s.coinsDown = (s.coinsDown ?? 0) + 1; // (gold down the holes: what lives down there wakes: dweller.js)
            s.dweller?.coinLanded();
          }
          this.phase = 'look';
          // mushrooms feed something down there; enough, and up it comes (src/world/fungus.js)
          if (['mushroom', 'toadstool', 'healcap'].includes(kind) && s.fungus.feed()) this.spores = 3;
          // the merchant's apple: a while after, the giant peach (src/world/peach.js)
          if (f.item.ent?.fromMerchant) s.peach?.appleDown();
        }
        this.t = 0;
      }
    } else if (this.phase === 'swell') {
      s.shake = 0.004 * Math.min(1, this.t / tuning.churchBell.quakeAfterSec);
      if (this.t >= tuning.churchBell.quakeAfterSec) {
        this.phase = 'quake';
        this.t = 0;
        sfx.quake(tuning.churchBell.quakeSec + tuning.churchBell.riseSec * 0.6);
      }
    } else if (this.phase === 'quake') {
      s.shake = 0.03;
      // earth crumbling off the shaft's walls, dust welling up
      if (Math.random() < realDt * 30) {
        const a = Math.random() * Math.PI * 2;
        s.smoke.spawn({
          pos: at.clone().add(new THREE.Vector3(Math.cos(a) * this.r * 1.3, 0.02, Math.sin(a) * this.r * 1.3)),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2),
          life: 1.2,
          size: 0.04,
          grow: 1.5,
          colors: [new THREE.Color(0x7a5432), new THREE.Color(0x3a2a1a)],
          opacity: 0.8,
        });
      }
      if (this.t >= tuning.churchBell.quakeSec) {
        // the view pulls back, and up it comes
        const hole = this.hole;
        this.leave();
        s.belfry.raise(hole);
      }
    }
  }

  dispose() {
    this.shaft.removeFromParent();
  }
}

/** The church bells risen from holes, and the peace they ring in. */
export class Belfry {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.bells = [];
    this.waves = [];
  }

  /** Press and hold on an open hole: look down it. */
  peer(hole) {
    const s = this.s;
    if (s.visit || !hole.open) return false;
    s.visit = new Peering(s, hole);
    return true;
  }

  /** Up out of the ground where `hole` was (the hole's gone): a church bell. */
  raise(hole) {
    const s = this.s;
    const at = hole.at.clone().setY(0);
    if (hole.mesh) closeHole(s, hole);
    const mesh = makeChurchBell(Math.floor(Math.random() * 1000));
    mesh.position.set(at.x, -0.9, at.z);
    // (face the camera, more or less)
    mesh.rotation.y = Math.atan2(s.camera.position.x - at.x, s.camera.position.z - at.z) * 0.3;
    s.scene.add(mesh);
    const bell = { name: 'church bell', mesh, at, rise: 0, swing: 0, phase: 0, ringIn: 0, rung: 0, pickPriority: true, onTap: () => this.ring(bell) };
    this.bells.push(bell);
    s.shake = 0.03;
  }

  /** Risen: it stands in the way of loose things, and it can be rung. */
  stand(bell) {
    const s = this.s;
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(bell.at.x, 0.3, bell.at.z));
    s.world.createCollider(RAPIER.ColliderDesc.cylinder(0.3, 0.16).setCollisionGroups(groups(G_WORLD, 0xffff)), body);
    bell.body = body;
    // a target over the bell and its frame
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
    t.position.y = 0.35;
    bell.mesh.add(t);
    bell.mesh.traverse((o) => (o.userData.entity = bell));
    s.pickables.push(bell.mesh);
  }

  /** Tapped: it tolls (once it's swung back, anyway), and the fighting stops. */
  ring(bell) {
    const s = this.s;
    if (bell.rise < 1) return;
    if (bell.ringIn > 0) {
      bell.swing = Math.min(1, bell.swing + 0.15);
      return sfx.knock(0.4);
    }
    bell.ringIn = tuning.churchBell.ringEverySec;
    bell.swing = 1;
    bell.rung++;
    sfx.churchBell(1);
    sfx.buzz?.(40);
    this.hush();
    // a ring of gold going out over the ground from it
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffd070, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    wave.rotation.x = -Math.PI / 2;
    wave.position.set(bell.at.x, 0.02, bell.at.z);
    wave.scale.setScalar(0.1);
    s.scene.add(wave);
    this.waves.push({ mesh: wave, t: 0 });
  }

  /** Everyone fighting stops; for a while, no one starts. */
  hush() {
    const s = this.s;
    s.peace = tuning.churchBell.peaceSec;
    for (const sk of s.horde?.list ?? []) {
      if (sk.state !== 'grab') continue;
      s.horde.release(sk);
      sk.state = 'walk';
      sk.move = 'pause';
      sk.moveT = 1;
    }
    for (const h of s.hounds?.list ?? []) {
      if (h.state === 'dying' || h.state === 'summon') continue;
      h.calmFor = Math.max(h.calmFor ?? 0, tuning.churchBell.peaceSec);
      if (['hunt', 'stalk', 'lunge', 'kill'].includes(h.state)) h.state = 'prowl';
      h.prey = null;
    }
    for (const c of s.cats?.list ?? []) {
      if (!['stalk', 'pounce', 'fight'].includes(c.state)) continue;
      c.state = 'prowl';
      c.prey = null;
      c.goal = null;
      c.pos.y = 0;
    }
    if (s.adult) s.adult.prey = null;
  }

  /** realDt for the movement, gameDt for the waits. */
  update(dt, gameDt) {
    const s = this.s;
    if (s.peace > 0) s.peace = Math.max(0, s.peace - gameDt);
    for (const bell of this.bells) {
      if (bell.rise < 1) {
        // grinding up out of the earth, shaking it, dust everywhere
        bell.rise = Math.min(1, bell.rise + dt / tuning.churchBell.riseSec);
        const k = bell.rise;
        bell.mesh.position.y = -0.9 * (1 - k * (2 - k));
        bell.mesh.position.x = bell.at.x + (Math.random() - 0.5) * 0.01 * (1 - k);
        s.shake = 0.025 * (1 - k);
        if (Math.random() < dt * 25) {
          const a = Math.random() * Math.PI * 2;
          s.smoke.spawn({
            pos: bell.at.clone().add(new THREE.Vector3(Math.cos(a) * 0.22, 0.02, Math.sin(a) * 0.18)),
            vel: new THREE.Vector3(Math.cos(a) * 0.2, 0.3 + Math.random() * 0.3, Math.sin(a) * 0.2),
            life: 1.4,
            size: 0.05,
            grow: 1.6,
            colors: [new THREE.Color(0x7a5432), new THREE.Color(0x3a2a1a)],
            opacity: 0.8,
          });
        }
        if (k >= 1) {
          this.stand(bell);
          s.shake = 0;
          sfx.thud(1);
          sfx.bell(0.3); // (it settles, and hums a little)
        }
        continue;
      }
      bell.ringIn = Math.max(0, bell.ringIn - gameDt);
      // swinging on its beam, the clapper lagging behind
      bell.phase += dt * 3.2;
      bell.swing = Math.max(0, bell.swing - dt * 0.25);
      const { bell: pivot, clapper } = bell.mesh.userData;
      pivot.rotation.x = 0.45 * bell.swing * Math.sin(bell.phase);
      clapper.rotation.x = -0.3 * bell.swing * Math.sin(bell.phase - 0.6);
    }
    for (const w of [...this.waves]) {
      w.t += dt;
      const k = Math.min(1, w.t / 2.5);
      w.mesh.scale.setScalar(0.1 + k * s.lightRadius * 2.2);
      w.mesh.material.opacity = 0.6 * (1 - k);
      if (k >= 1) {
        w.mesh.removeFromParent();
        this.waves = this.waves.filter((x) => x !== w);
      }
    }
  }

  /** For the debug panel: a church bell where `at` is, risen at once. */
  debugRaise(at) {
    this.raise({ at: at.clone() });
    const bell = this.bells[this.bells.length - 1];
    bell.rise = 0.999;
  }

  meters() {
    const out = {};
    if (this.bells.length) out['church bells'] = `${this.bells.length}${this.bells.some((b) => b.rise < 1) ? ', rising' : ''}`;
    if (this.s.peace > 0) out.peace = `${Math.ceil(this.s.peace)} s`;
    return out;
  }
}
