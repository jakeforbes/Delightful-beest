// Water dug with the thimble. See 5.5 (the thimble: water) in docs/design.md.
//
// With the thimble on, rubbing the bare earth back and forth scratches it up; keep at it and
// the scrape deepens until water seeps up into it and it's a little pond. Scratch at its edge
// and the water runs on into the new scrape, sooner: a stream. Clear water breeds fish, which
// can be caught (press and hold) and fed to the beest. A poop dropped in turns it fetid: green,
// scummed, bubbling, and lizards crawl up out of it as out of the hole. Left alone long enough
// without fresh filth, it clears.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { ps1Lambert, ps1Phong } from '../render/ps1.js';
import { makeFish } from './models.js';
import { spawnLizard } from './wares2.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

const CLEAR = new THREE.Color(0x3a6a8a);
const FETID = new THREE.Color(0x4a5a22);
const EARTH = new THREE.Color(0x2a1c12);

export class Waters {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.sites = []; // scrapes, and the water in them: { pos, digs, need, water, mesh, pool, body }
    this.bodies = []; // joined-up waters: { id, sites, fetid, cleanFor, fishIn, lizardIn }
    this.fish = []; // swimming
    this.nextBody = 1;
    // the bare earth answers a thimbled finger (only then: a bare finger's strokes on it go
    // through to nothing, as ever)
    this.ground = {
      name: 'ground',
      get pickable() {
        return !!session.thimble;
      },
      onRubReversal: (e) => this.scratch(e),
    };
  }

  /** Bare earth here: not the box, a fallen wall, a hole, the field or a fountain. */
  diggable(p) {
    const s = this.s;
    if (s.groundHeight(p.x, p.z) > 0.002) return false;
    if (Math.hypot(p.x, p.z) > s.lightRadius - 0.05) return false;
    for (const h of s.wares2?.holes ?? []) if (Math.hypot(p.x - h.at.x, p.z - h.at.z) < 0.15) return false;
    for (const q of s.boneAge?.plots ?? []) if (Math.hypot(p.x - q.pos.x, p.z - q.pos.z) < 0.1) return false;
    if (s.shrine?.altar && Math.hypot(p.x - s.shrine.altar.pos.x, p.z - s.shrine.altar.pos.z) < 0.18) return false;
    return true;
  }

  /** A back-and-forth of the thimbled finger over the earth. */
  scratch(e) {
    const s = this.s;
    if (!s.thimble) return;
    const p = s.groundPoint(e.ndc, 0);
    if (!p || !this.diggable(p)) return;
    const cfg = tuning.water;
    // the nearest scrape (or water) under the finger, or a new one
    let site = null;
    let best = cfg.radius * 0.8;
    for (const st of this.sites) {
      const d = Math.hypot(st.pos.x - p.x, st.pos.z - p.z);
      if (d < best) {
        best = d;
        site = st;
      }
    }
    if (site?.water) {
      // already water here: it ripples
      this.ripple(p, 0.5);
      return;
    }
    if (!site) {
      // beside water, the water runs into it sooner: a stream
      const byWater = this.sites.some((st) => st.water && Math.hypot(st.pos.x - p.x, st.pos.z - p.z) < cfg.radius * 2.1);
      site = this.newSite(new THREE.Vector3(p.x, 0, p.z), byWater ? cfg.digsToExtend : cfg.digsForWater);
    }
    site.digs++;
    const k = Math.min(1, site.digs / site.need);
    site.mesh.scale.setScalar(0.3 + 0.7 * k);
    site.mesh.material.color.copy(EARTH).lerp(new THREE.Color(0x1a120a), k);
    s.dustPuff(new THREE.Vector3(p.x, 0.01, p.z), false, 1);
    sfx.rustle(0.4);
    if (Math.random() < 0.5) sfx.tink?.(0.3);
    if (site.digs >= site.need) this.flood(site);
  }

  newSite(pos, need) {
    const s = this.s;
    const cfg = tuning.water;
    // the scraped earth: a dark patch, deepening
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(cfg.radius, 12), ps1Lambert({ color: EARTH.clone() }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.002, pos.z);
    mesh.scale.setScalar(0.3);
    s.scene.add(mesh);
    const site = { pos, digs: 0, need, water: false, mesh, pool: null };
    this.sites.push(site);
    return site;
  }

  /** Water seeps up into the scrape: it's a pond (or the stream runs on into it). */
  flood(site) {
    const s = this.s;
    const cfg = tuning.water;
    site.water = true;
    site.mesh.scale.setScalar(1.12); // a muddy rim
    const pool = new THREE.Mesh(new THREE.CircleGeometry(cfg.radius, 14), ps1Phong({ color: CLEAR.clone(), specular: 0x9ab8d0, shininess: 70, transparent: true, opacity: 0.78 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(site.pos.x, 0.004, site.pos.z);
    pool.scale.setScalar(0.01);
    s.scene.add(pool);
    site.pool = pool;
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 1.2);
      pool.scale.setScalar(0.01 + 0.99 * t);
      return t < 1;
    });
    // its body of water: a new one, or joined to those it touches (which join each other)
    const touching = this.bodies.filter((b) => b.sites.some((o) => o.pos.distanceTo(site.pos) < cfg.radius * 2.1));
    let body;
    if (!touching.length) {
      body = { id: this.nextBody++, sites: [], fetid: false, cleanFor: 0, fishIn: cfg.firstFishSec, lizardIn: tuning.lizard.firstAfterSec };
      this.bodies.push(body);
    } else {
      body = touching[0];
      for (const o of touching.slice(1)) {
        body.sites.push(...o.sites);
        body.fetid ||= o.fetid;
        this.bodies = this.bodies.filter((b) => b !== o);
      }
    }
    body.sites.push(site);
    site.body = body;
    this.tint(body);
    sfx.glug?.(0.6);
    s.afterDelay(0.4, () => sfx.trickle?.(0.8));
    this.ripple(site.pos, 1);
  }

  /**
   * Keep a skeleton out of the water (they won't go in), and the naked folk out of foul water:
   * standing in it, it's put back out at the edge. A bather (garden.js) is let be.
   */
  keepOut(sk) {
    if (sk.bathing) return;
    const r = tuning.water.radius + 0.025;
    for (const st of this.sites) {
      if (!st.water) continue;
      if (sk.skinned && !st.body?.fetid) continue; // (the naked folk don't mind clear water)
      const away = sk.pos.clone().sub(st.pos).setY(0);
      if (away.length() >= r) continue;
      if (away.lengthSq() < 1e-8) away.set(1, 0, 0);
      away.setLength(r);
      sk.pos.x = st.pos.x + away.x;
      sk.pos.z = st.pos.z + away.z;
    }
  }

  /** Clear water to bathe in, nobody in it: its sites. */
  baths(except = null) {
    const taken = new Set((this.s.horde?.list ?? []).filter((k) => k !== except && k.gjob?.kind === 'bathe').map((k) => k.gjob.site));
    return this.sites.filter((st) => st.water && !st.body?.fetid && !taken.has(st));
  }

  /** Is this point in water? Returns its site, or null. */
  siteAt(p, margin = 0) {
    for (const st of this.sites) if (st.water && Math.hypot(st.pos.x - p.x, st.pos.z - p.z) < tuning.water.radius - margin) return st;
    return null;
  }

  /** Its colour: clear and blue-dark, or (fetid) green and scummed. */
  tint(body) {
    for (const st of body.sites) st.pool?.material.color.copy(body.fetid ? FETID : CLEAR);
  }

  /** A poop in the water: it sinks, and the water turns. */
  foul(body, poop) {
    const s = this.s;
    const m = poop.mesh;
    const from = m.position.clone();
    s.removeLoose(poop);
    s.scene.add(m);
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 1.5);
      m.position.set(from.x, from.y - 0.04 * t, from.z);
      m.scale.multiplyScalar(1 - dt * 0.6);
      if (t < 1) return true;
      m.removeFromParent();
      return false;
    });
    sfx.plop?.(1);
    sfx.glug?.(0.5);
    const was = body.fetid;
    body.fetid = true;
    body.cleanFor = 0;
    this.tint(body);
    if (!was) {
      // the fish in it die, belly up
      for (const f of [...this.fish]) if (f.body === body) this.die(f);
    }
  }

  ripple(p, strength = 1) {
    const s = this.s;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      s.smoke.spawn({
        pos: new THREE.Vector3(p.x + Math.cos(a) * 0.015, 0.008, p.z + Math.sin(a) * 0.015),
        vel: new THREE.Vector3(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07),
        life: 0.7,
        size: 0.008,
        grow: 0.5,
        colors: [new THREE.Color(0xd8ecf8), new THREE.Color(0x7aa0b8)],
        opacity: 0.5 * strength,
      });
    }
  }

  // ------------------------------------------------------------- fish

  /** A point in the body's water, a little in from its edge. */
  spotIn(body) {
    const st = body.sites[Math.floor(Math.random() * body.sites.length)];
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * tuning.water.radius * 0.65;
    return new THREE.Vector3(st.pos.x + Math.cos(a) * r, 0, st.pos.z + Math.sin(a) * r);
  }

  spawnFish(body, at = null) {
    const s = this.s;
    const mesh = makeFish(Math.floor(Math.random() * 1e6));
    mesh.scale.setScalar(tuning.water.fishSize);
    const pos = at ? at.clone().setY(0) : this.spotIn(body);
    mesh.position.set(pos.x, 0.0, pos.z);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const fish = {
      name: 'fish',
      mesh,
      pos: mesh.position,
      body,
      goal: this.spotIn(body),
      heading: Math.random() * Math.PI * 2,
      state: 'swim', // swim | dart
      t: Math.random() * 10,
      pickPriority: true,
      onTap: () => this.dart(fish),
      holdToPick: true,
      onDragStart: (e) => this.catch(fish, e),
      onDragMove: (e) => fish.loose?.onDragMove?.(e),
      onDragEnd: (e) => fish.loose?.onDragEnd?.(e),
      /** Snapped up by a hunting beest: a dead fish, eaten if it has room. */
      kill: () => this.die(fish),
    };
    mesh.traverse((o) => (o.userData.entity = fish));
    s.pickables.push(mesh);
    this.fish.push(fish);
    // up it comes, out of the mud
    this.ripple(pos, 0.6);
    return fish;
  }

  /** Tapped: it darts off across the water. */
  dart(fish) {
    fish.goal = this.spotIn(fish.body);
    fish.state = 'dart';
    fish.dartFor = 0.5;
    this.ripple(fish.pos, 0.8);
    sfx.plop?.(0.6);
  }

  /** Pulled out of the water: a loose, flopping fish, to carry to the beest. */
  catch(fish, e) {
    const s = this.s;
    const loose = this.landed(fish, true);
    // straight into the finger
    fish.loose = loose;
    loose.onDragStart(e);
    sfx.splurt?.(0.4);
    this.ripple(fish.pos, 1);
  }

  /** Out of the water (caught, or dead): a loose fish lying on the ground. Returns it. */
  landed(fish, alive) {
    const s = this.s;
    this.fish = this.fish.filter((f) => f !== fish);
    s.pickables = s.pickables.filter((x) => x !== fish.mesh);
    const p = fish.pos.clone();
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y + 0.03, p.z)
        .setLinearDamping(1.5)
        .setAngularDamping(2),
    );
    s.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.022, 0.012).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2))).setDensity(300).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    const loose = {
      name: alive ? 'fish' : 'dead fish',
      kind: 'fish',
      body,
      mesh: fish.mesh,
      prevVel: new THREE.Vector3(),
      food: { kind: 'fish', amount: 1 },
      alive,
      flopFor: alive ? tuning.water.flopSec : 0,
      flopIn: 0.3,
      onTap: () => sfx.splurt?.(0.2),
    };
    s.holdable(loose, 0.1);
    fish.mesh.traverse((o) => (o.userData.entity = loose));
    s.pickables.push(fish.mesh);
    s.synced.push({ body, object: fish.mesh });
    s.foods.add(loose);
    this.out ??= [];
    this.out.push(loose);
    return loose;
  }

  /** Dead (killed by a hunter, or the water's gone foul): belly up, a loose fish to be eaten. */
  die(fish) {
    if (!this.fish.includes(fish)) return null;
    fish.mesh.rotation.x = Math.PI;
    return this.landed(fish, false);
  }

  /** The fish swimming, as prey for a hunting beest: { pos, state, kill() }. */
  get preys() {
    return this.fish.map((f) => ({ pos: f.pos, state: 'out', live: f, kill: () => this.die(f) }));
  }

  updateFish(dt, gameDt) {
    const cfg = tuning.water;
    // a fish that's lived long enough in clear water leaves it (fishfolk.js)
    for (const f of [...this.fish]) {
      if (f.body.fetid) continue;
      f.age = (f.age ?? 0) + gameDt;
      if (f.age >= cfg.fishLeaveSec && this.s.fishFolk) {
        this.fish = this.fish.filter((x) => x !== f);
        this.s.pickables = this.s.pickables.filter((x) => x !== f.mesh);
        f.mesh.removeFromParent();
        this.s.fishFolk.leave(f, this);
      }
    }
    for (const f of this.fish) {
      f.t += dt;
      const speed = f.state === 'dart' ? cfg.fishSpeed * 4 : cfg.fishSpeed;
      if (f.state === 'dart') {
        f.dartFor -= dt;
        if (f.dartFor <= 0) f.state = 'swim';
      }
      const to = f.goal.clone().sub(f.pos).setY(0);
      const d = to.length();
      if (d < 0.01) f.goal = this.spotIn(f.body);
      else {
        const want = Math.atan2(-to.z, to.x);
        let turn = want - f.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        f.heading += turn * Math.min(1, dt * 4);
        f.pos.x += Math.cos(f.heading) * speed * dt;
        f.pos.z -= Math.sin(f.heading) * speed * dt;
      }
      // keep to its water
      if (!this.siteAt(f.pos, 0.01)) {
        const home = this.spotIn(f.body);
        f.pos.lerp(home.setY(f.pos.y), Math.min(1, dt * 3));
      }
      f.pos.y = 0.002 + 0.002 * Math.sin(f.t * 2);
      f.mesh.rotation.y = f.heading;
      f.mesh.userData.tail.rotation.y = Math.sin(f.t * (f.state === 'dart' ? 30 : 9)) * 0.5;
      if (Math.random() < dt * 0.15) this.ripple(f.pos, 0.3);
    }
    // landed ones flop (and one flopping back into the water swims off again)
    for (const L of [...(this.out ?? [])]) {
      if (L.gone) {
        this.out = this.out.filter((x) => x !== L);
        continue;
      }
      if (!L.alive || L.held) continue;
      const q = L.body.translation();
      const site = this.siteAt(q, 0.005);
      if (site && !site.body.fetid) {
        // back in: it swims again
        const fish = { mesh: L.mesh };
        this.s.removeLoose(L);
        this.out = this.out.filter((x) => x !== L);
        L.mesh.removeFromParent();
        const f = this.spawnFish(site.body, new THREE.Vector3(q.x, 0, q.z));
        f.mesh.scale.copy(fish.mesh.scale);
        continue;
      }
      L.flopFor -= gameDt;
      L.flopIn -= dt;
      if (L.flopFor > 0 && L.flopIn <= 0) {
        L.flopIn = 0.4 + Math.random() * 0.6;
        const m = L.body.mass();
        L.body.applyImpulse({ x: (Math.random() - 0.5) * 0.3 * m, y: 0.5 * m, z: (Math.random() - 0.5) * 0.3 * m }, true);
        L.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * 0.002 * m, y: 0, z: (Math.random() - 0.5) * 0.002 * m }, true);
        sfx.splurt?.(0.15);
      }
      if (L.flopFor <= 0) {
        L.alive = false;
        L.name = 'dead fish';
      }
    }
  }

  // ------------------------------------------------------------- every frame

  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.water;
    if (!this.sites.length) return;
    // poop in the water fouls it
    for (const poop of s.poops ?? []) {
      if (poop.gone || poop.held || poop.planted) continue;
      const q = poop.body.translation();
      const site = this.siteAt(q, 0.01);
      if (site && q.y < 0.08) this.foul(site.body, poop);
    }
    for (const body of this.bodies) {
      if (body.fetid) {
        // scummed and bubbling; lizards crawl up out of it, as out of the hole
        if (Math.random() < dt * 1.5 * body.sites.length) {
          const p = this.spotIn(body);
          s.smoke.spawn({
            pos: p.setY(0.008),
            vel: new THREE.Vector3(0, 0.03, 0),
            life: 0.8,
            size: 0.008,
            grow: 1,
            colors: [new THREE.Color(0x7a8a3a), new THREE.Color(0x4a5a22)],
            opacity: 0.6,
          });
        }
        body.lizardIn -= gameDt;
        if (body.lizardIn <= 0) {
          body.lizardIn = tuning.lizard.everySec;
          if ((s.wares2?.lizards.length ?? 0) < tuning.lizard.maxOut && Math.random() < tuning.lizard.chance) {
            const site = body.sites[Math.floor(Math.random() * body.sites.length)];
            spawnLizard(s, { at: site.pos.clone().setY(0), open: true });
            sfx.glug?.(0.3);
          }
        }
        // left alone long enough, with nothing more fouling it, it clears
        body.cleanFor += gameDt;
        if (body.cleanFor >= cfg.clearsAfterSec) {
          body.fetid = false;
          this.tint(body);
          sfx.trickle?.(0.6);
        }
      } else {
        // clear: fish come up in it
        body.fishIn -= gameDt;
        const here = this.fish.filter((f) => f.body === body).length;
        if (body.fishIn <= 0) {
          body.fishIn = cfg.fishEverySec;
          if (here < Math.ceil(body.sites.length * cfg.fishPerSite)) this.spawnFish(body);
        }
      }
    }
    this.updateFish(dt, gameDt);
  }

  meters() {
    if (!this.sites.length) return {};
    const scrapes = this.sites.filter((x) => !x.water);
    const out = {};
    if (scrapes.length) out.scrapes = scrapes.map((x) => `${x.digs}/${x.need}`).join(', ');
    if (this.bodies.length) out.water = this.bodies.map((b) => `${b.sites.length} wide, ${b.fetid ? `fetid (clears in ${Math.max(0, tuning.water.clearsAfterSec - b.cleanFor).toFixed(0)}s)` : 'clear'}`).join('; ');
    if (this.fish.length) out.fish = this.fish.length;
    return out;
  }

  /** Debug: a pond dug at once, near the beest (on the bare earth). */
  debugPond() {
    const s = this.s;
    const b = s.beest?.pos ?? new THREE.Vector3();
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.55 + Math.random() * 0.3;
      const p = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.9);
      if (!this.diggable(p) || this.siteAt(p)) continue;
      const site = this.newSite(p, 1);
      site.digs = 1;
      this.flood(site);
      return site;
    }
    return null;
  }
}
