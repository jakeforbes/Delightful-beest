// Fire in the straw, once the beest has hatched: a spark (from the candle, or an ember the
// beest belches) lands in the straw and smoulders; a tap puts it out; left alone it bursts
// into flame and spreads across the straw, charring it, until it burns itself out. A beest
// caught in it burns. See 5.5 (fire in the straw) in docs/design.md.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { BOX, charStraw } from './models.js';

const FLAME_COLOURS = [new THREE.Color(0xfff2b0), new THREE.Color(0xff9a30), new THREE.Color(0xc02808), new THREE.Color(0x200000)];

export class StrawFire {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.spots = []; // smouldering: { pos, t, mesh, entity }
    this.blazes = []; // burning: { pos, t, radius, strength }
    this.burnt = []; // burnt-out patches: { pos, radius } (nothing left there to burn)
    this.embers = []; // flying embers: { pos, vel }
    this.charred = 0;
    this.roaring = false;
  }

  /** Is there straw to burn here: the box's bedding, or a loose tuft? */
  nearStraw(at, reach = 0.06) {
    for (const b of this.burnt) if (Math.hypot(at.x - b.pos.x, at.z - b.pos.z) < b.radius) return false;
    const iw = BOX.w / 2 - BOX.wall;
    const id = BOX.d / 2 - BOX.wall;
    if (Math.abs(at.x) < iw && Math.abs(at.z) < id) return true; // the bedding in the box
    for (const t of this.s.tufts ?? []) {
      if (t.gone || t.burned >= 1) continue;
      const p = t.body.translation();
      if (Math.hypot(p.x - at.x, p.z - at.z) < reach + 0.05) return true;
    }
    return false;
  }

  get burning() {
    return this.blazes.length > 0;
  }

  /** A spark falls into the straw at `at`: it starts to smoulder (unless it's already alight there). */
  spark(at) {
    const s = this.s;
    if (!this.nearStraw(at)) return null;
    for (const sp of this.spots) if (sp.pos.distanceTo(at) < 0.08) return null;
    for (const b of this.blazes) if (Math.hypot(at.x - b.pos.x, at.z - b.pos.z) < b.radius) return null;
    const pos = new THREE.Vector3(at.x, s.groundHeight(at.x, at.z) + 0.008, at.z);
    const mesh = new THREE.Group();
    mesh.position.copy(pos);
    const coal = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff6a10 }));
    coal.scale.set(1.4, 0.5, 1.2);
    mesh.add(coal);
    // a bigger, invisible target for the finger
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    s.scene.add(mesh);
    const spot = {
      pos,
      t: 0,
      mesh,
      coal,
      entity: { name: 'smouldering straw', pickPriority: true, onTap: () => this.putOut(spot) },
    };
    mesh.traverse((o) => (o.userData.entity = spot.entity));
    s.pickables.push(mesh);
    this.spots.push(spot);
    sfx.crack(0.25);
    sfx.crackle(1, 0.1);
    return spot;
  }

  /** A tap on the smouldering spot: smothered, with a hiss and a puff of steam. */
  putOut(spot) {
    const s = this.s;
    this.removeSpot(spot);
    sfx.fizzle();
    sfx.buzz(15);
    for (let i = 0; i < 8; i++) {
      s.smoke.spawn({
        pos: spot.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.01, (Math.random() - 0.5) * 0.04)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.2 + Math.random() * 0.15, (Math.random() - 0.5) * 0.1),
        life: 1.2,
        size: 0.04,
        grow: 2,
        colors: [new THREE.Color(0xd8d4cc), new THREE.Color(0x6a6660)],
        opacity: 0.6,
      });
    }
  }

  removeSpot(spot) {
    const s = this.s;
    spot.mesh.removeFromParent();
    s.pickables = s.pickables.filter((x) => x !== spot.mesh);
    this.spots = this.spots.filter((x) => x !== spot);
  }

  /** Too late: it bursts into flame. */
  ignite(at) {
    this.blazes.push({ pos: at.clone(), t: 0, radius: 0.05, strength: 0 });
    sfx.fireStart(1.2);
    sfx.crack(0.6);
    sfx.buzz(40);
    this.roaring = true;
  }

  /** An ember belched up by the beest, flung out from `from`. It may set the straw alight where it lands. */
  throwEmber(from, vel) {
    this.embers.push({ pos: from.clone(), vel: vel.clone(), t: 0 });
  }

  /** realDt for the look of it, gameDt for the timers. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.fire;

    // flying embers: a glowing speck arcing down, trailing sparks
    for (const e of [...this.embers]) {
      e.t += dt;
      e.vel.y -= 1.6 * dt;
      e.pos.addScaledVector(e.vel, dt);
      s.flames.spawn({ pos: e.pos.clone(), vel: new THREE.Vector3(0, 0.05, 0), life: 0.25, size: 0.014, grow: -1, colors: [new THREE.Color(0xffd080), new THREE.Color(0xff4010)] });
      const floor = s.groundHeight(e.pos.x, e.pos.z);
      if (e.pos.y <= floor + 0.005 || e.t > 3) {
        this.embers = this.embers.filter((x) => x !== e);
        if (Math.random() < tuning.ember.igniteChance && this.spark(e.pos)) continue;
        sfx.fizzle(0.3);
        s.smoke.spawn({ pos: e.pos.clone(), vel: new THREE.Vector3(0, 0.15, 0), life: 0.8, size: 0.03, grow: 1.5, colors: [new THREE.Color(0x8a847c)], opacity: 0.5 });
      }
    }

    // smouldering spots: a glowing coal, a thread of smoke, a quiet crackle, and then flame
    for (const spot of [...this.spots]) {
      spot.t += gameDt;
      const k = Math.min(1, spot.t / cfg.smoulderSec);
      const pulse = 0.6 + 0.4 * Math.sin(s.time * (6 + 10 * k));
      spot.coal.material.color.setRGB(1, 0.3 + 0.25 * pulse, 0.05);
      spot.coal.scale.set(1.4 + k, 0.5, 1.2 + k);
      if (Math.random() < dt * (4 + 10 * k)) {
        s.smoke.spawn({
          pos: spot.pos.clone().add(new THREE.Vector3(0, 0.01, 0)),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.04, 0.22, (Math.random() - 0.5) * 0.04),
          life: 1.6,
          size: 0.035 + 0.04 * k,
          grow: 1.8,
          colors: [new THREE.Color(0x6a625a), new THREE.Color(0x2a2622)],
          opacity: 0.5 + 0.3 * k,
        });
      }
      if (Math.random() < dt * (1 + 6 * k)) {
        s.flames.spawn({
          pos: spot.pos.clone(),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.2 + Math.random() * 0.2, (Math.random() - 0.5) * 0.1),
          life: 0.4,
          size: 0.01,
          grow: -0.8,
          colors: [new THREE.Color(0xffb040), new THREE.Color(0xa02008)],
        });
      }
      sfx.crackle(0.15 + 0.4 * k, dt);
      if (spot.t >= cfg.smoulderSec) {
        this.removeSpot(spot);
        this.ignite(spot.pos);
      }
    }

    // blazes: flames spread across the straw, then die down, leaving it charred
    let light = null;
    for (const b of [...this.blazes]) {
      b.t += gameDt;
      const dying = Math.max(0, (b.t - (cfg.burnSec - 2)) / 2);
      b.strength = Math.max(0, 1 - dying) * Math.min(1, b.t / 0.5);
      b.radius = Math.min(cfg.maxRadius, 0.05 + cfg.spreadPerSec * b.t);
      if (!light || b.strength > light.strength) light = b;
      let n = 60 * b.strength * dt;
      while (n > 0) {
        if (Math.random() < n) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * b.radius;
          const at = new THREE.Vector3(b.pos.x + Math.cos(a) * d, 0, b.pos.z + Math.sin(a) * d);
          if (this.nearStraw(at)) {
            at.y = s.groundHeight(at.x, at.z) + 0.03;
            s.flames.spawn({
              pos: at,
              vel: new THREE.Vector3((Math.random() - 0.5) * 0.08, 0.35 + Math.random() * 0.35, 0),
              life: 0.45 + Math.random() * 0.5,
              size: 0.06 + Math.random() * 0.08,
              grow: -0.6,
              colors: FLAME_COLOURS,
            });
          }
        }
        n -= 1;
      }
      if (Math.random() < dt * 8 * b.strength) {
        s.smoke.spawn({
          pos: new THREE.Vector3(b.pos.x + (Math.random() - 0.5) * b.radius, 0.4, b.pos.z),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.06, 0.4, 0),
          life: 2.2,
          size: 0.12,
          grow: 2,
          colors: [new THREE.Color(0x3a3430), new THREE.Color(0x141210)],
          opacity: 0.55,
        });
      }
      // loose straw in reach shrivels and is gone
      for (const tuft of s.tufts ?? []) {
        if (tuft.gone) continue;
        const p = tuft.body.translation();
        if (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) > b.radius) continue;
        tuft.burned = Math.min(1, (tuft.burned ?? 0) + gameDt / cfg.tuftBurnSec);
        s.foods.delete(tuft); // burnt straw is no food
        tuft.mesh.scale.setScalar(Math.max(0.05, 1 - tuft.burned * 0.9));
        if (tuft.burned >= 1) s.removeLoose(tuft);
      }
      // the bedding chars
      this.charred = Math.min(1, this.charred + gameDt * 0.08 * b.strength);
      charStraw(this.charred);
      // and whatever's standing in it
      const beest = s.beest;
      if (beest && b.strength > 0.3) {
        const p = beest.pos;
        if (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) < b.radius * 0.9) beest.inFire?.(gameDt, b.pos);
      }
      if (b.t >= cfg.burnSec) {
        this.blazes = this.blazes.filter((x) => x !== b);
        this.burnt.push({ pos: b.pos.clone(), radius: b.radius });
      }
    }
    if (light) {
      s.fireLight.position.set(light.pos.x, 0.35, light.pos.z);
      s.fireLight.intensity = (2.2 + Math.sin(s.time * 31) * 0.5 + Math.sin(s.time * 17) * 0.4) * light.strength;
      sfx.crackle(0.6 * light.strength, dt);
      if (this.roaring && light.strength < 0.5 && light.t > 1) {
        this.roaring = false;
        sfx.fireStop(2);
      }
    } else if (this.roaring) {
      this.roaring = false;
      sfx.fireStop(1);
    } else if (!s.egg?.burn) {
      s.fireLight.intensity = 0;
    }
  }

  meters() {
    if (!this.spots.length && !this.blazes.length) return {};
    return {
      fire: [
        ...this.spots.map((sp) => `smouldering ${(tuning.fire.smoulderSec - sp.t).toFixed(0)}s`),
        ...this.blazes.map((b) => `burning ${b.radius.toFixed(2)}m`),
      ].join(', '),
    };
  }
}
