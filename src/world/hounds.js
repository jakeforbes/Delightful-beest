// Hounds of Hell. See 5.6 (hounds of Hell) in docs/design.md.
//
// Every third cherub killed (by the player's taps, or the beest) splits the ground open at the
// edge of the light and a hound climbs up out of Hell: one of the lean grey or green hunting
// dogs of the Hell panel of Bosch's Garden of Earthly Delights. It's a beast of two moods. While
// the beest is fed and well, it hunts: cherubs, its easy prey; a skeleton or a lizard only now
// and then; and the unicorn, an even match: they fight, ten seconds or so, and either may die.
// When the beest is hungry, weak or hurt, it turns on the beest: it stalks it, springs, and
// bites, though its bites don't kill, and after a few it slinks off. Taps drive it off yelping,
// and wear it down; the beest's blows do too. Killed, it sinks back into the ground in a gout of
// red smoke.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeHellhound, makeRift } from './models.js';
import { lizards } from './wares2.js';

let nextId = 1;

const EYES_CALM = new THREE.Color(0xd8c860);
const EYES_ANGRY = new THREE.Color(0xff2a10);

export class Hounds {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.list = [];
    this.rifts = [];
    this.cherubsKilled = 0;
    this.pending = 0; // summonings owed, waiting for room
    this.summonIn = null;
    this.summoned = 0;
  }

  /** A cherub has been killed (by a tap, or the beest: not by a hound). */
  cherubKilled() {
    this.cherubsKilled++;
    if (this.cherubsKilled % tuning.hound.cherubsPerHound) return;
    this.pending++;
    if (this.summonIn === null) this.summonIn = tuning.hound.summonDelaySec;
  }

  /** The ground splits open at the edge of the light, and a hound climbs out. */
  summon(at = null) {
    const s = this.s;
    const cfg = tuning.hound;
    // somewhere at the edge of the light, toward the front or the sides, where it can be seen
    const a = -0.1 * Math.PI + Math.random() * 1.2 * Math.PI;
    const r = s.lightRadius * 0.85;
    const pos = at ? at.clone() : new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
    const ground = s.groundHeight(pos.x, pos.z);
    const rift = makeRift();
    rift.position.set(pos.x, ground + 0.004, pos.z);
    rift.rotation.y = Math.random() * Math.PI;
    rift.scale.setScalar(0.01);
    s.scene.add(rift);
    this.rifts.push({ mesh: rift, pos: pos.clone(), t: 0 });
    sfx.riftOpen(1);
    s.afterDelay(0.7, () => sfx.howl(1));

    const colour = this.summoned % 2 ? 'green' : 'grey';
    this.summoned++;
    const mesh = makeHellhound(colour, nextId * 7 + 3);
    mesh.scale.setScalar(cfg.size);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.14), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0.02, 0.14, 0);
    mesh.add(target);
    const h = {
      id: nextId++,
      isHound: true,
      name: `${colour} hound of Hell`,
      colour,
      mesh,
      parts: { ...mesh.userData },
      pos: new THREE.Vector3(pos.x, ground - 0.3, pos.z),
      heading: Math.atan2(pos.z, -pos.x), // facing in, toward the box
      state: 'summon', // summon | prowl | hunt | stalk | lunge | kill | flee | dying
      t: 0,
      hp: cfg.hp,
      taps: [],
      flinch: 0,
      biteIn: cfg.biteEverySec,
      bites: 0, // since it last went off sated
      otherIn: cfg.otherPreyEverySec * 0.5, // game time till it'll go for a skeleton or a lizard
      growlIn: 1,
      calmFor: 0,
      step: 0,
      pickPriority: true,
      onTap: () => this.tap(h),
    };
    mesh.traverse((o) => (o.userData.entity = h));
    h.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.list.push(h);
    return h;
  }

  /** Has it turned on the beest? (the beest hungry, weak or hurt, and no song calming it) */
  turned(h) {
    const b = this.s.beest;
    const cfg = tuning.hound;
    if (h.calmFor > 0 || this.s.peace > 0 || !b || ['dead', 'taken', 'evolving'].includes(b.state)) return false;
    return b.belly.hungry || b.traits.vigour < cfg.weakBelow || b.injury > cfg.hurtAbove;
  }

  /** Hounds the beest should fight: those out for it. */
  hostile() {
    return this.list.filter((h) => ['stalk', 'lunge', 'prowl', 'hunt'].includes(h.state) && this.turned(h));
  }

  // ------------------------------------------------------------- touches and blows

  tap(h) {
    if (!['prowl', 'hunt', 'stalk', 'lunge', 'kill', 'flee', 'duel'].includes(h.state)) return;
    const cfg = tuning.hound;
    const s = this.s;
    sfx.dogYelp();
    sfx.buzz(14);
    h.flinch = 1;
    h.hp -= s.thimble ? 2 : 1;
    if (h.hp <= 0) return this.die(h);
    h.taps = h.taps.filter((t) => s.time - t < cfg.tapWindowSec);
    h.taps.push(s.time);
    const need = s.thimble ? Math.ceil(cfg.tapsToDriveOff / 2) : cfg.tapsToDriveOff;
    if (h.taps.length >= need && h.state !== 'flee') this.driveOff(h);
  }

  driveOff(h) {
    if (h.state === 'duel') this.endDuel(h);
    h.taps = [];
    h.state = 'flee';
    h.fleeFor = tuning.hound.fleeSec;
    h.prey = null;
    sfx.dogYelp();
  }

  /** A blow from the beest (forms.js fightBack). */
  hurt(h, damage, { charred = false } = {}) {
    if (!this.list.includes(h) || h.state === 'dying') return;
    h.hp -= damage;
    h.flinch = 1;
    sfx.dogYelp();
    if (charred) this.s.dustPuff(h.pos.clone().add(new THREE.Vector3(0, 0.15, 0)), true, 5);
    if (h.hp <= 0) return this.die(h);
    // knocked back a little from the beest
    const b = this.s.beest;
    if (b) h.pos.add(h.pos.clone().sub(b.pos).setY(0).setLength(0.06));
  }

  /** Seized and thrown by the beest: it tumbles off, and keeps away a while. */
  fling(h, from) {
    if (!this.list.includes(h) || h.state === 'dying') return;
    h.pos.add(h.pos.clone().sub(from).setY(0).setLength(0.25));
    this.hurt(h, tuning.fight.throwDamage);
    if (this.list.includes(h) && h.state !== 'dying') this.driveOff(h);
  }

  /** Soothed by the beest's song: calm a while, whatever the beest's state. */
  charm(h) {
    if (!this.list.includes(h) || h.state === 'dying') return;
    h.calmFor = tuning.hound.charmSec;
    if (['stalk', 'lunge'].includes(h.state)) h.state = 'prowl';
  }

  die(h) {
    const s = this.s;
    if (h.state === 'duel') this.endDuel(h);
    h.state = 'dying';
    h.t = 0;
    s.pickables = s.pickables.filter((x) => x !== h.mesh);
    sfx.dogYelp();
    s.afterDelay(0.3, () => sfx.growl(0.6, 0.6));
    sfx.riftOpen(0.6);
    const rift = makeRift();
    rift.position.set(h.pos.x, s.groundHeight(h.pos.x, h.pos.z) + 0.004, h.pos.z);
    rift.scale.setScalar(0.01);
    s.scene.add(rift);
    this.rifts.push({ mesh: rift, pos: h.pos.clone(), t: 0 });
  }

  // ------------------------------------------------------------- what it does

  /**
   * Something to hunt, while the beest is well: a low cherub first (easy prey); else the unicorn
   * (a fight); else, now and then (`hound.otherPreyEverySec`), a skeleton or a lizard.
   */
  findPrey(h) {
    const s = this.s;
    if (s.peace > 0) return null; // (the church bell's peace)
    const near = (list) => {
      let best = null;
      let bestD = tuning.hound.huntRange;
      for (const c of list) {
        const d = Math.hypot(c.pos.x - h.pos.x, c.pos.z - h.pos.z);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      return best;
    };
    const cherub = near((s.cherubs?.preys ?? []).filter((c) => c.pos.y < 0.6).map((c) => ({ kind: 'cherub', it: c, pos: c.pos })));
    if (cherub) return cherub;
    const u = s.unicorns?.u;
    if (u && this.unicornFree(u) && !this.list.some((o) => o !== h && o.prey?.kind === 'unicorn')) {
      const one = near([{ kind: 'unicorn', it: u, pos: u.pos }]);
      if (one) return one;
    }
    if (h.otherIn > 0) return null;
    const others = [];
    for (const sk of s.horde?.list ?? []) if (!['held', 'thrown', 'charmed'].includes(sk.state)) others.push({ kind: 'skeleton', it: sk, pos: sk.pos });
    for (const l of lizards(s)) others.push({ kind: 'lizard', it: l, pos: l.pos });
    return near(others);
  }

  /** Is the unicorn there to be fought (in the light, not leaving, not dead, not already at it)? */
  unicornFree(u) {
    return ['walk', 'graze'].includes(u.state);
  }

  stillThere(prey) {
    const s = this.s;
    if (prey.kind === 'unicorn') return s.unicorns?.u === prey.it && (this.unicornFree(prey.it) || prey.it.state === 'fight');
    if (prey.kind === 'skeleton') return (s.horde?.list ?? []).includes(prey.it) && !['held', 'thrown', 'charmed'].includes(prey.it.state);
    if (prey.kind === 'cherub') return s.cherubs.preys.includes(prey.it);
    return lizards(s).includes(prey.it);
  }

  killPrey(h, prey) {
    const s = this.s;
    sfx.chomp(1);
    s.afterDelay(0.15, () => sfx.growl(0.5, 0.5));
    if (prey.kind === 'skeleton') s.horde.breakApart(prey.it);
    else if (prey.kind === 'cherub') {
      prey.it.byWild = true; // (a hound's kill summons no more hounds)
      s.cherubs.burst(prey.it);
    } else prey.it.onTap?.(); // a lizard: left dead where it was caught
    if (prey.kind !== 'cherub') h.otherIn = tuning.hound.otherPreyEverySec; // (no other such for a while)
    h.state = 'kill';
    h.killFor = tuning.hound.killEverySec;
    h.prey = null;
  }

  /** Its teeth in the beest: it mauls, but doesn't kill; after a few bites it's had enough. */
  bite(h) {
    const b = this.s.beest;
    const cfg = tuning.hound;
    if (!b || ['dead', 'taken', 'evolving'].includes(b.state)) return;
    sfx.chomp(1.2);
    const before = b.injury;
    b.yanked(); // a scratch, a jerk, a squawk, and some injury
    b.injury = Math.min(Math.max(before, cfg.maxInjury), b.injury + cfg.biteInjury);
    h.bites++;
    if (h.bites >= cfg.bitesToSate) {
      // sated: off it slinks, growling
      h.bites = 0;
      h.taps = [];
      h.state = 'flee';
      h.fleeFor = cfg.fleeSec;
      h.prey = null;
      this.s.afterDelay(0.3, () => sfx.growl(0.6, 0.8));
    }
  }

  // ------------------------------------------------------------- the unicorn: a fight

  /** Up to the unicorn: the fight's on. */
  startDuel(h, u) {
    const s = this.s;
    h.state = 'duel';
    h.duel = { u, blowIn: 0.6, lunge: 0, side: h.id % 2 ? 1 : -1 };
    u.state = 'fight';
    u.foe = h;
    u.hp ??= tuning.unicorn.hp;
    sfx.growl(1, 0.5);
    s.afterDelay(0.2, () => sfx.whinny(1));
  }

  /** The fight's over (one's dead, or the hound's driven off, or the bell has rung). */
  endDuel(h) {
    const u = h.duel?.u;
    h.duel = null;
    h.prey = null;
    if (u && u.state === 'fight') {
      u.state = 'walk';
      u.foe = null;
      u.goal = null;
    }
    if (h.state === 'duel') h.state = 'prowl';
  }

  /** A blow in the fight, one way or the other (game time). */
  updateDuel(h, dt, gameDt) {
    const s = this.s;
    const cfg = tuning.hound;
    const D = h.duel;
    const u = D?.u;
    if (!u || s.unicorns?.u !== u || u.state !== 'fight' || s.peace > 0) {
      this.endDuel(h);
      return 'angry';
    }
    // circling it, just out of reach of its horn and hooves, darting in to bite
    const to = u.pos.clone().sub(h.pos).setY(0);
    const d = to.length();
    D.lunge = Math.max(0, D.lunge - dt * 2.2);
    const want = cfg.duelRange * (1 - 0.5 * Math.sin(Math.PI * D.lunge));
    h.heading = Math.atan2(-to.z, to.x);
    if (d > 1e-4) {
      const dir = to.clone().normalize();
      h.pos.addScaledVector(dir, Math.max(-0.5 * dt, Math.min(0.9 * dt, d - want)));
      h.pos.addScaledVector(new THREE.Vector3(-dir.z, 0, dir.x), D.side * 0.08 * dt);
    }
    // it turns to face the hound
    u.heading = Math.atan2(-(h.pos.z - u.pos.z), h.pos.x - u.pos.x);
    D.blowIn -= gameDt;
    if (D.blowIn <= 0) {
      D.blowIn = cfg.duelBlowSec[0] + Math.random() * (cfg.duelBlowSec[1] - cfg.duelBlowSec[0]);
      const dmg = cfg.duelDamage[0] + Math.random() * (cfg.duelDamage[1] - cfg.duelDamage[0]);
      const mid = h.pos.clone().lerp(u.pos, 0.5).setY(0.2);
      if (Math.random() < 0.5) {
        // the hound gets its teeth in
        D.lunge = 1;
        h.snarl = 0.8;
        sfx.chomp(1);
        s.afterDelay(0.1, () => sfx.whinny(0.9));
        u.toss = 1;
        u.hp -= dmg;
        for (let i = 0; i < 4; i++) s.smoke.spawn({ pos: mid.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3), life: 0.5, size: 0.012, grow: 0.5, colors: [new THREE.Color(0xa01010), new THREE.Color(0x400808)], opacity: 0.9, gravity: 1 });
        if (u.hp <= 0) {
          sfx.growl(1, 1);
          s.unicorns.die();
          h.duel = null;
          h.state = 'kill';
          h.killFor = cfg.killEverySec * 2;
          h.prey = null;
        }
      } else {
        // it rears, and comes down on the hound with its hooves, its horn
        u.rear = 1;
        h.flinch = 1;
        sfx.dogYelp();
        sfx.thud?.(0.6);
        h.hp -= dmg;
        h.pos.addScaledVector(to.clone().normalize(), -0.06);
        for (let i = 0; i < 5; i++) s.flames.spawn({ pos: mid.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 0.3, 0.15, (Math.random() - 0.5) * 0.3), life: 0.6, size: 0.01, grow: -0.5, colors: [new THREE.Color(0xfffff0), new THREE.Color(0xd8c8ff)] });
        if (h.hp <= 0) {
          this.die(h);
          return 'flee';
        }
      }
    }
    return D.lunge > 0.3 ? 'lunge' : 'angry';
  }

  /** Step toward goal at speed; returns the distance before the step. */
  move(h, goal, speed, dt, stop = 0) {
    const to = goal.clone().sub(h.pos).setY(0);
    const d = to.length();
    if (d > stop && d > 1e-4) {
      h.heading = Math.atan2(-to.z, to.x);
      h.pos.addScaledVector(to.normalize(), Math.min(d - stop, speed * dt));
    }
    return d;
  }

  /** realDt for movement and look, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.hound;
    // summonings owed come one at a time, while there's room
    if (this.pending > 0 && this.list.filter((h) => h.state !== 'dying').length < cfg.maxAlive) {
      this.summonIn = (this.summonIn ?? cfg.summonDelaySec) - gameDt;
      if (this.summonIn <= 0) {
        this.pending--;
        this.summonIn = this.pending ? cfg.summonDelaySec : null;
        this.summon();
      }
    }
    // the rifts open, flare, and close again
    for (const r of this.rifts) {
      r.t += dt;
      const open = r.t < 0.4 ? r.t / 0.4 : r.t < 3 ? 1 : Math.max(0, 1 - (r.t - 3) / 1);
      r.mesh.scale.setScalar(Math.max(0.01, open));
      r.mesh.userData.glow.material.color.setHSL(0.03, 1, 0.35 + 0.2 * Math.sin(r.t * 20) * Math.sin(r.t * 7));
      if (open > 0.3 && Math.random() < dt * 30 * open) {
        s.flames.spawn({
          pos: r.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.02, (Math.random() - 0.5) * 0.15)),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.1),
          life: 0.5 + Math.random() * 0.4,
          size: 0.03 + Math.random() * 0.03,
          grow: 0.4,
          colors: [new THREE.Color(0xffc060), new THREE.Color(0xff3010), new THREE.Color(0x300000)],
        });
      }
      if (open > 0.3 && Math.random() < dt * 8) {
        s.smoke.spawn({
          pos: r.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.15, 0.05, (Math.random() - 0.5) * 0.1)),
          vel: new THREE.Vector3(0, 0.2, 0),
          life: 1.5,
          size: 0.05,
          grow: 1.5,
          colors: [new THREE.Color(0x601810), new THREE.Color(0x201010)],
          opacity: 0.6,
        });
      }
      if (r.t > 4) r.mesh.removeFromParent();
    }
    this.rifts = this.rifts.filter((r) => r.t <= 4);
    for (const h of [...this.list]) this.updateOne(h, dt, gameDt);
  }

  updateOne(h, dt, gameDt) {
    const s = this.s;
    const cfg = tuning.hound;
    const b = s.beest;
    h.t += dt;
    h.calmFor = Math.max(0, h.calmFor - gameDt);
    h.otherIn = Math.max(0, (h.otherIn ?? 0) - gameDt);
    h.flinch = Math.max(0, h.flinch - dt * 3);
    h.snarl = Math.max(0, (h.snarl ?? 0) - dt);
    let speed = 0;
    let mood = 'calm'; // calm | angry | run | kill | lunge | flee
    const ground = () => (s.horde ? s.horde.footHeight(h.pos.x, h.pos.z) : s.groundHeight(h.pos.x, h.pos.z));

    if (h.posed) return this.pose(h, dt, 0, h.posed); // (held in a pose, for looking at from the console)
    if (h.state === 'summon') {
      const k = Math.min(1, h.t / 1.6);
      h.pos.y = s.groundHeight(h.pos.x, h.pos.z) - 0.3 * (1 - k * (2 - k));
      mood = 'angry';
      h.snarl = 0.5;
      if (k >= 1) {
        h.state = 'prowl';
        sfx.growl(0.8);
      }
      return this.pose(h, dt, 0, mood);
    }
    if (h.state === 'dying') {
      // it sinks back down into the ground, into Hell, in red smoke
      h.pos.y -= dt * 0.2;
      if (Math.random() < dt * 20) {
        s.smoke.spawn({
          pos: h.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.15, (Math.random() - 0.5) * 0.1)),
          vel: new THREE.Vector3(0, 0.25, 0),
          life: 1.2,
          size: 0.05,
          grow: 1.4,
          colors: [new THREE.Color(0x802010), new THREE.Color(0x200808)],
          opacity: 0.7,
        });
      }
      if (h.t > 1.8) {
        h.mesh.removeFromParent();
        this.list = this.list.filter((x) => x !== h);
        return;
      }
      return this.pose(h, dt, 0, 'flee');
    }
    if (h.state === 'flee') {
      // off yelping into the dark, then back
      h.fleeFor -= gameDt;
      const out = h.pos.clone().setY(0);
      if (out.lengthSq() < 1e-4) out.set(1, 0, 0);
      out.setLength(s.lightRadius + 0.5);
      speed = cfg.runSpeed;
      this.move(h, out, speed, dt, 0.05);
      if (h.pos.clone().setY(0).distanceTo(out) < 0.08) speed = 0;
      mood = 'flee';
      if (h.fleeFor <= 0) h.state = 'prowl';
    } else if (h.state === 'kill') {
      // worrying its kill, head down
      h.killFor -= gameDt;
      mood = 'kill';
      if (h.killFor <= 0) h.state = 'prowl';
    } else if (h.state === 'duel') {
      // at the unicorn (whatever the beest's state: it has its blood up)
      mood = this.updateDuel(h, dt, gameDt);
      speed = cfg.stalkSpeed;
      if (h.state === 'dying') return this.pose(h, dt, 0, 'flee');
    } else if (this.turned(h)) {
      // out for the beest: creep up on it, then spring
      mood = 'angry';
      h.biteIn -= gameDt;
      const d = Math.hypot(b.pos.x - h.pos.x, b.pos.z - h.pos.z);
      if (h.state === 'lunge') {
        mood = 'lunge';
        speed = cfg.lungeSpeed;
        h.lungeFor -= dt;
        this.move(h, b.pos, speed, dt, cfg.biteReach * 0.6);
        if (d < cfg.biteReach) {
          this.bite(h);
          h.state = 'stalk';
          h.biteIn = cfg.biteEverySec * (0.8 + Math.random() * 0.4);
          h.backOff = 0.5;
        } else if (h.lungeFor <= 0) h.state = 'stalk';
      } else {
        h.state = 'stalk';
        h.backOff = Math.max(0, (h.backOff ?? 0) - dt);
        if (h.backOff > 0) {
          // springing back after the bite
          const away = h.pos.clone().sub(b.pos).setY(0).setLength(0.4);
          this.move(h, b.pos.clone().add(away), cfg.runSpeed * 0.6, dt);
          speed = cfg.runSpeed * 0.6;
        } else if (d > cfg.lungeRange) {
          speed = d > 0.8 ? cfg.runSpeed * 0.7 : cfg.stalkSpeed;
          this.move(h, b.pos, speed, dt, cfg.lungeRange * 0.9);
        } else if (h.biteIn <= 0) {
          h.state = 'lunge';
          h.lungeFor = 0.6;
          h.snarl = 0.6;
          sfx.growl(1, 0.5);
        } else {
          // circling, just out of reach, head low
          const to = b.pos.clone().sub(h.pos).setY(0);
          const side = new THREE.Vector3(-to.z, 0, to.x).normalize().multiplyScalar(h.id % 2 ? 1 : -1);
          h.pos.addScaledVector(side, cfg.stalkSpeed * 0.5 * dt);
          h.heading = Math.atan2(-to.z, to.x);
          speed = cfg.stalkSpeed * 0.5;
        }
      }
      h.growlIn -= gameDt;
      if (h.growlIn <= 0) {
        h.growlIn = 2 + Math.random() * 3;
        h.snarl = 0.9;
        sfx.growl(0.7);
      }
    } else {
      // the beest is well: it hunts everything else, or prowls the edge of the light
      if (['stalk', 'lunge'].includes(h.state)) h.state = 'prowl';
      if (h.prey && !this.stillThere(h.prey)) h.prey = null;
      if (!h.prey) h.prey = this.findPrey(h);
      if (h.prey) {
        h.state = 'hunt';
        mood = 'run';
        speed = cfg.runSpeed;
        if (h.prey.kind === 'unicorn') {
          if (this.move(h, h.prey.pos, speed, dt, cfg.duelRange) <= cfg.duelRange + 0.02) this.startDuel(h, h.prey.it);
        } else {
          const d = this.move(h, h.prey.pos, speed, dt, cfg.biteReach * 0.8);
          if (d < cfg.biteReach + 0.03) this.killPrey(h, h.prey);
        }
      } else {
        h.state = 'prowl';
        mood = 'calm';
        if (!h.goal || h.pos.clone().setY(0).distanceTo(h.goal) < 0.05) {
          const a = Math.random() * Math.PI * 2;
          const r = 0.45 + Math.random() * (s.lightRadius - 0.35);
          h.goal = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.8);
          h.sniffFor = Math.random() < 0.5 ? 1.2 : 0;
        }
        h.sniffFor = Math.max(0, (h.sniffFor ?? 0) - dt);
        if (h.sniffFor <= 0) {
          speed = cfg.prowlSpeed;
          this.move(h, h.goal, speed, dt);
        } else mood = 'sniff';
      }
    }
    h.pos.y += (ground() - h.pos.y) * Math.min(1, dt * 8);
    this.pose(h, dt, speed, mood);
  }

  /**
   * A dog's pose: a diagonal trot or a run, crouched low and stalking with its head down,
   * stretched out in a spring, worrying a kill; ears flat, hackles up and red eyes when angry,
   * a wagging tail when it's content.
   */
  pose(h, dt, speed, mood) {
    const p = h.parts;
    const m = h.mesh;
    const angry = mood === 'angry' || mood === 'lunge';
    h.step += dt * speed * 40;
    const moving = speed > 0.01;
    const crouch = mood === 'angry' ? 1 : mood === 'kill' || mood === 'sniff' ? 0.4 : 0;
    h.crouch = (h.crouch ?? 0) + (crouch - (h.crouch ?? 0)) * Math.min(1, dt * 5);
    const c = h.crouch;
    // legs: diagonal pairs swing together; a run reaches further
    const amp = mood === 'run' || mood === 'flee' || mood === 'lunge' ? 0.7 : 0.4;
    for (const [i, leg] of p.legs.entries()) {
      const ph = h.step + (i === 0 || i === 3 ? 0 : Math.PI);
      const swing = moving ? amp * Math.sin(ph) : 0;
      const lift = moving ? 0.6 * Math.max(0, Math.cos(ph)) : 0;
      if (leg.front) {
        leg.hip.rotation.z = swing + 0.35 * c + (mood === 'lunge' ? 0.6 : 0);
        leg.knee.rotation.z = -lift - 0.7 * c;
      } else {
        leg.hip.rotation.z = swing - 0.35 - 0.4 * c - (mood === 'lunge' ? 0.5 : 0);
        leg.knee.rotation.z = 0.55 + lift * 0.8 + 0.8 * c;
      }
    }
    // sit it down on its feet; a bounce in the run
    const bounce = moving ? 0.008 * Math.abs(Math.sin(h.step)) : 0;
    m.position.copy(h.pos);
    m.position.y += -0.035 * c + bounce;
    let turn = h.heading - m.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    m.rotation.y += turn * Math.min(1, dt * (mood === 'lunge' || mood === 'run' ? 10 : 5));
    // body pitch: nose down when stalking, a shudder when struck
    p.body.rotation.z = (mood === 'lunge' ? -0.08 : 0) + (moving ? Math.sin(h.step * 2) * 0.03 : 0) + Math.sin(h.t * 50) * 0.12 * h.flinch;
    p.body.rotation.x = Math.sin(h.t * 43) * 0.1 * h.flinch;
    // the head: low and level when stalking; down to the ground, sniffing or worrying a kill
    const headGoal = { angry: -0.45, lunge: -0.15, run: -0.15, kill: -0.75, sniff: -0.8, flee: 0.2, calm: 0.15 }[mood] ?? 0;
    p.neck.rotation.z += (headGoal - p.neck.rotation.z) * Math.min(1, dt * 6);
    p.head.rotation.y = mood === 'kill' ? Math.sin(h.t * 14) * 0.35 : mood === 'sniff' ? Math.sin(h.t * 5) * 0.3 : 0;
    // the jaw: a snarl, a gaping spring, chomping on a kill, panting at a run
    let jaw = 0.04;
    if (h.snarl > 0) jaw = 0.25 + 0.1 * Math.sin(h.t * 30);
    if (mood === 'lunge') jaw = 0.55;
    else if (mood === 'kill') jaw = 0.3 * Math.abs(Math.sin(h.t * 9));
    else if (mood === 'run') jaw = Math.max(jaw, 0.12 + 0.06 * Math.sin(h.t * 12));
    p.jaw.rotation.z = -jaw;
    // ears flat back when angry or afraid; pricked up otherwise
    for (const ear of p.ears) ear.rotation.z += ((angry || mood === 'flee' ? -1.0 : 0.2) - ear.rotation.z) * Math.min(1, dt * 8);
    // hackles bristle when it's angry
    const bristle = angry ? 1.6 : 0.6;
    p.hackles.scale.y += (bristle - p.hackles.scale.y) * Math.min(1, dt * 6);
    // eyes burn red when it has turned
    p.eyes.color.lerp(angry ? EYES_ANGRY : EYES_CALM, Math.min(1, dt * 4));
    // the tail: a wag when content, stiff out behind when angry, tucked when it runs from you
    const tailBase = mood === 'flee' ? -1.1 : angry ? -0.15 : mood === 'calm' || mood === 'sniff' ? 0.55 : 0.2;
    p.tail[0].rotation.z += (tailBase - p.tail[0].rotation.z) * Math.min(1, dt * 6);
    const wag = mood === 'calm' || mood === 'sniff' ? 0.35 * Math.sin(h.t * 11) : moving ? 0.1 * Math.sin(h.step) : 0;
    for (const [i, seg] of p.tail.entries()) {
      seg.rotation.y = wag * (i ? 0.7 : 1);
      if (i) seg.rotation.z = angry ? 0.02 : mood === 'flee' ? -0.25 : 0.12;
    }
    // claws clicking on the ground at a run, the odd step's rustle
    const foot = Math.floor(h.step / Math.PI);
    if (moving && foot !== h.lastFoot) {
      h.lastFoot = foot;
      if (Math.random() < 0.4) sfx.clatter(0.08);
    }
  }

  /** Debug: a hound at once. */
  debugSummon() {
    this.summon();
  }

  meters() {
    const out = {};
    if (this.cherubsKilled) out['cherubs killed'] = this.cherubsKilled;
    if (this.list.length) out.hounds = this.list.map((h) => `${h.colour} ${h.state}${this.turned(h) ? ' (turned)' : ''} hp ${h.hp}`).join(', ');
    if (this.pending) out['hounds owed'] = this.pending;
    return out;
  }
}
