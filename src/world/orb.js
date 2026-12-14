// The black orb: a hidden thing (5.7d, what lives down there). The parcel of holy wafers dropped
// down a hole whole, all four still in it (left over it to fall in, or dropped in looking down),
// and out of the hole comes a great black orb, after the dark globes of the middle panel of
// Bosch's Garden of Earthly Delights. It rises and hangs over the world, turning slowly, and now
// and then an eye opens in it (a goat's, as down the hole), blinks, and looks at you.
//
// Then, if there's water dug (a pond) or the Fountain of Life, it comes down into it and a black
// tower grows up out of the water under it, the orb on top: and the Fountain of Life (the pink,
// coral tower) grows no more (nor rises, if it hasn't yet). Failing water, if the naked folk are
// about, it comes down onto the ground and grows thorns all over, and every so often it rolls
// after a living thing (not the beest) and impales it: the thing left on a thorn. Neither, and it
// hangs there, watching, till there is.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeBlackOrb, makeBlackTower, BOX } from './models.js';
import { makeEyes } from './dweller.js';

export class Orb {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.o = null; // { mesh, eye, pos, state, t, ... }
    this.pending = null; // summoned while looking down the hole: it comes up once the view's back
    this.tower = null; // the black tower, once grown (the Fountain of Life grows no more)
  }

  /** The whole parcel's gone down the hole at `at`: it's summoned (once). */
  summon(at) {
    if (this.o || this.pending || this.came) return;
    this.came = true;
    this.pending = at.clone().setY(0);
    sfx.darkStir(1);
    this.s.afterDelay(1.2, () => sfx.grind(0.5));
  }

  /** Up out of the hole it comes. */
  emerge(at) {
    const s = this.s;
    const cfg = tuning.orb;
    const mesh = makeBlackOrb();
    mesh.scale.setScalar(cfg.radius);
    s.scene.add(mesh);
    // its eye: a goat's, as down the hole, on the side of it turned to you
    const eyePivot = new THREE.Group();
    mesh.add(eyePivot);
    const eye = makeEyes(0.17, 0, true, false, false);
    eye.rotation.x = 0; // (facing out along +z, not up)
    eye.position.z = 1.01;
    eye.scale.setScalar(1);
    eye.traverse((o) => (o.renderOrder = 3));
    eyePivot.add(eye);
    const o = {
      name: 'black orb',
      mesh,
      eye,
      eyePivot,
      pos: at.clone().setY(-cfg.radius * 2),
      state: 'emerge',
      t: 0,
      open: 0, // its eye: 0 shut … 1 open
      eyeIn: cfg.eyeEverySec[0],
      eyeFor: 0,
      checkIn: cfg.hoverSec,
      spin: 0,
      trophies: 0,
      pickPriority: true,
      onTap: () => this.stare(),
    };
    const target = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    mesh.traverse((x) => (x.userData.entity = o));
    s.pickables.push(mesh);
    this.o = o;
    sfx.darkStir(1);
    s.afterDelay(0.6, () => sfx.grind(0.7));
  }

  /** Its eye opens, and stays open a while, on you. */
  stare() {
    const o = this.o;
    if (!o) return;
    o.eyeFor = tuning.orb.eyeSec[1];
    sfx.darkStir(0.4);
  }

  /** Water to come down into: a pond (clear or foul), or the Fountain of Life's pool. */
  waterSite() {
    const s = this.s;
    const ponds = (s.waters?.sites ?? []).filter((st) => st.water);
    if (ponds.length) {
      const st = ponds.reduce((a, b) => (Math.hypot(a.pos.x, a.pos.z) < Math.hypot(b.pos.x, b.pos.z) ? a : b));
      return { at: st.pos.clone().setY(0), pond: st };
    }
    const f = s.fountain?.f;
    if (f && f.rise >= 1) return { at: f.mesh.position.clone().setY(f.floor ?? 0), fountain: true };
    return null;
  }

  /** The naked folk about? */
  fleshAbout() {
    return (this.s.horde?.list ?? []).some((k) => k.skinned && k.state !== 'dying');
  }

  /** Living things it can impale (not the beest; not skeletons, which aren't): with how to end them. */
  prey() {
    const s = this.s;
    const out = [];
    const add = (pos, mesh, kill) => {
      if (!pos) return;
      if (Math.abs(pos.x) < BOX.w / 2 && Math.abs(pos.z) < BOX.d / 2) return; // (not in the beest's box)
      if (Math.hypot(pos.x, pos.z) > s.lightRadius) return;
      out.push({ pos, mesh, kill });
    };
    for (const k of s.horde?.list ?? []) if (k.skinned && !['held', 'thrown', 'dying', 'charmed'].includes(k.state)) add(k.pos, k.mesh, () => s.horde.breakApart(k));
    for (const c of s.cherubs?.preys ?? []) if (c.pos.y < 0.5) add(c.pos, c.mesh, () => s.cherubs.burst(c, true));
    for (const l of s.wares2?.lizards ?? []) if (l.state === 'out') add(l.pos, l.mesh, () => l.onTap());
    for (const h of s.hounds?.list ?? []) if (!['dying', 'summon'].includes(h.state)) add(h.pos, h.mesh, () => s.hounds.die(h));
    for (const c of s.cats?.list ?? []) add(c.pos, c.mesh, () => this.removeFrom(s.cats, 'list', c));
    const hare = s.hares?.h;
    if (hare) add(hare.pos, hare.mesh, () => this.removeOne(s.hares, 'h', hare));
    const frog = s.frogs?.frog;
    if (frog) add(frog.pos, frog.mesh, () => this.removeOne(s.frogs, 'frog', frog));
    for (const f of s.fishFolk?.list ?? []) if (f.kind === 'walk') add(f.pos, f.mesh, () => this.removeFrom(s.fishFolk, 'list', f));
    const u = s.unicorns?.u;
    if (u && ['walk', 'graze', 'fight'].includes(u.state)) add(u.pos, u.mesh, () => s.unicorns.die());
    return out;
  }

  removeOne(sys, key, it) {
    it.mesh.removeFromParent();
    this.s.pickables = this.s.pickables.filter((x) => x !== it.mesh);
    if (sys[key] === it) sys[key] = null;
  }

  removeFrom(sys, key, it) {
    it.mesh.removeFromParent();
    this.s.pickables = this.s.pickables.filter((x) => x !== it.mesh);
    sys[key] = sys[key].filter((x) => x !== it);
  }

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.orb;
    if (this.pending && !s.bag?.peering) {
      const at = this.pending;
      this.pending = null;
      this.emerge(at);
    }
    const o = this.o;
    if (!o) return;
    o.t += dt;
    const R = cfg.radius;
    const hoverAt = new THREE.Vector3(0, cfg.hoverHeight, -0.25);
    if (o.state === 'emerge') {
      // up out of the hole, slowly, a dark breath round it, then over to hang above it all
      const k = Math.min(1, o.t / cfg.riseSec);
      const e = k * k * (3 - 2 * k);
      const from = o.from ?? (o.from = o.pos.clone());
      o.pos.set(from.x + (hoverAt.x - from.x) * Math.max(0, (e - 0.4) / 0.6), from.y + (hoverAt.y - from.y) * e, from.z + (hoverAt.z - from.z) * Math.max(0, (e - 0.4) / 0.6));
      if (Math.random() < dt * 14) {
        s.smoke.spawn({
          pos: from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.02, (Math.random() - 0.5) * 0.2)),
          vel: new THREE.Vector3(0, 0.25, 0),
          life: 1.6,
          size: 0.08,
          grow: 2,
          colors: [new THREE.Color(0x200808), new THREE.Color(0x050202)],
          opacity: 0.6,
        });
      }
      if (k >= 1) o.state = 'hover';
    } else if (o.state === 'hover') {
      // hanging there, bobbing, drifting a little; now and then it decides
      o.pos.lerp(hoverAt.clone().add(new THREE.Vector3(Math.sin(o.t * 0.13) * 0.25, Math.sin(o.t * 0.7) * 0.04, Math.cos(o.t * 0.11) * 0.1)), Math.min(1, dt * 0.6));
      o.checkIn -= gameDt;
      if (o.checkIn <= 0) {
        o.checkIn = cfg.checkEverySec;
        const w = this.waterSite();
        if (w) {
          o.state = 'descend';
          o.goal = w;
          o.from = o.pos.clone();
          o.t2 = 0;
          sfx.grind(0.6);
        } else if (this.fleshAbout()) {
          o.state = 'drop';
          const a = Math.random() * Math.PI * 2;
          o.goal = { at: new THREE.Vector3(Math.cos(a) * (BOX.w / 2 + 0.5), 0, Math.sin(a) * (BOX.d / 2 + 0.4)) };
          o.from = o.pos.clone();
          o.t2 = 0;
          sfx.darkStir(0.8);
        }
      }
    } else if (o.state === 'descend') {
      // down into the water, and the tower grows up under it
      o.t2 += dt;
      const g = o.goal.at;
      if (!this.tower) {
        const k = Math.min(1, o.t2 / 3);
        o.pos.set(o.from.x + (g.x - o.from.x) * k, o.from.y + (g.y + 0.06 + R - o.from.y) * k * k, o.from.z + (g.z - o.from.z) * k);
        if (k >= 1) {
          const tower = makeBlackTower();
          tower.position.copy(g);
          tower.scale.set(cfg.towerWidth, 0.001, cfg.towerWidth);
          s.scene.add(tower);
          this.tower = { mesh: tower, grow: 0, at: g.clone(), pond: o.goal.pond ?? null };
          if (o.goal.pond) o.goal.pond.towered = true;
          s.waters?.ripple?.(g, 2);
          sfx.grind(1);
          s.afterDelay(1, () => sfx.grind(0.8));
        }
      } else {
        const T = this.tower;
        T.grow = Math.min(1, T.grow + dt / cfg.towerSec);
        const e = T.grow * T.grow * (3 - 2 * T.grow);
        T.mesh.scale.y = Math.max(0.001, cfg.towerHeight * e);
        o.pos.set(g.x, g.y + cfg.towerHeight * e + R * 0.85, g.z);
        if (Math.random() < dt * 8) s.dustPuff?.(g.clone().setY(0.03), false, 1);
        if (T.grow >= 1) {
          o.state = 'tower';
          sfx.darkStir(0.8);
        }
      }
    } else if (o.state === 'tower') {
      const T = this.tower;
      o.pos.set(T.at.x, T.at.y + cfg.towerHeight + R * 0.85 + Math.sin(o.t * 0.5) * 0.01, T.at.z);
    } else if (o.state === 'drop') {
      // down onto the ground, heavily, and thorns grow out all over it
      o.t2 += dt;
      const g = o.goal.at;
      const k = Math.min(1, o.t2 / 2.5);
      o.pos.set(o.from.x + (g.x - o.from.x) * k, o.from.y + (R - o.from.y) * k * k, o.from.z + (g.z - o.from.z) * k);
      if (k >= 1 && o.state === 'drop') {
        o.state = 'spiked';
        o.thorns = 0;
        o.rollIn = cfg.rollEverySec[0];
        o.mesh.userData.spikes.visible = true;
        sfx.knock(1);
        sfx.grind(0.8);
        s.dustPuff?.(g.clone().setY(0.03), true, 3);
      }
    } else if (o.state === 'spiked' || o.state === 'roll') {
      o.thorns = Math.min(1, o.thorns + dt / 1.5);
      for (const c of o.mesh.userData.thorns) {
        c.scale.setScalar(Math.max(0.01, o.thorns));
        c.position.copy(c.userData.dir).multiplyScalar(0.95 + 0.35 * o.thorns);
      }
      if (o.state === 'spiked') {
        o.rollIn -= gameDt;
        if (o.rollIn <= 0) {
          const prey = this.prey();
          if (prey.length) {
            o.victim = prey.reduce((a, b) => (a.pos.distanceTo(o.pos) < b.pos.distanceTo(o.pos) ? a : b));
            o.state = 'roll';
            o.rollFor = cfg.rollSec;
            sfx.grind(0.9);
          } else o.rollIn = 3;
        }
      } else {
        // rolling after it, grinding, turning over as it goes
        const v = o.victim;
        o.rollFor -= gameDt;
        const to = v.pos.clone().sub(o.pos).setY(0);
        const d = to.length();
        if (d > 0.01) {
          const step = Math.min(d, cfg.rollSpeed * dt);
          const dir = to.normalize();
          o.pos.addScaledVector(dir, step);
          const axis = new THREE.Vector3(dir.z, 0, -dir.x);
          o.mesh.rotateOnWorldAxis(axis, step / R);
          o.rolled = true;
        }
        if (d < R * 1.5) {
          this.impale(o, v);
          o.state = 'spiked';
          o.rollIn = cfg.rollEverySec[0] + Math.random() * (cfg.rollEverySec[1] - cfg.rollEverySec[0]);
        } else if (o.rollFor <= 0 || !this.prey().some((p) => p.mesh === v.mesh)) {
          o.state = 'spiked';
          o.rollIn = cfg.rollEverySec[0];
        }
        if (Math.random() < dt * 6) s.dustPuff?.(o.pos.clone().setY(0.02), false, 1);
      }
      o.pos.y = R;
    }
    // its eye: now and then it opens, blinks, looks at you, and closes again
    o.eyeIn -= gameDt;
    if (o.eyeIn <= 0 && o.eyeFor <= 0 && o.state !== 'emerge') {
      o.eyeFor = cfg.eyeSec[0] + Math.random() * (cfg.eyeSec[1] - cfg.eyeSec[0]);
      o.eyeIn = cfg.eyeEverySec[0] + Math.random() * (cfg.eyeEverySec[1] - cfg.eyeEverySec[0]);
    }
    o.eyeFor = Math.max(0, o.eyeFor - gameDt);
    const blink = o.eyeFor > 0 && Math.sin(o.t * 2.1) > 0.97 ? 0.1 : 1;
    o.open += ((o.eyeFor > 0 ? 1 : 0) - o.open) * Math.min(1, dt * 3);
    for (const e of o.eye.userData.eyes) e.eye.scale.set(e.sd, Math.max(0.02, o.open * blink), 1);
    for (const m of o.eye.userData.mats) m.opacity = Math.min(1, o.open * 3);
    o.eye.visible = o.open > 0.02;
    // the eye on the side toward the view (whichever way the orb's turned)
    o.mesh.position.copy(o.pos);
    if (!o.rolled) o.mesh.rotation.y += dt * 0.08;
    o.mesh.updateMatrixWorld(true);
    const local = o.mesh.worldToLocal(s.camera.position.clone()).normalize();
    o.eyePivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), local);
  }

  /** Run through: the living thing's left on a thorn (a likeness of it, as it was), and it's dead. */
  impale(o, v) {
    const s = this.s;
    const cfg = tuning.orb;
    sfx.chomp(1.2);
    s.afterDelay(0.1, () => sfx.splat?.(0.8));
    const at = v.pos.clone().setY(Math.max(0.05, v.pos.y));
    for (let i = 0; i < 8; i++) {
      s.smoke.spawn({ pos: at.clone().setY(at.y + 0.08), vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4), life: 0.6, size: 0.015, grow: 0.3, colors: [new THREE.Color(0xa01010), new THREE.Color(0x400808)], opacity: 0.9, gravity: 1.5 });
    }
    // a likeness of it, stuck on the thorn nearest it
    if (o.trophies < cfg.maxImpaled && v.mesh) {
      const spikes = o.mesh.userData.thorns; // (its own list: the batcher puts merged meshes among the children)
      const local = o.mesh.worldToLocal(at.clone()).normalize();
      const free = spikes.filter((c) => !c.userData.held);
      const thorn = free.reduce((a, b) => (a.userData.dir.dot(local) > b.userData.dir.dot(local) ? a : b), free[0]);
      if (thorn) {
        thorn.userData.held = true;
        // (three copies userData through JSON, and the creature's has itself in it: set it by)
        const kept = [];
        v.mesh.traverse((x) => (kept.push([x, x.userData]), (x.userData = {})));
        const copy = v.mesh.clone(true);
        for (const [x, u] of kept) x.userData = u;
        const world = new THREE.Vector3();
        v.mesh.getWorldScale(world);
        copy.position.copy(thorn.userData.dir).multiplyScalar(1.55);
        copy.scale.copy(world).divideScalar(tuning.orb.radius);
        copy.lookAt(new THREE.Vector3(0, 0, 0));
        o.mesh.add(copy);
        o.trophies++;
      }
    }
    v.kill();
  }

  meters() {
    const o = this.o;
    if (!o && !this.pending && !this.came) return {};
    return { orb: this.pending ? 'summoned (coming up)' : o ? `${o.state}${o.state === 'spiked' ? `, ${o.trophies} impaled` : ''}${this.tower ? ', tower' : ''}` : 'gone' };
  }
}
