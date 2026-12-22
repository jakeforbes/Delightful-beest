// The end of the world, part two (5.9): the catastrophe. `doom.calmSec` after the work is done
// (the beest in the ark, on the tower's top, or in the holy light), it comes, tied to the choice:
//
// - The ark: the flood. Rain, thunder; the waters rise over everything. The ark floats up on them,
//   rocking, then founders and goes down; the beest comes up out of it and flails on the waves,
//   then goes limp, drowned. The waters go down, leaving bare mud and the drowned beest.
// - The tower: the earthquake. The ground shakes, harder and harder; the tower comes down tier by
//   tier, the beest falling from its top; the world crumbles to rubble, the beest broken upon it.
// - The procession: the fire. A ring of fire comes in out of the dark, burning all it passes
//   (the dead, the horses, the wheels, the box, everything) to ash; it closes on the beest under
//   its holy light, and burns it. Ash, embers, the beest charred.
//
// Then it's dead (`beestDead`, how: drowned / broken / burned in the end of the world), and Bosch
// comes as after any death, but this time... (stages/death.js, wings.js).

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

const smooth = (k) => k * k * (3 - 2 * k);

export class Doom {
  /** @param {import('./session.js').Session} s */
  constructor(s) {
    this.s = s;
    this.kind = null; // 'flood' | 'quake' | 'fire'
    this.t = 0;
    this.waitT = 0;
    this.done = false;
    this.rubble = [];
    this.falling = [];
  }

  get active() {
    return !!this.kind;
  }

  /** Every frame: waiting on the end of the work, then the catastrophe itself. */
  update(realDt, gameDt) {
    const s = this.s;
    const E = s.endgame;
    if (!E?.way || this.over) return;
    if (!this.kind) {
      // its moment: the beest in the ark, at the top, or lit
      const ready = (E.way === 'ark' && E.aboard) || (E.way === 'babel' && E.atTop) || (E.way === 'procession' && E.shaft?.k >= 1);
      if (!ready) return;
      this.waitT += gameDt;
      if (this.waitT >= tuning.doom.calmSec) this.begin({ ark: 'flood', babel: 'quake', procession: 'fire' }[E.way]);
      return;
    }
    this.t += realDt;
    if (this.kind === 'flood') this.flood(realDt);
    else if (this.kind === 'quake') this.quake(realDt);
    else this.fire(realDt);
    // the corpse, where it lies (after the beest's own update has posed it)
    const b = s.beest;
    if (this.corpse && b) {
      b.pos.copy(this.corpse.at);
      b.mesh.position.copy(this.corpse.at);
      b.mesh.rotation.set(0, this.corpse.heading, this.corpse.roll);
      b.mesh.visible = true;
      if (this.kind === 'fire') this.char(b.mesh); // (kept black, whatever its skin does)
    }
  }

  begin(kind) {
    const s = this.s;
    this.kind = kind;
    if (s.endgame) s.endgame.leading = null; // (the beest's ours now)
    this.t = 0;
    s.doomKind = kind;
    s.yardView = true;
    s.zoomOut = Math.max(s.zoomOut ?? 0, 0.35);
    sfx.darkStir(1);
    if (kind === 'flood') {
      // the rain
      const n = 500;
      const pos = new Float32Array(n * 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x8aa0b0, transparent: true, opacity: 0.55 }));
      this.rain.frustumCulled = false;
      this.rainDrops = Array.from({ length: n }, () => new THREE.Vector3((Math.random() - 0.5) * 7, Math.random() * 3, (Math.random() - 0.5) * 6));
      s.scene.add(this.rain);
      // the waters
      const wgeo = new THREE.PlaneGeometry(14, 14, 48, 48);
      wgeo.rotateX(-Math.PI / 2);
      this.water = new THREE.Mesh(wgeo, new THREE.MeshLambertMaterial({ color: 0x24384a, emissive: new THREE.Color(0x0a1620), transparent: true, opacity: 0.9 }));
      this.water.position.y = -0.05;
      this.waterBase = Float32Array.from(wgeo.attributes.position.array);
      s.scene.add(this.water);
    }
    if (kind === 'fire') this.front = s.lightRadius + 0.8;
  }

  // ---------------------------------------------------------------- the world erased

  /** Everything gone but the ground, the lights, the beest (and what the end itself has made). */
  erase(keep = []) {
    const s = this.s;
    if (this.erased) return;
    this.erased = true;
    const spare = new Set([s.beest?.mesh, s.camera, s.groundMesh, this.water, this.rain, this.cover, ...this.rubble, ...keep].filter(Boolean));
    for (const o of [...s.scene.children]) {
      if (spare.has(o) || o.isLight || o.userData.keepAtEnd) continue;
      o.visible = false;
      o.userData.erased = true;
    }
    s.pickables = s.beest ? [s.beest.mesh] : [];
  }

  /** Bare mud, rubble or ash over all the ground there was (and the ground's stains under it). */
  coverGround(color, emissive = 0x000000) {
    const s = this.s;
    if (this.cover) return;
    const r = s.lightRadius + 2;
    this.cover = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(emissive) }));
    this.cover.rotation.x = -Math.PI / 2;
    this.cover.position.y = 0.02;
    this.cover.userData.keepAtEnd = true;
    s.scene.add(this.cover);
  }

  /** The beest dead: drowned, broken or burned, where `at` is. */
  kill(how, at, roll = Math.PI / 2) {
    const s = this.s;
    const b = s.beest;
    if (!b || this.done) return;
    this.done = true;
    this.corpse = { at: at.clone(), heading: b.heading ?? 0, roll };
    if (b.state !== 'scripted') b.state = 'scripted';
    s.endOfWorld = true;
    s.diedAt ??= s.clock;
    sfx.peep(0.3);
    s.afterDelay(tuning.doom.mournAfterSec, () => {
      b.state = 'dead';
      s.events.dispatchEvent({ type: 'beestDead', how });
    });
  }

  // ---------------------------------------------------------------- the flood

  flood(dt) {
    const s = this.s;
    const cfg = tuning.doom;
    const t = this.t;
    const b = s.beest;
    // the rain, falling and blown
    const arr = this.rain.geometry.attributes.position.array;
    this.rainDrops.forEach((d, i) => {
      d.y -= dt * 4;
      d.x += dt * 0.6;
      if (d.y < (this.level ?? 0)) {
        d.y = 3;
        d.x = s.camera.position.x + (Math.random() - 0.5) * 7;
        d.z = (Math.random() - 0.5) * 6;
      }
      arr.set([d.x, d.y, d.z, d.x - 0.03, d.y + 0.14, d.z], i * 6);
    });
    this.rain.geometry.attributes.position.needsUpdate = true;
    this.rain.material.opacity = 0.55 * (1 - smooth(Math.max(0, (t - cfg.floodRiseSec - cfg.floodFlailSec - 4) / 4)));
    if (Math.random() < dt * 0.3) {
      sfx.quake?.(0.4);
      s.flash = 1;
    }
    // the waters: up over everything, rolling, then down
    const rise = smooth(Math.min(1, t / cfg.floodRiseSec));
    const fallT = t - cfg.floodRiseSec - cfg.floodFlailSec - 2;
    const fall = fallT > 0 ? smooth(Math.min(1, fallT / cfg.floodFallSec)) : 0;
    this.level = -0.05 + cfg.floodHeight * rise * (1 - fall) - 0.1 * fall;
    this.water.position.y = this.level;
    const wp = this.water.geometry.attributes.position.array;
    for (let i = 0; i < wp.length; i += 3) {
      const x = this.waterBase[i];
      const z = this.waterBase[i + 2];
      wp[i + 1] = 0.025 * Math.sin(x * 3 + t * 2.1) + 0.018 * Math.sin(z * 4 - t * 1.7) * rise;
    }
    this.water.geometry.attributes.position.needsUpdate = true;
    this.water.geometry.computeVertexNormals();
    if (Math.random() < dt * 2) sfx.trickle?.();
    // the world drowned under it
    if (rise >= 0.97) this.erase();
    // the ark: floats up on it, rocking, then founders
    const ark = s.endgame?.build?.mesh;
    const sinkAt = cfg.floodRiseSec * 0.8;
    if (ark && ark.visible !== false) {
      if (t < sinkAt) {
        ark.position.y = Math.max(0, this.level - 0.12);
        ark.rotation.z = 0.06 * Math.sin(t * 1.3);
        ark.rotation.x = 0.04 * Math.sin(t * 0.9);
      } else {
        const k = Math.min(1, (t - sinkAt) / 4);
        ark.position.y = this.level - 0.12 - k * 0.8;
        ark.rotation.z = 0.06 * Math.sin(t * 1.3) + k * 0.9;
        if (k > 0.1 && !this.foundered) {
          this.foundered = true;
          sfx.creak(1);
          s.afterDelay(0.6, () => sfx.crack(1));
          s.afterDelay(1.2, () => sfx.glug?.());
        }
        if (k >= 1) ark.visible = false;
      }
    }
    // the beest: up out of the wreck, flailing on the waves, then still; carried, as they go
    // down, to lie in the mud where the box was
    if (b && t >= sinkAt + 2) {
      const ft = t - sinkAt - 2;
      if (!this.swim) {
        this.swim = { from: (ark ? ark.position.clone() : b.pos.clone()).setY(0) };
        b.mesh.visible = true;
        b.state = 'scripted';
        sfx.squawk(1.2);
      }
      const limp = ft > cfg.floodFlailSec;
      const drift = fall;
      const at = this.swim.from.clone().lerp(new THREE.Vector3(0, 0, 0), smooth(Math.min(1, ft / (cfg.floodFlailSec + cfg.floodFallSec + 2))));
      if (!this.done) {
        b.pos.copy(at);
        b.pos.y = Math.max(0.02, this.level - 0.02 + 0.02 * Math.sin(t * 3));
        b.mesh.position.copy(b.pos);
        if (!limp) {
          // flailing: rolling, beating its wings, beak up
          b.mesh.rotation.set(0.4 * Math.sin(t * 9), b.heading, 0.5 * Math.sin(t * 7));
          b.flap = 1;
          if (Math.random() < dt * 3) sfx.squawk(0.6 + Math.random() * 0.4);
          if (Math.random() < dt * 10) s.smoke.spawn({ pos: b.pos.clone().add(new THREE.Vector3(0, 0.03, 0)), vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.5, (Math.random() - 0.5) * 0.5), life: 0.5, size: 0.01, grow: 0.5, colors: [new THREE.Color(0xd0e0e8), new THREE.Color(0x6a8090)], opacity: 0.8, gravity: 2 });
        } else {
          // limp, floating on its side
          b.mesh.rotation.set(0, b.heading, Math.PI / 2 * Math.min(1, (ft - cfg.floodFlailSec) / 1.5));
          if (!this.limp) {
            this.limp = true;
            sfx.peep(0.2);
          }
        }
        if (fall > 0.3) this.coverGround(0x3a2e22);
        if (fall >= 1) {
          this.water.visible = false;
          this.rain.visible = false;
          this.kill('drowned in the flood', new THREE.Vector3(at.x, 0.03, at.z));
        }
      }
      void drift;
    }
  }

  // ---------------------------------------------------------------- the earthquake

  quake(dt) {
    const s = this.s;
    const cfg = tuning.doom;
    const t = this.t;
    const b = s.beest;
    const k = Math.min(1, t / cfg.quakeSec);
    s.shake = this.done ? Math.max(0, (s.shake ?? 0) - dt * 0.05) : 0.006 + 0.05 * smooth(Math.min(1, k * 1.6));
    this.rumbleIn = (this.rumbleIn ?? 0) - dt;
    if (this.rumbleIn <= 0 && !this.done) {
      this.rumbleIn = 1.2 + Math.random() * 1.5;
      sfx.quake?.(0.5 + k);
    }
    // the world jolting: everything standing shivers
    if (!this.erased) {
      for (const o of s.scene.children) {
        if (o === s.camera || o.isLight || o === s.groundMesh || o === b?.mesh) continue;
        o.userData.quakeHome ??= o.position.clone();
        if (o.userData.quakeHome.distanceToSquared(o.position) < 0.01) o.position.copy(o.userData.quakeHome).add(new THREE.Vector3((Math.random() - 0.5) * 0.012 * k, 0, (Math.random() - 0.5) * 0.012 * k));
      }
    }
    // the tower: down tier by tier from the top, each a tumbling ruin
    const tower = s.endgame?.build?.mesh;
    if (tower && !this.towerDown) {
      const stages = tower.userData.stages;
      const want = Math.floor(smooth(Math.min(1, (t - 2) / (cfg.quakeSec * 0.6))) * stages.length);
      this.tiersDown ??= 0;
      while (this.tiersDown < want) {
        const st = stages[stages.length - 1 - this.tiersDown++];
        const world = st.getWorldPosition(new THREE.Vector3());
        s.scene.attach(st);
        st.userData.keepAtEnd = true;
        const out = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
        this.falling.push({ mesh: st, vel: out.multiplyScalar(0.3 + Math.random() * 0.4).setY(0.2), spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2), t: 0 });
        sfx.crack(1);
        s.afterDelay(0.4, () => sfx.thud(1));
        void world;
        // the beest falls with the top
        if (this.tiersDown === 1 && b) {
          this.fall = { from: b.pos.clone(), t: 0 };
          b.state = 'scripted';
          sfx.squawk(1.3);
        }
      }
      if (this.tiersDown >= stages.length) this.towerDown = true;
    }
    for (const f of [...this.falling]) {
      f.t += dt;
      f.vel.y -= 2.4 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      if (f.mesh.position.y < -0.05) {
        // crashed: a heap of rubble where it struck
        this.heap(f.mesh.getWorldPosition(new THREE.Vector3()).setY(0), 6);
        f.mesh.visible = false;
        this.falling = this.falling.filter((x) => x !== f);
        s.dustPuff?.(f.mesh.position.clone().setY(0.05), true, 4);
      }
    }
    // the beest, falling from the top
    if (this.fall && !this.done && b) {
      const F = this.fall;
      F.t += dt;
      const land = new THREE.Vector3(0, 0.06, 0);
      const e = Math.min(1, F.t / 2.2);
      b.pos.lerpVectors(F.from, land, e);
      b.pos.y = F.from.y * (1 - e * e) + land.y * e * e + Math.sin(e * Math.PI) * 0.3;
      b.mesh.position.copy(b.pos);
      b.mesh.rotation.set(F.t * 5, b.heading, F.t * 3);
      if (e >= 1 && !F.landed) {
        F.landed = true;
        sfx.thud(1.2);
        sfx.crack(0.6);
        this.heap(new THREE.Vector3(0, 0, 0), 14, 0.35);
      }
    }
    // then the world crumbles to rubble
    if (k > 0.75 && !this.erased) {
      s.dustPuff?.(new THREE.Vector3(0, 0.1, 0), true, 10);
      this.coverGround(0x4a4038);
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * (s.lightRadius + 0.5);
        this.heap(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8), 2 + Math.floor(Math.random() * 3), 0.12);
      }
      this.erase();
      sfx.quake?.(1.4);
    }
    if (k >= 1 && this.fall?.landed && !this.done) this.kill('broken in the earthquake', new THREE.Vector3(0, 0.09, 0), 1.9);
  }

  /** A heap of broken stone, `n` blocks, round `at`. */
  heap(at, n, spread = 0.15) {
    const s = this.s;
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a7a64 });
    const dark = new THREE.MeshLambertMaterial({ color: 0x5a5044 });
    for (let i = 0; i < n; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.025 + Math.random() * 0.04, 0), Math.random() < 0.5 ? mat : dark);
      rock.position.set(at.x + (Math.random() - 0.5) * spread * 2, 0.015 + Math.random() * 0.03, at.z + (Math.random() - 0.5) * spread * 2);
      rock.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      rock.scale.y = 0.6 + Math.random() * 0.5;
      rock.userData.keepAtEnd = true;
      s.scene.add(rock);
      this.rubble.push(rock);
    }
  }

  // ---------------------------------------------------------------- the fire

  fire(dt) {
    const s = this.s;
    const cfg = tuning.doom;
    const b = s.beest;
    const t = this.t;
    const R0 = s.lightRadius + 0.8;
    const target = b ? Math.hypot(b.pos.x, b.pos.z) : 0;
    this.front = Math.max(target - 0.02, R0 * (1 - smooth(Math.min(1, t / cfg.fireSec))));
    const front = this.front;
    // the ring of fire, roaring in
    const n = Math.floor(dt * 260);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = front + (Math.random() - 0.2) * 0.2;
      s.flames.spawn({ pos: new THREE.Vector3(Math.cos(a) * r, 0.02, Math.sin(a) * r), vel: new THREE.Vector3(0, 0.4 + Math.random() * 0.5, 0), life: 0.6 + Math.random() * 0.4, size: 0.06 + Math.random() * 0.05, grow: -0.5, colors: [new THREE.Color(0xffd060), new THREE.Color(0xff3010)] });
    }
    this.roarIn = (this.roarIn ?? 0) - dt;
    if (this.roarIn <= 0 && !this.done) {
      this.roarIn = 0.8 + Math.random();
      sfx.crackle?.(1);
      sfx.fireStart(0.6);
    }
    // ash behind it: a ring of grey ground closing in
    if (!this.ash) {
      this.ash = new THREE.Mesh(new THREE.RingGeometry(0.01, 30, 48, 1), new THREE.MeshLambertMaterial({ color: 0x3a3634, emissive: new THREE.Color(0x120604) }));
      this.ash.rotation.x = -Math.PI / 2;
      this.ash.position.y = 0.007;
      this.ash.userData.keepAtEnd = true;
      s.scene.add(this.ash);
      this.ashR = R0;
    }
    if (front < this.ashR - 0.05) {
      this.ashR = front;
      this.ash.geometry.dispose();
      this.ash.geometry = new THREE.RingGeometry(Math.max(0.01, front), 30, 48, 1);
    }
    // the wall of fire itself: a glowing band where it burns, flickering
    if (!this.band) {
      this.band = new THREE.Mesh(new THREE.RingGeometry(1, 1.06, 64, 1), new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.band.rotation.x = -Math.PI / 2;
      this.band.position.y = 0.03;
      this.band.userData.keepAtEnd = true;
      s.scene.add(this.band);
      this.glow = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.22, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0xff5010, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.glow.position.y = 0.11;
      this.glow.userData.keepAtEnd = true;
      s.scene.add(this.glow);
    }
    this.band.scale.setScalar(Math.max(0.05, front));
    this.glow.scale.set(Math.max(0.05, front), 1 + 0.25 * Math.sin(t * 13), Math.max(0.05, front));
    this.band.material.opacity = this.done ? Math.max(0, this.band.material.opacity - dt * 0.5) : 0.7 + 0.25 * Math.sin(t * 17);
    this.glow.material.opacity = this.done ? Math.max(0, this.glow.material.opacity - dt * 0.4) : 0.35 + 0.1 * Math.sin(t * 9);
    if (this.done) return this.embers(dt);
    // all it passes burns: the dead burnt to bones, the rest blackened and gone
    for (const k of [...(s.horde?.list ?? [])]) {
      if (Math.hypot(k.pos.x, k.pos.z) > front && k.state !== 'dying') s.horde.breakApart(k, true);
    }
    for (const o of s.scene.children) {
      if (o === s.camera || o.isLight || o === s.groundMesh || o === b?.mesh || o.userData.keepAtEnd || o.userData.burnt || !o.visible) continue;
      const p = o.position;
      // (great things, the box, burn when it reaches their edge, near enough)
      o.userData.burnR ??= Math.min(0.8, new THREE.Box3().setFromObject(o).getBoundingSphere(new THREE.Sphere()).radius || 0);
      if (Math.hypot(p.x, p.z) + o.userData.burnR < front - 0.05) continue;
      o.userData.burnt = true;
      this.char(o);
      s.afterDelay(1.2, () => (o.visible = false));
    }
    // the holy light goes out
    const shaft = s.endgame?.shaft;
    if (shaft) {
      shaft.k = 0; // (no longer kept up)
      for (const m of shaft.mesh.userData.mats) m.opacity *= 1 - Math.min(1, dt * 1.5);
    }
    // and it reaches the beest
    if (b && front <= target + 0.05 && !this.done) {
      this.char(b.mesh);
      sfx.squawk(1.4);
      s.afterDelay(0.3, () => sfx.deathCry());
      this.erase([this.ash]);
      this.kill('burned in the fire', new THREE.Vector3(b.pos.x, 0.03, b.pos.z));
    }
  }

  /** Embers, after the fire. */
  embers(dt) {
    const s = this.s;
    if (Math.random() < dt * 20) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * (s.lightRadius + 0.5);
      s.flames.spawn({ pos: new THREE.Vector3(Math.cos(a) * r, 0.02, Math.sin(a) * r), vel: new THREE.Vector3(0, 0.15, 0), life: 1.2, size: 0.012, grow: -0.5, colors: [new THREE.Color(0xff8030), new THREE.Color(0x401008)] });
    }
  }

  /** Blackened: its own copies of its materials, darkened to char. */
  char(obj) {
    obj.traverse((o) => {
      if (!o.material || Array.isArray(o.material) || !o.material.color || o.material.userData.charred) return;
      const m = o.material.clone();
      m.userData = { ...m.userData, charred: true };
      o.userData.preChar ??= o.material;
      m.onBeforeCompile = o.material.onBeforeCompile;
      if (o.material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) m.customProgramCacheKey = o.material.customProgramCacheKey;
      m.color.multiplyScalar(0.12);
      if (m.emissive) m.emissive.setRGB(0.05, 0.01, 0);
      o.material = m;
    });
  }

  meters() {
    if (!this.kind) {
      const E = this.s.endgame;
      return E?.way ? { doom: `${{ ark: 'the flood', babel: 'the earthquake', procession: 'the fire' }[E.way]} to come` } : {};
    }
    return { doom: `${this.kind}: ${this.t.toFixed(0)}s${this.done ? ', the beest dead' : ''}` };
  }
}
