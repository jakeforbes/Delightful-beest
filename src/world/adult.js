// The adult beest's ways, by its personality. See 5.7 (round three: the adult) in docs/design.md.
//
// royalty   Now and then it holds court: a fanfare, its head held high, and every skeleton (or
//           naked soul) not at work comes and kneels in a ring round it. Its subjects never lay
//           hands on it.
// nurturer  It tends the land: on the garden side, garden springs up where it walks; on the bone
//           side, it stands among the wheat and it grows the faster. And it blesses the folk,
//           skeletons or fleshies: it touches one with its beak, in a shimmer of gold, and from
//           then on that one never grabs at it.
// tyrant    It hunts and devours them: a skeleton (or a naked soul) is run down and eaten whole.
//           They're afraid of it, and scatter from it. And it sometimes squats and, instead of a
//           dropping, out comes a little naked soul, squealing, that runs off into the dark.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

export class Adult {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.courtIn = null;
    this.court = 0; // game time left of the court being held
    this.tendIn = null;
    this.tend = null; // { kind: 'bless' | 'land', sk?, to?, t }
    this.eatIn = null;
    this.prey = null;
    this.eaten = 0;
    this.blessed = 0;
    this.born = 0; // little naked souls it's pooped out
  }

  get beest() {
    return this.s.beest;
  }

  /** Its personality, once it's an adult, else null. */
  get way() {
    return this.beest?.evolved3?.personality ?? null;
  }

  /** Does this skeleton keep its hands off the beest? (its subjects; the blessed) */
  spares(sk) {
    const way = this.way;
    if (this.s.throne?.seated) return true; // (enthroned, none lays a hand on it)
    return way === 'royalty' || (way === 'nurturer' && sk.blessed);
  }

  /** The skeletons (and naked souls) about, that it might call, bless or eat. */
  folk() {
    return (this.s.horde?.list ?? []).filter((sk) => sk.state === 'walk' && sk.kind !== 'banner' && Math.hypot(sk.pos.x, sk.pos.z) < this.s.lightRadius);
  }

  /** A skeleton's part in it, from its walk (before its other duties), or null. */
  drive(sk, dt) {
    const b = this.beest;
    if (!b || !this.way || ['dead', 'taken'].includes(b.state)) return null;
    const cfg = tuning.adult;
    // on its throne: called up to it, or rocking it (throne.js)
    const throne = this.s.throne;
    const duty = throne?.drive(sk, dt);
    if (duty) return duty;
    if (throne?.busy) return null;
    if (this.way === 'royalty' && this.court > 0 && !sk.guard && !sk.carrying) {
      // to court: kneel in a ring round it
      const a = sk.id * 2.39996;
      const slot = new THREE.Vector3(b.pos.x + Math.cos(a) * cfg.courtRing, 0, b.pos.z + Math.sin(a) * cfg.courtRing * 0.85);
      const to = slot.sub(sk.pos).setY(0);
      const d = to.length();
      const walk = tuning.skeleton.walkSpeed * 1.5;
      if (d > 0.03) {
        sk.heading = Math.atan2(-to.z, to.x);
        sk.pos.addScaledVector(to.normalize(), Math.min(d, walk * dt));
        return { speed: walk, mood: 'creep' };
      }
      sk.heading = Math.atan2(-(b.pos.z - sk.pos.z), b.pos.x - sk.pos.x);
      return { speed: 0, mood: 'worship' };
    }
    if (this.way === 'tyrant' && !sk.guard) {
      const d = Math.hypot(b.pos.x - sk.pos.x, b.pos.z - sk.pos.z);
      // the one it's hunting cowers where it stands, shaking, when it comes near
      if (sk === this.prey && d < cfg.fearRange * 1.5) {
        sk.heading = Math.atan2(-(b.pos.z - sk.pos.z), b.pos.x - sk.pos.x);
        if (Math.random() < dt * 2) sfx.chatter();
        return { speed: 0, mood: 'stunned' };
      }
      // the rest are afraid of it: they keep their distance, and scatter if it comes near
      if (d < cfg.fearRange) {
        sk.state = 'flee';
        sk.flee = 1.5 + Math.random();
        if (Math.random() < 0.5) sfx.chatter();
        return { speed: 0, mood: 'flee' };
      }
    }
    return null;
  }

  /** Royalty: it holds court. */
  holdCourt() {
    const b = this.beest;
    const cfg = tuning.adult;
    this.court = cfg.courtSec;
    b.lookAt = 3;
    b.hopIn = Math.max(b.hopIn, cfg.courtSec);
    // a fanfare
    sfx.chime(0.8);
    this.s.afterDelay(0.25, () => sfx.chime(0.9));
    this.s.afterDelay(0.5, () => sfx.chime(1));
    this.s.afterDelay(0.8, () => sfx.bellow());
  }

  /** Nurturer: something to do: a soul to bless, or the land to tend. */
  pickTend() {
    const s = this.s;
    const b = this.beest;
    const unblessed = this.folk().filter((sk) => !sk.blessed);
    if (unblessed.length && Math.random() < 0.5) {
      let near = unblessed[0];
      for (const sk of unblessed) if (sk.pos.distanceTo(b.pos) < near.pos.distanceTo(b.pos)) near = sk;
      return { kind: 'bless', sk: near, t: 0 };
    }
    // the land: the wheat (on the bone side), or fresh ground for garden
    const plots = (s.boneAge?.plots ?? []).filter((p) => p.state === 'growing');
    if (b.evolved3.family === 'bone' && plots.length) return { kind: 'land', to: plots[Math.floor(Math.random() * plots.length)].pos.clone(), t: 0 };
    const a = Math.random() * Math.PI * 2;
    const r = 0.3 + Math.random() * (s.lightRadius - 0.45);
    return { kind: 'land', to: new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85), t: 0 };
  }

  /** It goes there (hop by hop, or walking), unless it's busy. Returns its distance. */
  goTo(to) {
    const b = this.beest;
    const d = Math.hypot(to.x - b.pos.x, to.z - b.pos.z);
    if (d > 0.1 && b.state === 'idle' && !b.hop && !b.eating && b.squat <= 0) {
      const dir = new THREE.Vector3(to.x - b.pos.x, 0, to.z - b.pos.z);
      b.startHop(b.pos.clone().add(dir.setLength(Math.min(d - 0.05, 0.2))));
    }
    b.hopIn = Math.max(b.hopIn, 0.6); // (its own wandering waits)
    return d;
  }

  /** A shimmer of gold. */
  shimmer(at, n = 12) {
    const s = this.s;
    for (let i = 0; i < n; i++) {
      s.flames.spawn({
        pos: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.08, Math.random() * 0.15, (Math.random() - 0.5) * 0.08)),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.05, 0.12 + Math.random() * 0.08, (Math.random() - 0.5) * 0.05),
        life: 1,
        size: 0.01,
        grow: -0.5,
        colors: [new THREE.Color(0xfff4b0), new THREE.Color(0xe8b040)],
      });
    }
  }

  bless(sk) {
    sk.blessed = true;
    sk.name = sk.skinned ? 'blessed soul' : 'blessed skeleton';
    sk.mesh.traverse((o) => o.material?.emissive?.setRGB?.(0.14, 0.11, 0.03));
    this.shimmer(sk.pos);
    sfx.shimmer?.(0.6);
    this.blessed++;
    const b = this.beest;
    b.peck = 1;
    b.temper = Math.max(-1, b.temper - 0.1);
  }

  /** Tyrant: it devours one, whole. */
  devour(sk) {
    const s = this.s;
    const b = this.beest;
    const at = sk.pos.clone().add(new THREE.Vector3(0, 0.1, 0));
    s.horde.remove(sk);
    s.quietFor = 0;
    b.peck = 1;
    b.snapJaw = 1;
    sfx.crunch(1);
    sfx.chew('bone');
    s.afterDelay(0.4, () => sfx.crunch(0.7));
    s.dustPuff(at, false, 6);
    if (sk.skinned) {
      for (let i = 0; i < 6; i++) {
        s.smoke.spawn({ pos: at.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.3, (Math.random() - 0.5) * 0.3), life: 0.8, size: 0.012, grow: 0, colors: [new THREE.Color(0xa01010), new THREE.Color(0x500808)], gravity: 1 });
      }
    }
    b.belly.eat(sk.skinned ? 'flesh' : 'bone', 1);
    b.eating = { t: 0, kind: sk.skinned ? 'flesh' : 'bone', chews: 0 };
    b.temper = Math.min(1, b.temper + 0.05);
    this.eaten++;
  }

  /**
   * Tyrant: squatting, sometimes it's not a dropping that comes out but a little naked soul,
   * which squeals and runs off into the dark. Returns true if so (no dropping).
   */
  birth(at) {
    if (this.way !== 'tyrant' || Math.random() >= tuning.adult.soulChance) return false;
    const s = this.s;
    const sk = s.horde?.spawn('walk', at.clone().setY(0), 'common', { skinned: true });
    if (!sk) return false;
    sk.mesh.scale.multiplyScalar(0.7);
    sk.state = 'flee';
    sk.flee = 999;
    sk.scared = true; // (it runs right off into the dark)
    sk.name = 'little naked soul';
    sfx.squeak();
    s.afterDelay(0.3, () => sfx.squeak());
    this.born++;
    return true;
  }

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const b = this.beest;
    const way = this.way;
    if (!way || !b || ['dead', 'taken', 'evolving'].includes(b.state)) return;
    if (this.s.throne?.busy) {
      // (on its throne, or on its way there: its own ways wait)
      this.court = 0;
      this.tend = null;
      this.prey = null;
      return;
    }
    const cfg = tuning.adult;
    if (way === 'royalty') {
      this.courtIn ??= cfg.courtEverySec * 0.3;
      if (this.court > 0) {
        this.court -= gameDt;
        b.lookAt = Math.max(b.lookAt, 0.5); // head high
        b.temper = Math.max(-1, b.temper - 0.01 * gameDt);
      } else {
        this.courtIn -= gameDt;
        if (this.courtIn <= 0 && b.state === 'idle') {
          this.courtIn = cfg.courtEverySec;
          this.holdCourt();
        }
      }
    } else if (way === 'nurturer') {
      this.tendIn ??= 3;
      if (!this.tend) {
        this.tendIn -= gameDt;
        if (this.tendIn <= 0 && b.state === 'idle' && !b.belly.hungry) this.tend = this.pickTend();
        return;
      }
      const T = this.tend;
      T.t += gameDt;
      if (T.t > cfg.tendSec * 2) {
        this.tend = null;
        this.tendIn = cfg.tendEverySec;
        return;
      }
      if (T.kind === 'bless') {
        if (!this.s.horde.list.includes(T.sk) || T.sk.blessed) {
          this.tend = null;
          return;
        }
        const d = this.goTo(T.sk.pos);
        if (d < cfg.blessReach) {
          this.bless(T.sk);
          this.tend = null;
          this.tendIn = cfg.tendEverySec;
        }
      } else {
        const d = this.goTo(T.to);
        if (d < 0.15) {
          // tending: garden springs up round it (or the wheat by it grows the faster)
          if (b.evolved3.family === 'bone') {
            for (const p of this.s.boneAge?.plots ?? []) if (p.state === 'growing' && p.pos.distanceTo(b.pos.clone().setY(0)) < cfg.tendReach) p.t += gameDt * (cfg.tendBoost - 1);
          } else if (Math.random() < gameDt * 2) {
            const a = Math.random() * Math.PI * 2;
            this.s.unicorns?.sprout(b.pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08)));
          }
          if (Math.random() < dt * 1.5) this.shimmer(b.pos, 2);
          b.peck = Math.max(b.peck, Math.random() < dt * 2 ? 1 : 0);
          if (T.t > cfg.tendSec) {
            this.tend = null;
            this.tendIn = cfg.tendEverySec;
          }
        }
      }
    } else if (way === 'tyrant') {
      this.eatIn ??= cfg.eatEverySec * 0.5;
      this.eatIn -= gameDt;
      if (!this.prey && !(this.s.peace > 0) && (this.eatIn <= 0 || b.belly.hungry) && b.state === 'idle') {
        const folk = (this.s.horde?.list ?? []).filter((sk) => ['walk', 'flee', 'stunned'].includes(sk.state) && !sk.guard && !sk.scared && Math.hypot(sk.pos.x, sk.pos.z) < this.s.lightRadius);
        if (folk.length) {
          let near = folk[0];
          for (const sk of folk) if (sk.pos.distanceTo(b.pos) < near.pos.distanceTo(b.pos)) near = sk;
          this.prey = near;
          sfx.growl?.(0.6);
        }
        this.eatIn = cfg.eatEverySec;
      }
      if (this.prey) {
        const sk = this.prey;
        if (!this.s.horde.list.includes(sk) || sk.pos.distanceTo(b.pos) > this.s.lightRadius * 1.5) this.prey = null;
        else if (this.goTo(sk.pos) < cfg.devourReach) {
          this.devour(sk);
          this.prey = null;
        }
      }
    }
  }

  meters() {
    const e3 = this.beest?.evolved3;
    if (!e3) return {};
    const out = { adult: `${e3.personality}, ${e3.family}${e3.neglected ? ', neglected' : ''}` };
    if (this.way === 'royalty') out.court = this.court > 0 ? `held (${this.court.toFixed(0)}s)` : `in ${Math.max(0, this.courtIn ?? 0).toFixed(0)}s`;
    if (this.way === 'nurturer') out.tending = this.tend ? this.tend.kind : `in ${Math.max(0, this.tendIn ?? 0).toFixed(0)}s (${this.blessed} blessed)`;
    if (this.way === 'tyrant') out.devoured = `${this.eaten}${this.prey ? ', hunting' : ''}; souls born ${this.born}`;
    return out;
  }
}
