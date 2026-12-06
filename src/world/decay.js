// The box decays: after the beest's second evolution, whatever of the box the player hasn't
// smashed goes slowly to rot. Moss creeps over the boards and they darken, the bedding greens
// over, the walls still standing sag and fall, and at last the boards rot away into low mounds
// under moss and grass. See 5.5 (the box decays) in docs/design.md.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeMoss, makeMossMound, rotWood, greenStraw } from './models.js';

export class BoxDecay {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.t = null; // game time since it began (negative while it's still waiting)
    this.mosses = []; // { mesh, at } moss patches, each growing in at its own point in the decay
    this.mounds = []; // { pos, mesh } what rotted boards leave: green space
    this.seeded = new Set();
  }

  get progress() {
    return this.t === null ? 0 : Math.max(0, Math.min(1, this.t / tuning.decay.sec));
  }

  /** The boards still there: walls (standing or fallen) and the lid. */
  boards() {
    const s = this.s;
    const out = Object.values(s.walls).filter((w) => !w.broken);
    if (s.lid && !s.lid.broken) out.push(s.lid);
    return out;
  }

  /** Moss patches over a board's faces, each to appear at its own point in the decay. */
  seedMoss(board) {
    if (this.seeded.has(board)) return;
    this.seeded.add(board);
    const size = board.mesh.userData.size ?? [1.2, 0.02, 0.8];
    const [sx, sy, sz] = size;
    // the thinnest axis is the face's normal
    const thin = sx <= sy && sx <= sz ? 0 : sy <= sz ? 1 : 2;
    for (let i = 0; i < 7; i++) {
      const moss = makeMoss(Math.floor(Math.random() * 1e6), 0.05 + Math.random() * 0.05);
      const side = Math.random() < 0.5 ? -1 : 1;
      const p = [(Math.random() - 0.5) * sx * 0.85, (Math.random() - 0.5) * sy * 0.85, (Math.random() - 0.5) * sz * 0.85];
      p[thin] = side * (size[thin] / 2 + 0.003);
      moss.position.set(...p);
      if (thin === 0) moss.rotation.y = Math.PI / 2;
      if (thin === 1) moss.rotation.x = -Math.PI / 2 * side;
      moss.scale.setScalar(0.001);
      board.mesh.add(moss);
      this.mosses.push({ mesh: moss, at: 0.1 + Math.random() * 0.55 });
    }
  }

  /** gameDt */
  update(dt) {
    const s = this.s;
    const cfg = tuning.decay;
    if (this.t === null) {
      if (!s.beest?.evolved2) return;
      this.t = -cfg.startAfterSec;
    }
    this.t += dt;
    const k = this.progress;
    if (k <= 0) return;
    rotWood(k);
    if ((s.fire?.charred ?? 0) < 0.2) greenStraw(Math.min(1, k * 1.3));
    for (const b of this.boards()) this.seedMoss(b);
    for (const m of this.mosses) m.mesh.scale.setScalar(Math.max(0.001, Math.min(1, (k - m.at) / 0.25)));
    // the walls still standing sag and fall, one after another
    const standing = Object.values(s.walls).filter((w) => !w.broken && !w.fallen && !w.fall);
    if (standing.length && k >= cfg.fallAt + 0.06 * (4 - standing.length)) {
      const wall = standing[Math.floor(Math.random() * standing.length)];
      sfx.creak(1);
      s.dropWall(wall);
    }
    // and at last the boards rot away into mounds of moss and grass
    for (const [i, b] of this.boards().entries()) {
      if (k < cfg.rotAt + 0.03 * i || b.fall || (b !== s.lid && !b.fallen)) continue;
      this.rotAway(b);
    }
  }

  rotAway(board) {
    const s = this.s;
    board.broken = true;
    const box = new THREE.Box3().setFromObject(board.mesh);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const lid = s.lid;
    if (board === lid) {
      if (!lid.loose) s.world.removeImpulseJoint(lid.joint, true);
      lid.loose = true;
    } else {
      if (board.side === 'back' && !lid.loose) {
        s.world.removeImpulseJoint(lid.joint, true);
        lid.loose = true;
        lid.body.wakeUp();
      }
      board.fallen = true;
    }
    s.world.removeRigidBody(board.body);
    s.synced = s.synced.filter((x) => x.body !== board.body);
    board.mesh.removeFromParent();
    s.pickables = s.pickables.filter((x) => x !== board.mesh);
    const long = Math.max(size.x, size.z);
    const mound = makeMossMound(Math.floor(Math.random() * 1e6), long, Math.min(size.x, size.z) + 0.05);
    mound.position.set(centre.x, 0, centre.z);
    if (size.z > size.x) mound.rotation.y = Math.PI / 2;
    s.scene.add(mound);
    this.mounds.push({ pos: new THREE.Vector3(centre.x, 0, centre.z), mesh: mound, r: long / 2 });
    sfx.rustle(1);
    sfx.crack(0.4);
    s.dustPuff(centre, false, 8);
  }

  meters() {
    if (this.t === null) return {};
    return { decay: this.t < 0 ? `in ${(-this.t).toFixed(0)}s` : `${Math.round(this.progress * 100)}%` };
  }
}
