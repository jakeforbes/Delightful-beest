// The great cats: the orchard's guardians. See 5.6 (the skin: the garden age) in docs/design.md.
//
// When the naked folk's orchard bears, a great spotted cat comes slinking in out of the dark, after
// the cat in the Paradise panel of Bosch's Garden that slinks off with a rat in its jaws, and
// another when it's grown bigger. They pad round the orchard and lie in the shade of its trees;
// any skeleton of bone that comes near the orchard or the beest, they stalk, and pounce on, and
// it comes apart under them. A hound of Hell they fly at, hissing and clawing. The naked folk,
// cherubs and the beest they leave be. Stroked, one purrs; poked, it flattens its ears.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeGiantCat } from './models.js';

export class Cats {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = [];
    this.kills = 0;
  }

  /** How many there should be, for the orchard as it is. */
  wanted() {
    const g = this.s.gardenAge;
    if (!g?.active || !g.spots) return 0;
    const bearing = g.grown().length;
    return tuning.cats.atTrees.filter((n) => bearing >= n).length;
  }

  arrive() {
    const s = this.s;
    const cfg = tuning.cats;
    const mesh = makeGiantCat(Math.floor(Math.random() * 1000));
    mesh.scale.setScalar(cfg.size);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.1), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 0.1, 0);
    mesh.add(target);
    mesh.userData.rat.visible = Math.random() < 0.5;
    const a = Math.random() * Math.PI * 2;
    const R = s.lightRadius + 0.5;
    const pos = new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R * 0.85);
    const cat = {
      name: 'great cat',
      mesh,
      parts: { ...mesh.userData },
      pos,
      heading: Math.atan2(pos.z, -pos.x),
      state: 'prowl', // prowl | rest | stalk | pounce | fight
      goal: null,
      for: 0,
      prey: null,
      t: Math.random() * 10,
      step: 0,
      ears: 0,
      purr: 0,
      pickPriority: true,
      onTap: () => {
        cat.ears = 1;
        sfx.hiss(0.4);
      },
      onRollMove: () => {
        if (cat.purr <= 0) sfx.contentPurr(0.6);
        cat.purr = 1.5;
      },
    };
    mesh.traverse((o) => (o.userData.entity = cat));
    cat.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.list.push(cat);
    sfx.contentPurr(0.4);
  }

  /** A skeleton of bone (not one of the naked folk) near the orchard or the beest. */
  findFoe(cat) {
    const s = this.s;
    if (s.peace > 0) return null; // (the church bell's peace)
    const cfg = tuning.cats;
    const g = s.gardenAge;
    const guard = [g?.centre, s.beest?.pos].filter(Boolean);
    let best = null;
    let bestD = Infinity;
    for (const sk of s.horde?.list ?? []) {
      if (sk.skinned || ['held', 'thrown', 'dying', 'rising'].includes(sk.state)) continue;
      if (this.list.some((c) => c !== cat && c.prey?.it === sk)) continue;
      if (!guard.some((p) => Math.hypot(sk.pos.x - p.x, sk.pos.z - p.z) < cfg.guardRange)) continue;
      const d = sk.pos.distanceTo(cat.pos);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'skeleton', it: sk };
      }
    }
    for (const h of s.hounds?.list ?? []) {
      if (h.state === 'dying') continue;
      if (this.list.some((c) => c !== cat && c.prey?.it === h && this.list.filter((o) => o.prey?.it === h).length >= 2)) continue; // (two cats at most on a hound)
      if (!guard.some((p) => Math.hypot(h.pos.x - p.x, h.pos.z - p.z) < cfg.guardRange)) continue;
      const d = h.pos.distanceTo(cat.pos);
      if (d < bestD) {
        bestD = d;
        best = { kind: 'hound', it: h };
      }
    }
    return best;
  }

  stillThere(prey) {
    if (!prey) return false;
    if (prey.kind === 'skeleton') return (this.s.horde?.list ?? []).includes(prey.it) && !['held', 'thrown'].includes(prey.it.state);
    return (this.s.hounds?.list ?? []).includes(prey.it) && prey.it.state !== 'dying';
  }

  move(cat, goal, speed, dt, stop = 0) {
    const to = goal.clone().sub(cat.pos).setY(0);
    const d = to.length();
    if (d > stop && d > 1e-4) {
      cat.heading = Math.atan2(-to.z, to.x);
      cat.pos.addScaledVector(to.normalize(), Math.min(d - stop, speed * dt));
    }
    return d;
  }

  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.cats;
    if (this.list.length < this.wanted()) {
      this.arriveIn = (this.arriveIn ?? cfg.arriveDelaySec) - gameDt;
      if (this.arriveIn <= 0) {
        this.arriveIn = null;
        this.arrive();
      }
    }
    for (const cat of this.list) this.updateOne(cat, dt, gameDt);
  }

  updateOne(cat, dt, gameDt) {
    const s = this.s;
    const cfg = tuning.cats;
    const g = s.gardenAge;
    cat.t += dt;
    cat.ears = Math.max(0, cat.ears - dt);
    cat.purr = Math.max(0, cat.purr - dt);
    let speed = 0;
    let crouch = 0;
    // something to go for?
    if (!['stalk', 'pounce', 'fight'].includes(cat.state)) {
      cat.lookIn = (cat.lookIn ?? 0) - gameDt;
      if (cat.lookIn <= 0) {
        cat.lookIn = 0.5;
        const foe = this.findFoe(cat);
        if (foe) {
          cat.prey = foe;
          cat.state = 'stalk';
          cat.parts.rat.visible = false; // (it drops the rat)
        }
      }
    }
    if (cat.state === 'prowl') {
      if (!cat.goal) {
        const c = g?.centre ?? new THREE.Vector3(0, 0, 0.7);
        const a = Math.random() * Math.PI * 2;
        cat.goal = c.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(cfg.prowlRadius * (0.4 + Math.random() * 0.6)));
      }
      speed = cfg.walkSpeed;
      if (this.move(cat, cat.goal, speed, dt, 0.02) < 0.04) {
        cat.goal = null;
        if (Math.random() < 0.5) {
          cat.state = 'rest';
          cat.for = cfg.restSec * (0.6 + Math.random() * 0.8);
        }
      }
    } else if (cat.state === 'rest') {
      cat.for -= gameDt;
      crouch = 1;
      if (cat.for <= 0) cat.state = 'prowl';
    } else if (cat.state === 'stalk') {
      if (!this.stillThere(cat.prey)) {
        cat.prey = null;
        cat.state = 'prowl';
      } else {
        const p = cat.prey.it.pos;
        const d = cat.pos.distanceTo(new THREE.Vector3(p.x, cat.pos.y, p.z));
        // low and slow, then a rush
        speed = d > cfg.pounceFrom * 2 ? cfg.runSpeed : cfg.walkSpeed * 1.6;
        crouch = d > cfg.pounceFrom * 2 ? 0.3 : 0.8;
        this.move(cat, p.clone().setY(0), speed, dt, cfg.pounceFrom * 0.8);
        if (d <= cfg.pounceFrom) {
          cat.state = 'pounce';
          cat.for = 0;
          cat.from = cat.pos.clone();
          cat.to = p.clone().setY(0);
          sfx.huff();
        }
      }
    } else if (cat.state === 'pounce') {
      cat.for += dt / cfg.pounceSec;
      const k = Math.min(1, cat.for);
      cat.pos.lerpVectors(cat.from, cat.to, k);
      cat.pos.y = Math.sin(Math.PI * k) * 0.08;
      if (k >= 1) {
        cat.pos.y = 0;
        if (this.stillThere(cat.prey) && Math.hypot(cat.prey.it.pos.x - cat.to.x, cat.prey.it.pos.z - cat.to.z) < 0.15) {
          if (cat.prey.kind === 'skeleton') {
            s.horde.breakApart(cat.prey.it);
            this.kills++;
            sfx.crunch(0.6);
            cat.state = 'rest';
            cat.for = cfg.restSec * 0.5;
            cat.prey = null;
          } else {
            cat.state = 'fight';
            cat.for = 0;
          }
        } else {
          cat.state = 'stalk'; // (it slipped away: after it)
        }
      }
    } else if (cat.state === 'fight') {
      // flying at a hound: clawing, hissing, every so often a blow lands
      if (!this.stillThere(cat.prey)) {
        cat.prey = null;
        cat.state = 'prowl';
      } else {
        const h = cat.prey.it;
        this.move(cat, h.pos.clone().setY(0), cfg.runSpeed, dt, 0.1);
        cat.for -= gameDt;
        cat.ears = 1;
        if (cat.for <= 0) {
          cat.for = cfg.clawEverySec;
          s.hounds.hurt(h, cfg.clawDamage);
          sfx.hiss(0.7);
        }
      }
    }
    cat.pos.y = cat.state === 'pounce' ? cat.pos.y : s.groundHeight(cat.pos.x, cat.pos.z);
    this.pose(cat, dt, speed, crouch);
  }

  pose(cat, dt, speed, crouch) {
    const p = cat.parts;
    const m = cat.mesh;
    m.position.copy(cat.pos);
    let turn = cat.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * 6);
    cat.step += dt * speed * 45;
    const moving = speed > 0.01;
    const pounce = cat.state === 'pounce' ? Math.sin(Math.PI * Math.min(1, cat.for)) : 0;
    for (const [i, leg] of p.legs.entries()) {
      const ph = cat.step + (i === 0 || i === 3 ? 0 : Math.PI);
      leg.hip.rotation.z = moving ? 0.4 * Math.sin(ph) : 0;
      leg.knee.rotation.z = (leg.front ? -1 : 1) * (moving ? 0.4 * Math.max(0, Math.cos(ph)) : 0.5 * crouch);
      if (pounce) leg.hip.rotation.z = leg.front ? 0.9 * pounce : -0.9 * pounce; // stretched out
    }
    p.body.position.y = 0.11 - 0.04 * crouch * (1 - pounce);
    p.head.rotation.z = (cat.state === 'rest' ? -0.2 : 0) + 0.15 * crouch;
    p.head.rotation.y = cat.state === 'rest' ? Math.sin(cat.t * 0.4) * 0.5 : 0;
    p.jaw.rotation.z = cat.state === 'fight' ? -0.4 : 0;
    for (const [i, seg] of p.tail.entries()) seg.rotation.y = Math.sin(cat.t * (cat.state === 'stalk' ? 6 : 1.5) - i * 0.5) * (cat.state === 'stalk' ? 0.35 : 0.2);
  }

  meters() {
    if (!this.list.length && !this.wanted()) return {};
    return { cats: `${this.list.map((c) => c.state).join(', ') || 'coming'}; ${this.kills} skeletons broken` };
  }
}
