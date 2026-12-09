// Braziers, and the moth-winged demon that lights draw. See 5.5 (light and dark) in
// docs/design.md.
//
// Three iron braziers stand out in the dark, hidden till a light falls on them. Bring a burning
// torch to one (its head over the coals) and it catches: the torch is spent, and the brazier burns
// on for good, a fixed light like a candle's but wider, pushing the edges of the play space out,
// keeping the hands off, opening the dark to the view.
//
// With three lights or more burning (candles, lit braziers, the cherubs' gardens, the unicorn's
// glow: not a torch dropped for a moment), now and then a little moth-winged demon comes out of
// the dark, drawn to them: it flutters from light to light, circling each a while, shedding dust,
// and goes again. Only to be looked at (tap it and it starts and flutters off).

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeBrazier, makeMothDemon } from './models.js';
import { flickerFlame } from './torches.js';
import { G_WORLD, G_LOOSE, G_THROWN, groups } from './groups.js';

const rand = ([a, b]) => a + Math.random() * (b - a);

export class Braziers {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = [];
    this.moth = null;
    this.mothIn = rand(tuning.moth.everySec) * 0.5;
    this.mothVisits = 0;
  }

  /** Out in the dark, spread round the box, hidden: at the start of a run (once the light's there). */
  place() {
    const s = this.s;
    const cfg = tuning.brazier;
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < cfg.count; i++) {
      const a = a0 + (i / cfg.count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const r = cfg.from + Math.random() * (cfg.to - cfg.from);
      const at = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
      const mesh = makeBrazier(Math.floor(Math.random() * 1e6));
      mesh.position.set(at.x, s.groundHeight(at.x, at.z), at.z);
      mesh.rotation.y = Math.random() * Math.PI * 2;
      s.scene.add(mesh);
      const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, 0, at.z));
      s.world.createCollider(RAPIER.ColliderDesc.cylinder(0.17, 0.07).setTranslation(0, 0.17, 0).setCollisionGroups(groups(G_WORLD, G_LOOSE | G_THROWN)), body);
      // its own light (made once, dark till it's lit: lights are costly to add later)
      const lamp = new THREE.PointLight(0xff9040, 0, cfg.radius * 3, 1.5);
      lamp.position.set(at.x, mesh.userData.rimY + 0.08, at.z);
      s.scene.add(lamp);
      const target = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.4, 6), new THREE.MeshBasicMaterial({ visible: false }));
      target.position.y = 0.2;
      mesh.add(target);
      const brazier = {
        name: 'brazier',
        kind: 'brazier',
        body,
        mesh,
        lamp,
        at,
        lit: false,
        pickPriority: false,
        onTap: () => {
          sfx.knock(0.3);
          if (brazier.lit) sfx.crack(0.3);
        },
      };
      mesh.traverse((o) => (o.userData.entity = brazier));
      s.pickables.push(mesh);
      this.list.push(brazier);
      brazier.hiddenNow = true;
      s.light.hide(brazier);
    }
  }

  /** The lit ones, as lights: [{ x, z, r }]. */
  lights() {
    return this.list.filter((b) => b.lit).map((b) => ({ x: b.at.x, z: b.at.z, r: tuning.brazier.radius }));
  }

  /** Lit from a torch: it catches, and the torch is spent. */
  light(brazier, torch) {
    const s = this.s;
    brazier.lit = true;
    brazier.mesh.userData.flame.visible = true;
    brazier.mesh.userData.coals.emissive.set(0x8a2a08);
    brazier.mesh.visible = true;
    s.removeLoose(torch);
    sfx.fireStart(1.2);
    sfx.crack(0.6);
    const top = brazier.at.clone().setY(brazier.mesh.userData.rimY + 0.05);
    for (let i = 0; i < 6; i++) s.torches?.spark(top);
    s.smoke?.spawn({ pos: top, vel: new THREE.Vector3(0, 0.3, 0), life: 1.4, size: 0.05, grow: 1.5, colors: [new THREE.Color(0x5a5048), new THREE.Color(0x2a2622)], opacity: 0.5 });
  }

  /** The lights that last (not torches, nor the abyss's glow): candles, lit braziers, gardens, the unicorn's glow. [{ x, z, r }] */
  lasting() {
    const s = this.s;
    const out = [];
    for (const c of s.light?.candles() ?? []) {
      const p = c.body.translation();
      out.push({ x: p.x, z: p.z, r: tuning.candle.radius });
    }
    out.push(...this.lights());
    for (const g of s.cherubs?.gardens ?? []) out.push({ x: g.pos.x, z: g.pos.z, r: tuning.cherub.gardenLight });
    out.push(...(s.unicorns?.lights() ?? []));
    return out;
  }

  /** How many lights burn that count for the moth (and the fan flowers). */
  lightCount() {
    return this.lasting().length;
  }

  update(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.brazier;
    for (const b of this.list) {
      if (b.lit) {
        // a steady fire, crackling, now and then a spark going up
        const flick = flickerFlame(b.mesh.userData.flame, s.time, 0, b.body.handle);
        b.lamp.intensity = cfg.lightIntensity * flick;
        if (Math.random() < realDt * 0.8) s.torches?.spark(b.at.clone().setY(b.mesh.userData.rimY + 0.05));
        if (Math.random() < realDt * 0.3) sfx.crack(0.08);
        continue;
      }
      // a burning torch's head brought over its coals: it catches
      if (b.hiddenNow) continue;
      for (const t of s.torches?.burning() ?? []) {
        const h = s.torches.headAt(t);
        if (Math.hypot(h.x - b.at.x, h.z - b.at.z) < cfg.lightReach && h.y < b.mesh.userData.rimY + 0.25) {
          this.light(b, t);
          break;
        }
      }
    }
    this.updateMoth(realDt, gameDt);
  }

  // ------------------------------------------------------------- the moth-winged demon

  /** Every light it might visit: [{ at: Vector3 (the flame), r }]. */
  flames() {
    const s = this.s;
    const out = [];
    for (const c of s.light?.candles() ?? []) out.push(c.flameAt());
    for (const b of this.list) if (b.lit) out.push(b.at.clone().setY(b.mesh.userData.rimY + 0.06));
    for (const g of s.cherubs?.gardens ?? []) out.push(g.pos.clone().setY(0.15));
    for (const l of s.unicorns?.lights() ?? []) out.push(new THREE.Vector3(l.x, 0.2, l.z));
    return out;
  }

  updateMoth(realDt, gameDt) {
    const s = this.s;
    const cfg = tuning.moth;
    if (!this.moth) {
      if (this.lightCount() < cfg.lightsFrom || s.visit?.blocking) return;
      this.mothIn -= gameDt;
      if (this.mothIn > 0) return;
      this.mothIn = rand(cfg.everySec);
      this.comeMoth();
      return;
    }
    const m = this.moth;
    m.t += realDt;
    m.left -= gameDt;
    const flames = this.flames();
    // its time's up, or the lights are gone: off into the dark
    if ((m.left <= 0 || flames.length === 0) && !m.leaving) {
      m.leaving = true;
      const a = Math.random() * Math.PI * 2;
      m.goal = new THREE.Vector3(Math.cos(a) * 5, 1.2, Math.sin(a) * 5);
    }
    if (!m.leaving) {
      // from light to light, circling each a while
      m.atLight -= gameDt;
      if (!m.target || m.atLight <= 0) {
        const others = flames.filter((f) => !m.target || f.distanceTo(m.target) > 0.05);
        m.target = (others.length ? others : flames)[Math.floor(Math.random() * (others.length || flames.length))];
        m.atLight = rand(cfg.perLightSec);
      }
      const ang = m.t * 2.2;
      m.goal = m.target.clone().add(new THREE.Vector3(Math.cos(ang) * 0.14, 0.08 + 0.05 * Math.sin(m.t * 3.1), Math.sin(ang) * 0.14));
    }
    // fluttering toward it, unsteadily
    const to = m.goal.clone().sub(m.pos);
    const d = to.length();
    const speed = Math.min(cfg.speed, d * 3);
    m.vel.lerp(to.normalize().multiplyScalar(speed), Math.min(1, realDt * 3));
    m.vel.add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8).multiplyScalar(realDt));
    m.pos.addScaledVector(m.vel, realDt);
    m.pos.y = Math.max(0.08, m.pos.y);
    const mesh = m.mesh;
    mesh.position.copy(m.pos);
    if (m.vel.lengthSq() > 1e-4) {
      const h = Math.atan2(-m.vel.z, m.vel.x);
      let turn = h - mesh.rotation.y;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      mesh.rotation.y += turn * Math.min(1, realDt * 4);
    }
    // the wings beat (fore and hind a little apart), the body bobbing with them
    const beat = Math.sin(m.t * cfg.beatsPerSec * Math.PI * 2);
    for (const [i, w] of mesh.userData.wings.entries()) w.rotation.x = w.userData.side * (0.2 + 0.9 * (i % 2 ? Math.sin(m.t * cfg.beatsPerSec * Math.PI * 2 - 0.4) : beat));
    mesh.userData.body.position.y = -0.008 * beat;
    // shedding dust
    if (Math.random() < realDt * 4) {
      s.smoke?.spawn({ pos: m.pos.clone(), vel: new THREE.Vector3(0, -0.05, 0), life: 1.2, size: 0.01, grow: 0.5, colors: [new THREE.Color(0xc8b08a), new THREE.Color(0x6a5a44)], opacity: 0.5 });
    }
    if (Math.random() < realDt * 1.5) sfx.flutter();
    if (m.leaving && d < 0.3) this.goMoth();
  }

  /** Out of the dark, toward the lights. */
  comeMoth() {
    const s = this.s;
    const mesh = makeMothDemon(Math.floor(Math.random() * 1e6));
    mesh.scale.setScalar(tuning.moth.size);
    const a = Math.random() * Math.PI * 2;
    const pos = new THREE.Vector3(Math.cos(a) * 4.5, 1.2, Math.sin(a) * 4.5);
    mesh.position.copy(pos);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    this.moth = { mesh, pos, vel: new THREE.Vector3(), t: 0, left: rand(tuning.moth.staySec), atLight: 0, target: null, goal: pos.clone(), leaving: false };
    const ent = {
      name: 'moth-winged demon',
      pickPriority: true,
      onTap: () => {
        // it starts, and flutters off
        const m = this.moth;
        if (!m) return;
        sfx.flutter();
        sfx.flutter();
        m.vel.add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 1, (Math.random() - 0.5) * 1.5));
        m.left = 0;
      },
    };
    mesh.traverse((o) => (o.userData.entity = ent));
    s.pickables.push(mesh);
    this.mothVisits++;
    sfx.flutter();
  }

  goMoth() {
    const s = this.s;
    const m = this.moth;
    m.mesh.removeFromParent();
    s.pickables = s.pickables.filter((x) => x !== m.mesh);
    this.moth = null;
  }

  meters() {
    const lit = this.list.filter((b) => b.lit).length;
    const found = this.list.filter((b) => !b.hiddenNow).length;
    const out = { braziers: `${lit} lit, ${found}/${this.list.length} found; lights ${this.lightCount()}` };
    if (this.moth || this.mothVisits) out['moth demon'] = this.moth ? `here (${Math.max(0, this.moth.left).toFixed(0)}s)` : `${this.mothVisits} visit${this.mothVisits === 1 ? '' : 's'}; next in ${Math.max(0, this.mothIn).toFixed(0)}s`;
    return out;
  }
}
