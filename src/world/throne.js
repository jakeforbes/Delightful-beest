// The throne. See 5.7 (the throne) in docs/design.md.
//
// Not a round or a tier: any adult that grows vain or despotic enough comes to it. Its claim (its
// vanity, its royalty and tyrant scores, the dead serving it, its cruelty, those it's devoured,
// the kettle on its head, standing upright) held long enough, a throne grinds up out of the earth:
// over a hole into the abyss if there's one it can get to, otherwise where it is. It sits there a
// while, and now and then gets down, and goes back.
//
// Sitting, it gives audiences: the folk are called up one at a time, kneel at its feet, and are
// judged by two leanings worked out afresh each time: its appetite (tyranny, cruelty, meat, hunger,
// a beastly form, less its grace) and its benevolence (grace, and the nurturer in it). Blessed, they
// glow gold; swallowed, they drop out below, into the pit or out of the pot or chalice beneath the
// seat; both, they're blessed and then swallowed. The throne's look is fixed as it rises from the
// same leanings: foul (a latrine), spiked, vain (a mirror), bony, gilded, canopied, or the holy
// tyrant's reliquary, all gold over a chalice.
//
// If the dead turn on it while it sits, they rock the throne till it topples, and it sinks away.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeThrone, makeLooseBone, BOX } from './models.js';
import { nearHole } from './wares2.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rand = ([a, b]) => a + Math.random() * (b - a);

/** Debug looks and leanings: 'vain', 'foul', 'holy', 'holy tyrant'. */
const FORCED = {
  vain: { appetite: 0.05, benevolence: 0.1, tyrant: 0.2, vanity: 1 },
  foul: { appetite: 0.9, benevolence: 0, tyrant: 1.2, vanity: 0.3 },
  holy: { appetite: 0.05, benevolence: 0.9, tyrant: 0, vanity: 0.6 },
  'holy tyrant': { appetite: 0.75, benevolence: 0.8, tyrant: 1, vanity: 0.4 },
};

export class Throne {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.t = null; // the throne: { mesh, at, yaw, k, seatTop, look, name, rise, topple, sink }
    this.checkIn = 0;
    this.held = 0; // game time its claim has held
    this.needed = tuning.throne.claimSec; // how long it must hold (longer, after one's toppled)
    this.claimNow = 0;
    this.mode = 'off'; // off | going | seated
    this.seatK = 0; // 0 … 1, up on the seat (the look of it)
    this.sitT = 0;
    this.offIn = 0;
    this.audIn = 0;
    this.aud = null; // { sk, phase: 'come' | 'kneel' | 'judged', t }
    this.passing = []; // { t, skinned, blessed }
    this.debris = []; // what came out, sinking away: { mesh, t }
    this.forced = null; // (debug) leanings held at these
    this.rebels = [];
    this.heard = 0;
    this.blessed = 0;
    this.swallowed = 0;
  }

  get beest() {
    return this.s.beest;
  }

  /** On it, or on the way to it: its other ways wait. */
  get busy() {
    return this.mode !== 'off';
  }

  get seated() {
    return this.mode === 'seated' && this.seatK > 0.5;
  }

  // ------------------------------------------------------------------ its claim and leanings

  /** How strongly it lays claim to a throne. */
  claim(b = this.beest) {
    const c = tuning.throne;
    const sc = b.evolved3?.scores ?? {};
    const f = this.s.fealty;
    return (
      c.ofVanity * (b.traits.vanity ?? 0) +
      c.ofRoyalty * (sc.royalty ?? 0) +
      c.ofTyrant * (sc.tyrant ?? 0) +
      c.ofServed * Math.max(0, f?.value ?? 0) +
      c.ofCruelty * (f?.cruelty ?? 0) +
      c.perDevoured * ((this.s.adult?.eaten ?? 0) + this.swallowed) +
      (b.hat ? c.ofKettle : 0) +
      (b.evolved4?.plan === 'upright' ? c.ofUpright : 0)
    );
  }

  /** Its appetite and its benevolence (0 … 1), and what goes into its throne's look. */
  leanings(b = this.beest) {
    const c = tuning.throne;
    const sc = b.evolved3?.scores ?? {};
    const d = b.belly.diet;
    const total = d.plant + d.animal + d.calcium || 1;
    const meat = clamp((d.animal + d.iron * 0.5) / total);
    const grace = b.evolved4?.grace ?? 0;
    const beastly = b.evolved4?.plan === 'beast' ? 1 : clamp(b.evolved?.bestial ?? 0);
    const out = {
      appetite: clamp(
        c.appetiteOfTyrant * (sc.tyrant ?? 0) +
          c.appetiteOfCruelty * (this.s.fealty?.cruelty ?? 0) +
          c.appetiteOfMeat * meat +
          (b.belly.hungry ? c.appetiteOfHunger : 0) +
          c.appetiteOfBeast * beastly -
          c.appetiteLessGrace * grace -
          c.appetiteLessPiety * (b.traits.piety ?? 0),
      ),
      benevolence: clamp(grace + c.blessOfNurturer * (sc.nurturer ?? 0) + c.blessOfPiety * (b.traits.piety ?? 0)),
      tyrant: sc.tyrant ?? 0,
      vanity: b.traits.vanity ?? 0,
    };
    return this.forced ? { ...out, ...this.forced } : out;
  }

  // ------------------------------------------------------------------ the throne rising

  /** Where it goes: over a hole it can get to, against the box's back wall, or where it is. */
  spot(b, depth) {
    const s = this.s;
    const c = tuning.throne;
    const bounds = b.bounds();
    const inside = (v) => v.x >= bounds.xMin && v.x <= bounds.xMax && v.z >= bounds.zMin && v.z <= bounds.zMax;
    let pit = null;
    let best = c.pitReach;
    for (const h of s.wares2?.holes ?? []) {
      const d = Math.hypot(h.at.x - b.pos.x, h.at.z - b.pos.z);
      if (h.open && d < best && inside(h.at)) {
        best = d;
        pit = h;
      }
    }
    if (pit) return { at: new THREE.Vector3(pit.at.x, 0, pit.at.z), pit };
    const inBox = Math.abs(b.pos.x) < BOX.w / 2 && Math.abs(b.pos.z) < BOX.d / 2;
    const r = depth * 0.6;
    const h = 0.6 * (depth / 0.2);
    if (inBox && !s.openSides.back) {
      // against the back wall, as near behind it as fits (and clear of what's in the box with it,
      // the Fountain of Life above all: 5.0, room for the big things)
      const lim = BOX.w / 2 - BOX.wall - depth * 0.7;
      const back = -(BOX.d / 2 - BOX.wall) + depth / 2 + 0.02;
      const want = new THREE.Vector3(clamp(b.pos.x, -lim, lim), 0, back);
      const at = s.sites.find(want, r, h, { ok: (p) => inside(p) && Math.abs(p.x) <= lim && p.z >= back - 1e-6 && p.z < 0 });
      // no room in the box (the fountain fills it): not yet, not till it's out in the open
      if (at.crowded) return null;
      return { at, pit: null };
    }
    // out in the light: just behind where it stands, clear of any hole, and of the other big things
    const want = new THREE.Vector3(b.pos.x, 0, b.pos.z - depth * 0.3);
    const at = s.sites.find(want, r, h, { within: s.lightRadius * 0.85, ok: (p) => inside(p) && !nearHole(s, p, depth) });
    return { at, pit: null };
  }

  /** A throne grinds up out of the earth. `force`: a debug look ('vain', 'foul'…), or null. */
  raise(force = null) {
    const s = this.s;
    const b = this.beest;
    const c = tuning.throne;
    if (!b || this.t) return;
    this.forced = force ? FORCED[force] : null;
    const L = this.leanings(b);
    // its size: the seat a little under its hip, the throne's breadth to its own
    const sz = b.mesh.scale.x;
    const hip = (0.07 + ((b.evolved4 ?? b.evolved)?.standUp ?? 0)) * sz;
    const k = clamp(Math.max((hip * 0.9) / 0.14, sz * 0.75), 0.6, 3); // (a four-footed one's broad, and sits up on it)
    const depth = 0.2 * k;
    const where = this.spot(b, depth);
    if (!where) return;
    const { at, pit } = where;
    const look = {
      foul: L.appetite >= c.foulFrom,
      pit: !!pit,
      spikes: L.tyrant >= c.spikesFrom,
      mirror: L.vanity >= c.mirrorFrom,
      skulls: b.evolved3?.family === 'bone' || (s.adult?.eaten ?? 0) + this.swallowed >= c.skullsAfter,
      gilded: L.benevolence >= c.gildFrom,
      canopy: L.benevolence >= c.canopyFrom,
    };
    look.foul ||= !!pit; // (over the pit, it's the Prince's latrine)
    look.holy = look.gilded && (look.foul || look.spikes);
    const name = look.holy
      ? 'reliquary throne'
      : look.pit
        ? 'throne over the pit'
        : look.foul
          ? 'latrine-throne'
          : look.gilded
            ? 'throne of grace'
            : look.spikes
              ? 'spiked throne'
              : look.mirror
                ? 'vain throne'
                : 'throne';
    const mesh = makeThrone(look);
    mesh.scale.setScalar(k);
    const cam = s.camera.position;
    const yaw = Math.atan2(cam.x - at.x, cam.z - at.z);
    mesh.rotation.y = yaw;
    const ground = s.groundHeight(at.x, at.z);
    at.y = pit ? 0 : ground;
    mesh.position.copy(at);
    s.scene.add(mesh);
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this.t = { mesh, at, yaw, fwd, k, depth, seatTop: at.y + mesh.userData.seatY * k, height: 0.6 * k, look, name, pit, rise: 0 };
    this.mode = 'off';
    this.offIn = 1.5; // (it goes to it as soon as it's up)
    this.audIn = rand(c.audienceEverySec) * 0.5;
    sfx.quake?.(1);
    sfx.grind?.(1);
    this.s.afterDelay(1.5, () => sfx.grind?.(0.8));
    if (look.gilded) this.s.afterDelay(c.riseSec, () => sfx.choir?.(1.2));
    else this.s.afterDelay(c.riseSec, () => sfx.bellow());
    this.s.events.dispatchEvent({ type: 'throne', name });
  }

  /** Where the beest sits: a little back on the seat. */
  seatPos() {
    const T = this.t;
    return T.at.clone().addScaledVector(T.fwd, -T.depth * 0.12);
  }

  /** Where the one called up kneels. */
  footPos() {
    const T = this.t;
    return T.at.clone().addScaledVector(T.fwd, T.depth / 2 + tuning.throne.footOut).setY(0);
  }

  // ------------------------------------------------------------------ sitting

  /** It gets down: off the front of the seat. */
  getDown() {
    const b = this.beest;
    const T = this.t;
    if (this.mode === 'seated' && T && b && b.state === 'idle' && !b.hop) {
      b.startHop(T.at.clone().addScaledVector(T.fwd, T.depth * 0.75 + 0.05).setY(b.pos.y));
    }
    this.mode = 'off';
    this.offIn = rand(tuning.throne.offSec);
    if (this.aud && this.aud.phase !== 'judged') this.dismiss(this.aud.sk);
    this.aud = null;
  }

  /** Every frame (the look of it): how high it sits, its heading, its legs out. */
  lift(b) {
    if (!this.t || this.seatK <= 0.001) return 0;
    const sz = b.mesh.scale.x;
    const legLocal = 0.07 + ((b.evolved4 ?? b.evolved)?.standUp ?? 0);
    const over = this.t.seatTop + 0.006 * sz - legLocal * sz - b.pos.y;
    return Math.max(0, over) * this.seatK;
  }

  // ------------------------------------------------------------------ audiences

  /** A skeleton's part in it, from its walk (before its other duties), or null. */
  drive(sk, dt) {
    if (!this.t) return null;
    const A = this.aud;
    if (A && A.sk === sk) {
      const foot = this.footPos();
      const T = this.t;
      if (A.phase === 'come') {
        const to = foot.clone().sub(sk.pos).setY(0);
        const d = to.length();
        const walk = tuning.skeleton.walkSpeed * 1.6;
        if (d > 0.03) {
          sk.heading = Math.atan2(-to.z, to.x);
          sk.pos.addScaledVector(to.normalize(), Math.min(d, walk * dt));
          return { speed: walk, mood: 'creep' };
        }
        A.phase = 'kneel';
        A.t = 0;
        sfx.chatter();
      }
      // kneeling at its feet, facing it
      sk.heading = Math.atan2(-(T.at.z - sk.pos.z), T.at.x - sk.pos.x);
      return { speed: 0, mood: 'worship' };
    }
    if (this.rocking > 0 && this.rebels.includes(sk)) {
      // rocking the throne
      const T = this.t;
      const i = this.rebels.indexOf(sk);
      const side = i % 2 ? 1 : -1;
      const spot = T.at.clone().add(new THREE.Vector3(T.fwd.z * side, 0, -T.fwd.x * side).multiplyScalar(T.depth * 0.8)).addScaledVector(T.fwd, (i - 1) * 0.05);
      const to = spot.sub(sk.pos).setY(0);
      const d = to.length();
      const walk = tuning.skeleton.walkSpeed * 2;
      if (d > 0.03) {
        sk.heading = Math.atan2(-to.z, to.x);
        sk.pos.addScaledVector(to.normalize(), Math.min(d, walk * dt));
        return { speed: walk, mood: 'creep' };
      }
      sk.heading = Math.atan2(-(T.at.z - sk.pos.z), T.at.x - sk.pos.x);
      return { speed: 0, mood: 'grab' };
    }
    return null;
  }

  /** The skeletons and souls about that could be called up. */
  callable() {
    const s = this.s;
    return (s.horde?.list ?? []).filter(
      (sk) => sk.state === 'walk' && sk.kind !== 'banner' && !sk.guard && !sk.carrying && Math.hypot(sk.pos.x, sk.pos.z) < s.lightRadius && (s.clock ?? 0) - (sk.heardAt ?? -Infinity) >= tuning.throne.againSec,
    );
  }

  /** The next one called up (or `sk`, an offering). */
  call(sk = null) {
    const b = this.beest;
    if (!sk) {
      const folk = this.callable();
      if (!folk.length) return false;
      sk = folk[0];
      for (const f of folk) if (f.pos.distanceTo(b.pos) < sk.pos.distanceTo(b.pos)) sk = f;
    }
    this.aud = { sk, phase: 'come', t: 0 };
    b.lookAt = Math.max(b.lookAt, 1);
    sfx.chime(0.7);
    return true;
  }

  /** Neither blessed nor swallowed: it nods, and the one kneeling backs away. */
  dismiss(sk) {
    sk.heardAt = this.s.clock ?? 0;
    if (sk.state === 'walk') {
      sk.state = 'flee';
      sk.flee = 1 + Math.random();
    }
  }

  /** Its judgment on the one kneeling. */
  judge(A) {
    const s = this.s;
    const b = this.beest;
    const sk = A.sk;
    const L = this.leanings(b);
    sk.heardAt = s.clock ?? 0;
    this.heard++;
    const bless = Math.random() < L.benevolence;
    const swallow = Math.random() < L.appetite;
    A.phase = 'judged';
    if (bless) {
      // its right hand raised over it (or its head bowed over it)
      if (b.evolved4?.aspects?.blessing || b.evolved4?.arms?.length) {
        s.fourth.blessing = Math.max(s.fourth.blessing, tuning.grace.blessSec * 0.8);
        s.fourth.shimmer();
      } else b.peck = 1;
      if (!sk.blessed) s.adult.bless(sk);
      else s.adult.shimmer(sk.pos);
      sfx.chime(0.9);
      this.blessed++;
    } else b.lookAt = Math.max(b.lookAt, 1.2); // (looking down on it)
    if (swallow) s.afterDelay(bless ? 1.4 : 0.3, () => this.seize(sk));
    else if (!bless) s.afterDelay(0.6, () => {
      b.peck = 0.6; // a nod
      this.dismiss(sk);
      if (this.aud?.sk === sk) this.aud = null;
    });
    else s.afterDelay(1.2, () => {
      this.dismiss(sk);
      if (this.aud?.sk === sk) this.aud = null;
    });
  }

  /** It leans down and seizes it, and lifts it to its mouth. */
  seize(sk) {
    const s = this.s;
    const b = this.beest;
    if (!s.horde.list.includes(sk) || !['walk', 'flee', 'stunned'].includes(sk.state) || !this.seated) {
      if (this.aud?.sk === sk) this.aud = null;
      return;
    }
    sk.state = 'held';
    sk.held = { target: b.mouth().clone(), throne: true };
    sk.seized = 0;
    b.peck = 1;
    sfx.growl?.(0.5);
    sfx.squeak();
    this.gulping = sk;
  }

  /** Down its throat, whole. */
  swallow(sk) {
    const s = this.s;
    const b = this.beest;
    const skinned = !!sk.skinned;
    const blessed = !!sk.blessed;
    s.horde.remove(sk);
    s.quietFor = 0;
    b.snapJaw = 1;
    b.burp = 0.6;
    sfx.crunch(0.8);
    sfx.glug?.(1);
    s.afterDelay(0.35, () => sfx.chew(skinned ? 'flesh' : 'bone'));
    b.belly.eat(skinned ? 'flesh' : 'bone', 1);
    b.temper = Math.min(1, b.temper + 0.03);
    this.swallowed++;
    this.passing.push({ t: tuning.throne.passSec, skinned, blessed });
    if (this.aud?.sk === sk) this.aud = null;
  }

  /** Out the bottom: into the pit, or out of the pot (or chalice) under the seat. */
  pass(p) {
    const s = this.s;
    const T = this.t;
    const b = this.beest;
    if (!T) return;
    if (b && this.seated) {
      b.squat = Math.max(b.squat ?? 0, 0.6);
      sfx.strain?.(0.8);
    }
    const out = T.mesh.localToWorld(T.mesh.userData.chute.clone());
    s.afterDelay(0.7, () => {
      if (!this.t) return;
      if (T.look.pit) {
        // down into the abyss, a dark red breath after it
        sfx.abyssDrop?.(1);
        for (let i = 0; i < 8; i++) {
          s.smoke.spawn({
            pos: out.clone().setY(0.02),
            vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.15 + Math.random() * 0.1, (Math.random() - 0.5) * 0.1),
            life: 1.6,
            size: 0.04,
            grow: 1.5,
            colors: [p.blessed ? new THREE.Color(0xd8a840) : new THREE.Color(0x7a1a08), new THREE.Color(0x1a0804)],
            opacity: 0.6,
          });
        }
        return;
      }
      sfx.splurt?.(0.8);
      // it comes out in front of the seat, from under it
      const at = out.clone().addScaledVector(T.fwd, T.depth * 0.55).setY(0);
      if (p.skinned) {
        // a little naked soul, squealing, off into the dark
        const sk = s.horde?.spawn('walk', at, 'common', { skinned: true });
        if (sk) {
          sk.mesh.scale.multiplyScalar(0.7);
          sk.state = 'flee';
          sk.flee = 999;
          sk.scared = true;
          sk.name = p.blessed ? 'little blessed soul' : 'little naked soul';
          if (p.blessed) sk.mesh.traverse((o) => o.material?.emissive?.setRGB?.(0.16, 0.12, 0.03));
          sfx.squeak();
          s.afterDelay(0.3, () => sfx.squeak());
        }
      } else {
        // a clatter of bones (gilded, out of the chalice)
        sfx.clatter(0.9);
        for (let i = 0; i < 5; i++) {
          const bone = makeLooseBone(Math.floor(Math.random() * 1e5));
          if (T.look.holy || p.blessed) {
            bone.traverse((o) => {
              if (o.isMesh) {
                o.material = o.material.clone();
                o.material.color?.setHex(0xd8aa48);
              }
            });
          }
          bone.scale.setScalar(T.k * 0.8);
          bone.position.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.12 * T.k, s.groundHeight(at.x, at.z) + 0.01, (Math.random() - 0.5) * 0.08 * T.k));
          bone.rotation.set(0, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.4);
          s.scene.add(bone);
          this.debris.push({ mesh: bone, t: 0, y: bone.position.y });
        }
        s.dustPuff(at.clone().setY(s.groundHeight(at.x, at.z) + 0.02), false, 4);
      }
    });
  }

  // ------------------------------------------------------------------ overthrown

  /** They've turned on it: they rock the throne till it topples. */
  startRocking() {
    const s = this.s;
    const T = this.t;
    this.rocking = tuning.throne.toppleSec;
    const folk = (s.horde?.list ?? []).filter((sk) => sk.state === 'walk' && sk.kind !== 'banner');
    folk.sort((a, b) => a.pos.distanceTo(T.at) - b.pos.distanceTo(T.at));
    this.rebels = folk.slice(0, 3);
    if (this.aud) this.aud = null;
    sfx.chatter();
    s.afterDelay(0.3, () => sfx.chatter());
  }

  topple() {
    const s = this.s;
    const b = this.beest;
    const T = this.t;
    this.rocking = 0;
    this.rebels = [];
    if (this.mode === 'seated' && b) {
      // thrown down off it
      this.mode = 'off';
      this.seatK = 0;
      const out = T.fwd.clone().multiplyScalar(0.5).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, 0));
      b.drop = { vel: out, y: b.pos.y + this.lift(b), vy: 1.2, thrown: true };
      b.pos.y += this.lift(b);
      sfx.squawk(1.2);
    }
    this.mode = 'off';
    T.topple = { t: 0, side: Math.random() < 0.5 ? -1 : 1 };
    sfx.splinter?.(1);
    sfx.thud(1);
    s.afterDelay(0.6, () => sfx.thud(0.7));
    s.dustPuff(T.at.clone().add(new THREE.Vector3(0, 0.03, 0)), false, 8);
    this.needed = tuning.throne.againAfterSec;
    this.held = 0;
  }

  // ------------------------------------------------------------------ every frame

  /** realDt for the look of it, gameDt for anything timed. */
  update(dt, gameDt) {
    const s = this.s;
    const b = this.beest;
    const c = tuning.throne;
    this.updateDebris(dt, gameDt);
    // what it's seized, lifted to its mouth, and swallowed
    if (this.gulping) {
      const sk = this.gulping;
      if (!s.horde.list.includes(sk) || sk.state !== 'held' || !sk.held?.throne || !b) this.gulping = null;
      else {
        sk.held.target.copy(b.mouth());
        sk.seized += dt;
        if (Math.random() < dt * 6) sfx.chatter();
        if (sk.seized > 0.8) {
          this.gulping = null;
          this.swallow(sk);
        }
      }
    }
    for (const p of this.passing) {
      p.t -= gameDt;
      if (p.t <= 0) this.pass(p);
    }
    this.passing = this.passing.filter((p) => p.t > 0);
    const T = this.t;
    if (T) this.animate(dt, gameDt);
    if (!b || !b.evolved3 || ['dead', 'taken', 'evolving'].includes(b.state)) {
      if (this.mode !== 'off') this.mode = 'off';
      this.seatK = Math.max(0, this.seatK - dt * 3);
      return;
    }
    // its claim: a throne rises once it's held long enough
    if (!T) {
      this.checkIn -= gameDt;
      if (this.checkIn <= 0) {
        this.checkIn = c.checkEverySec;
        this.claimNow = this.claim(b);
        this.held = this.claimNow >= c.claimAt ? this.held + c.checkEverySec : 0;
        if (this.held >= this.needed && b.state === 'idle' && !b.hop && !b.held) {
          this.needed = c.claimSec;
          this.raise();
        }
      }
      this.seatK = Math.max(0, this.seatK - dt * 3);
      return;
    }
    if (T.topple) {
      this.mode = 'off';
      this.seatK = 0;
      return;
    }
    const up = T.rise >= 1;
    // sitting, getting down, going back
    if (this.mode === 'off') {
      this.seatK = Math.max(0, this.seatK - dt * 3);
      if (up && b.state === 'idle' && !b.held && !b.eating && !b.veryHungry()) {
        this.offIn -= gameDt;
        if (this.offIn <= 0) this.mode = 'going';
      }
    } else if (this.mode === 'going') {
      if (b.state !== 'idle' || b.held || b.veryHungry()) {
        this.mode = 'off';
        this.offIn = rand(c.offSec) * 0.3;
      } else {
        const to = this.seatPos();
        const d = Math.hypot(to.x - b.pos.x, to.z - b.pos.z);
        if (d > 0.04) {
          if (!b.hop && !b.eating) {
            const dir = new THREE.Vector3(to.x - b.pos.x, 0, to.z - b.pos.z);
            b.startHop(b.pos.clone().add(dir.setLength(Math.min(d, 0.2))));
          }
          b.hopIn = Math.max(b.hopIn, 0.6);
        } else if (!b.hop) {
          // up onto it
          this.mode = 'seated';
          this.sitT = rand(c.sitSec);
          b.squash = 0.6;
          sfx.rustle(0.4);
          sfx.creak?.(0.5);
        }
      }
    } else if (this.mode === 'seated') {
      this.seatK = Math.min(1, this.seatK + dt * 2.5);
      const seat = this.seatPos();
      if (b.state !== 'idle' || b.held || b.grabbedBy.size || b.drop) {
        // picked up, knocked down: off it
        this.mode = 'off';
        this.seatK = b.held ? 0 : this.seatK;
        this.offIn = rand(c.offSec);
        if (this.aud && this.aud.phase !== 'judged') this.dismiss(this.aud.sk);
        this.aud = null;
      } else {
        b.pos.x += (seat.x - b.pos.x) * Math.min(1, dt * 6);
        b.pos.z += (seat.z - b.pos.z) * Math.min(1, dt * 6);
        if (!(s.fourth?.blessing > 0)) b.heading = T.yaw - Math.PI / 2;
        b.hopIn = Math.max(b.hopIn, 1);
        this.sitT -= gameDt;
        if (this.sitT <= 0 || b.veryHungry()) this.getDown();
        else this.court(dt, gameDt);
      }
    }
  }

  /** Seated: audiences, offerings, and the dead turning on it. */
  court(dt, gameDt) {
    const s = this.s;
    const b = this.beest;
    const c = tuning.throne;
    const T = this.t;
    // turned on: they rock the throne till it topples
    const f = s.fealty;
    if (!(this.rocking > 0) && s.shrine?.altar && f && f.forced == null && f.target < 0 && f.hostile) this.startRocking();
    if (this.rocking > 0) {
      this.rocking -= gameDt;
      if (this.rocking <= 0) this.topple();
      return;
    }
    const foot = this.footPos();
    // offerings: a skeleton or soul set down at its feet is called up at once
    if (!this.aud) {
      for (const sk of s.horde?.list ?? []) {
        if (sk.state === 'stunned' && sk.pos.distanceTo(foot) < c.offerReach && sk.kind !== 'banner') {
          sk.state = 'walk';
          sk.stun = 0;
          this.call(sk);
          break;
        }
      }
    }
    // and food set down there, it leans down and eats
    if (!b.eating) {
      for (const fo of s.foods ?? []) {
        if (fo.gone || fo.held || fo.onMetal || !fo.body) continue;
        const p = fo.body.translation();
        if (Math.hypot(p.x - foot.x, p.z - foot.z) < c.offerReach && b.takes(fo)) {
          b.eat(fo);
          b.heading = T.yaw - Math.PI / 2;
          break;
        }
      }
    }
    const A = this.aud;
    if (A) {
      // (gone, taken off it, or judged and not done with in good time: snatched from its grasp)
      if (!s.horde.list.includes(A.sk) || (A.phase !== 'judged' && A.sk.state !== 'walk') || (A.phase === 'judged' && A.t > c.kneelSec + 6)) {
        this.aud = null;
        return;
      }
      A.t += gameDt;
      if (A.phase === 'come' && A.t > 20) {
        this.dismiss(A.sk);
        this.aud = null;
      } else if (A.phase === 'kneel' && A.t >= c.kneelSec) this.judge(A);
      return;
    }
    this.audIn -= gameDt;
    if (this.audIn <= 0) {
      this.audIn = rand(c.audienceEverySec);
      this.call();
    }
  }

  /** Rising, rocking, toppled and sinking: the throne itself. */
  animate(dt, gameDt) {
    const s = this.s;
    const T = this.t;
    const c = tuning.throne;
    const m = T.mesh;
    if (T.rise < 1) {
      T.rise = Math.min(1, T.rise + dt / c.riseSec);
      const k = T.rise;
      const e = 1 - (1 - k) * (1 - k);
      m.position.set(T.at.x + (k < 1 ? (Math.random() - 0.5) * 0.012 : 0), T.at.y - (1 - e) * T.height * 1.1, T.at.z + (k < 1 ? (Math.random() - 0.5) * 0.012 : 0));
      if (Math.random() < dt * 10) s.dustPuff(T.at.clone().add(new THREE.Vector3((Math.random() - 0.5) * T.depth * 1.4, 0.02, (Math.random() - 0.5) * T.depth)), false, 2);
      return;
    }
    if (T.topple) {
      const P = T.topple;
      P.t += dt;
      const k = Math.min(1, P.t / 0.8);
      m.rotation.set(0, T.yaw, 0);
      m.rotateZ(P.side * (Math.PI / 2) * k * k);
      if (P.t > 1.5) {
        // sinking away into the earth
        const sk = Math.min(1, (P.t - 1.5) / c.sinkSec);
        m.position.y = T.at.y - sk * T.depth * 1.2;
        if (Math.random() < dt * 2) s.dustPuff(T.at.clone().add(new THREE.Vector3(0, 0.02, 0)), false, 1);
        if (sk >= 1) {
          m.removeFromParent();
          this.t = null;
          this.mode = 'off';
        }
      }
      return;
    }
    if (this.rocking > 0) {
      const w = Math.sin(s.time * 14) * 0.06 * (1 - this.rocking / c.toppleSec + 0.3);
      m.rotation.set(0, T.yaw, 0);
      m.rotateZ(w);
      if (Math.random() < dt * 4) sfx.creak?.(0.4);
    } else m.rotation.set(0, T.yaw, 0);
    m.position.copy(T.at);
  }

  updateDebris(dt) {
    for (const d of this.debris) {
      d.t += dt;
      if (d.t > 6) d.mesh.position.y = d.y - (d.t - 6) * 0.004;
      if (d.t > 18) d.mesh.removeFromParent();
    }
    this.debris = this.debris.filter((d) => d.t <= 18);
  }

  meters() {
    const b = this.beest;
    if (!b?.evolved3) return {};
    const c = tuning.throne;
    if (!this.t) return { throne: `claim ${this.claimNow.toFixed(2)} of ${c.claimAt}${this.held > 0 ? `, held ${this.held.toFixed(0)}/${this.needed}s` : ''}` };
    const L = this.leanings(b);
    const T = this.t;
    const what = T.topple ? 'toppled' : T.rise < 1 ? 'rising' : this.rocking > 0 ? 'being rocked' : this.mode === 'seated' ? `sitting (${Math.max(0, this.sitT).toFixed(0)}s)` : this.mode === 'going' ? 'going to it' : `down (${Math.max(0, this.offIn).toFixed(0)}s)`;
    return {
      throne: `${T.name}, ${what}${this.forced ? ', forced' : ''}`,
      leanings: `appetite ${L.appetite.toFixed(2)}, benevolence ${L.benevolence.toFixed(2)}`,
      audiences: `${this.heard} (${this.blessed} blessed, ${this.swallowed} swallowed)${this.aud ? `, ${this.aud.phase}` : ''}`,
    };
  }
}
