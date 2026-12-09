// Torches. See 5.6 (torchbearers) in docs/design.md.
//
// One in three skeletons walking in out of the dark carries a burning torch (never one that
// claws up out of the ground). Smashed, it drops it: a loose, burning torch that, lying by
// straw, sets it smouldering as a candle can, lights a circle round it like a candle, and in
// time gutters out to a charred stick.
//
// Real lights are costly to add and take away (every material is rebuilt for a new count of
// lights), so a small fixed set is made once, up front, and lent to the torches nearest the beest.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeTorch } from './models.js';
import { G_WORLD, G_LOOSE, G_GROUND, groups } from './groups.js';

/** Make a flame dance (gutter 0 … 1 when knocked). */
export function flickerFlame(flame, t, gutter = 0, seed = 0) {
  const { outer, inner, halo } = flame.userData;
  const flick = 0.85 + 0.15 * Math.sin(t * 13 + seed) * Math.sin(t * 7.3 + seed) - 0.4 * gutter * Math.abs(Math.sin(t * 30));
  const lick = Math.sin(t * 17 + seed) * Math.sin(t * 5.3);
  const k = flame.userData.base ?? (flame.userData.base = flame.scale.x);
  flame.scale.set(k * (1 + 0.3 * gutter), k * flick * (1 + 0.15 * lick), k);
  outer.position.x = Math.sin(t * 9 + seed) * 0.003 + gutter * Math.sin(t * 25) * 0.006;
  inner.position.x = outer.position.x * 0.5;
  outer.material.opacity = 0.85 + 0.15 * lick;
  halo.material.opacity = 0.3 + 0.15 * flick;
  return flick;
}

export class Torches {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.loose = []; // dropped torches
    this.lamps = [];
    for (let i = 0; i < tuning.torch.lights; i++) {
      const l = new THREE.PointLight(0xff9a40, 0, tuning.torch.radius * 3, 1.5);
      session.scene.add(l);
      this.lamps.push(l);
    }
  }

  /** A walking-in skeleton may carry one, held up in its left hand (kept upright as it moves). */
  arm(sk) {
    const torch = makeTorch();
    torch.position.set(0, -0.09, 0);
    sk.parts.elbows[0].add(torch);
    sk.torch = torch;
    sk.name = 'torchbearer';
  }

  /** Each frame, on a torchbearer: hold it upright, and let it flicker and spit sparks. */
  carry(sk, dt) {
    const p = sk.parts;
    const t = sk.torch;
    t.rotation.z = -(p.shoulders[0].rotation.z + p.elbows[0].rotation.z + p.body.rotation.z);
    flickerFlame(t.userData.flame, this.s.time, sk.jolt ?? 0, sk.id);
    if (Math.random() < dt * 2) this.spark(t.userData.flame.getWorldPosition(new THREE.Vector3()));
  }

  spark(at) {
    this.s.flames.spawn({
      pos: at.add(new THREE.Vector3(0, 0.04, 0)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.3 + Math.random() * 0.2, (Math.random() - 0.5) * 0.1),
      life: 0.5 + Math.random() * 0.4,
      size: 0.01,
      grow: -0.8,
      colors: [new THREE.Color(0xffe0a0), new THREE.Color(0xff5010)],
    });
  }

  /** The torchbearer smashed: its torch falls where it stood, still burning. */
  drop(sk) {
    if (!sk.torch) return;
    const s = this.s;
    // where its head is held, moved on to where the skeleton is now (it may have been flung since the last frame)
    const at = sk.torch.userData.head.getWorldPosition(new THREE.Vector3());
    at.x += sk.pos.x - sk.mesh.position.x;
    at.z += sk.pos.z - sk.mesh.position.z;
    sk.torch.removeFromParent();
    sk.torch = null;
    return this.spawnLoose(at);
  }

  /** A burning torch, loose, its head at `at`. Returns it. */
  spawnLoose(at) {
    const s = this.s;
    const mesh = makeTorch();
    s.scene.add(mesh);
    const body = s.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(at.x, Math.max(at.y, 0.12), at.z)
        .setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, Math.random() * 6, Math.PI / 2 - 0.25)))
        .setLinearDamping(1)
        .setAngularDamping(2),
    );
    // the collider sits along the stick, from below the grip up to the head
    s.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.07, 0.012).setTranslation(0, 0.04, 0).setDensity(250).setFriction(1).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.y = 0.06;
    mesh.add(target);
    const torch = {
      name: 'torch',
      kind: 'torch',
      body,
      mesh,
      prevVel: new THREE.Vector3(),
      burning: true,
      left: tuning.torch.burnSec, // game time
      gutter: 1,
      landed: false,
      onTap: () => {
        torch.gutter = 1;
        sfx.knock(0.3);
        if (torch.burning) for (let i = 0; i < 4; i++) this.spark(this.headAt(torch));
      },
      onRollMove: (e) => s.nudge(torch, e, 0.9, 1.2),
      onPick: () => (torch.gutter = 0.6),
      onCarry: () => (torch.gutter = Math.max(torch.gutter, 0.3)),
    };
    s.holdable(torch, 0.15);
    mesh.traverse((o) => (o.userData.entity = torch));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    s.nudgeables.add(torch);
    this.loose.push(torch);
    sfx.knock(0.4);
    return torch;
  }

  /** Where its burning head is, in the world. */
  headAt(torch) {
    return torch.mesh.userData.head.getWorldPosition(new THREE.Vector3());
  }

  /** Burning torches lying (or carried) about: lights, like candles'. */
  burning() {
    return this.loose.filter((t) => !t.gone && t.burning);
  }

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.torch;
    this.loose = this.loose.filter((t) => !t.gone);
    for (const torch of this.loose) {
      s.impactSound(torch, (v) => {
        sfx.knock(0.3 * v);
        torch.gutter = 1;
      });
      torch.gutter = Math.max(0, torch.gutter - dt * 1.5);
      const { flame, embers } = torch.mesh.userData;
      if (!torch.burning) {
        // a charred stick, crumbling away in time
        torch.left -= gameDt;
        if (torch.left <= 0) {
          s.dustPuff(torch.body.translation(), true, 5);
          s.removeLoose(torch);
        }
        continue;
      }
      flickerFlame(flame, s.time, torch.gutter, torch.body.handle);
      if (Math.random() < dt * (1 + 4 * torch.gutter)) this.spark(this.headAt(torch));
      torch.left -= gameDt;
      // it dies down toward the end, then goes out
      const life = Math.min(1, torch.left / 5);
      flame.visible = torch.left > 0;
      flame.scale.multiplyScalar(0.4 + 0.6 * Math.max(0, life));
      if (torch.left <= 0) {
        torch.burning = false;
        torch.left = cfg.charredSec;
        embers.material = embers.material.clone();
        embers.material.color.set(0x2a1a10);
        s.smoke.spawn({ pos: this.headAt(torch), vel: new THREE.Vector3(0, 0.12, 0), life: 1.6, size: 0.03, grow: 1.5, colors: [new THREE.Color(0x6a645c), new THREE.Color(0x2a2622)], opacity: 0.5 });
        sfx.fizzle(0.5);
        continue;
      }
      // lying by straw, its head sets it smouldering: on the moment it lands, and now and then after
      if (torch.held || !s.fire) continue;
      const head = this.headAt(torch);
      const near = s.fire.nearStraw(head, cfg.strawReach);
      const settled = torch.body.linvel().y > -0.05 && head.y < s.groundHeight(head.x, head.z) + 0.08;
      if (near && settled && (!torch.landed || Math.random() < gameDt * cfg.sparkChancePerSec)) s.fire.spark(head);
      if (settled) torch.landed = true;
    }
    this.updateLamps();
  }

  /** Lend the real lights to the torches nearest the beest (dropped ones, and those carried in). */
  updateLamps() {
    const s = this.s;
    const centre = s.beest?.pos ?? new THREE.Vector3();
    const sources = [];
    for (const t of this.burning()) sources.push({ at: this.headAt(t), gutter: t.gutter, fade: Math.min(1, t.left / 5) });
    for (const sk of s.horde?.list ?? []) {
      if (sk.torch) sources.push({ at: sk.torch.userData.flame.getWorldPosition(new THREE.Vector3()), gutter: sk.jolt ?? 0, fade: 1 });
    }
    sources.sort((a, b) => a.at.distanceToSquared(centre) - b.at.distanceToSquared(centre));
    for (const [i, lamp] of this.lamps.entries()) {
      const src = sources[i];
      if (!src) {
        lamp.intensity = 0;
        continue;
      }
      lamp.position.copy(src.at).add(new THREE.Vector3(0, 0.03, 0));
      const flick = 0.85 + 0.15 * Math.sin(s.time * 13 + i) * Math.sin(s.time * 7.3) - 0.3 * src.gutter * Math.abs(Math.sin(s.time * 30));
      lamp.intensity = tuning.torch.lightIntensity * flick * src.fade;
    }
  }

  meters() {
    const carried = (this.s.horde?.list ?? []).filter((sk) => sk.torch).length;
    const lying = this.burning().length;
    if (!carried && !lying) return {};
    return { torches: `${carried} carried, ${lying} burning on the ground` };
  }
}
