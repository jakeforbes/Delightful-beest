// The band. See 5d (the band) in docs/design.md.
//
// More players out of the musical Hell can come to join the minstrel: the pipes (the bagpipe off
// the Tree-Man's hat, come alive), who play Night on Bald Mountain; the harpist, down out of
// heaven when the world's holy enough, who plays the Hallelujah; and once there's a band, the
// hurdy-gurdy man, the drummer and the singing backside, who only join in. Whenever one of the
// three leaders strikes up its tune, everyone else about plays along with a part of their own.
// With two or more players about, the great ears with the knife roll in, and round and round the
// band, stopping to listen while it plays, cutting down any skeleton in their way.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makePipes, makeHarpist, makeGurdyMan, makeDrummer, makeBackside, makeEars, BOX } from './models.js';
import { nearHole } from './wares2.js';

let glowTex = null;
/** A soft round glow (white, fading out to nothing at its edge), made once. */
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,250,230,0.8)');
  r.addColorStop(0.6, 'rgba(255,230,170,0.25)');
  r.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

const JOINERS = ['gurdy', 'drummer', 'backside'];
const NAMES = { pipes: 'the pipes', harpist: 'the harpist', gurdy: 'hurdy-gurdy man', drummer: 'drummer', backside: 'singing backside' };
const MAKERS = { pipes: makePipes, harpist: makeHarpist, gurdy: makeGurdyMan, drummer: makeDrummer, backside: makeBackside };
/** Which tune each leader leads. */
const TUNES = { minstrel: 'mountain', pipes: 'bald', harpist: 'messiah' };

export class Band {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.players = []; // { kind, mesh, parts, pos, post, heading, state, t, bow, restIn, y }
    this.glows = []; // the harpist's burst of light, fading
    this.feathers = []; // feathers off its wings, drifting down
    this.burning = []; // hounds of Hell burning away
    this.playing = 0; // real seconds left of the tune
    this.song = null;
    this.startedAt = 0;
    this.eighths = 4; // the tune's eighths a second (for the beat)
    this.songs = 0;
    this.joinIn = null;
    this.came = new Set(); // (each comes once)
    this.treeManT = 0;
    this.holyIn = 0;
    this.ears = null;
    this.earsWait = 0;
    this.earsGone = 0;
  }

  // ------------------------------------------------------------------ who's here

  /** Every player about: the minstrel too. [{ kind, pos }] */
  present() {
    const out = this.players.filter((p) => p.state !== 'hop' && p.state !== 'descend').map((p) => ({ kind: p.kind, pos: p.pos }));
    const m = this.s.minstrel?.m;
    if (m && m.state !== 'arrive') out.push({ kind: 'minstrel', pos: m.pos });
    return out;
  }

  has(kind) {
    if (kind === 'minstrel') return !!this.s.minstrel?.m;
    return this.players.some((p) => p.kind === kind);
  }

  /** The middle of the band (or of the box's front). */
  centre() {
    const all = this.present();
    if (!all.length) return new THREE.Vector3(0, 0, BOX.d / 2 + 0.2);
    const c = new THREE.Vector3();
    for (const p of all) c.add(p.pos);
    return c.multiplyScalar(1 / all.length).setY(0);
  }

  /** The beat, in eighths since the tune began (or null when nothing's playing). */
  get beat() {
    if (this.playing <= 0) return null;
    return (this.s.time - this.startedAt) * this.eighths;
  }

  /** A free place round the front of the box, in the light, clear of the others. */
  post() {
    const s = this.s;
    const sp = tuning.band.spacing;
    const taken = [...this.players.map((p) => p.post), this.s.minstrel?.m?.post].filter(Boolean);
    const spots = [];
    const zf = BOX.d / 2 + 0.2;
    const xs = BOX.w / 2 + 0.2;
    for (let i = 0; i < 9; i++) {
      const x = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * sp;
      if (Math.abs(x) <= xs) spots.push(new THREE.Vector3(x, 0, zf));
    }
    for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) spots.push(new THREE.Vector3(sd * xs, 0, zf - sp - k * sp));
    for (const p of spots) {
      if (taken.some((q) => q.distanceTo(p) < sp * 0.9)) continue;
      if (nearHole(s, p, 0.1)) continue;
      return p;
    }
    return new THREE.Vector3((Math.random() - 0.5) * BOX.w, 0, zf + sp);
  }

  // ------------------------------------------------------------------ coming

  /** A player of `kind` comes: in out of the dark, or (from) where given. */
  bring(kind, { from = null, hop = null, descend = false } = {}) {
    const s = this.s;
    if (this.has(kind)) return null;
    this.came.add(kind);
    const mesh = MAKERS[kind]();
    const size = tuning[kind]?.size ?? 1;
    mesh.scale.setScalar(size);
    s.scene.add(mesh);
    const post = this.post();
    const a = Math.atan2(post.z, post.x);
    const p = {
      kind,
      name: NAMES[kind],
      mesh,
      parts: mesh.userData,
      post,
      pos: from ? from.clone() : new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(s.lightRadius + 0.5),
      heading: 0,
      state: hop ? 'hop' : descend ? 'descend' : 'arrive',
      t: 0,
      step: 0,
      bow: 0,
      y: 0,
      restIn: tuning[kind]?.firstPlaySec ?? 0,
      hop,
      pickPriority: true,
      onTap: () => {
        p.bow = 1;
        sfx.bandTap(kind);
      },
    };
    if (descend) {
      p.pos.copy(post);
      p.y = 2.4;
      p.shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.24, 3, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      p.shaft.position.set(post.x, 1.5, post.z);
      s.scene.add(p.shaft);
      sfx.choir?.(tuning.harpist.descendSec * 0.7);
    }
    mesh.traverse((o) => (o.userData.entity = p));
    s.pickables.push(mesh);
    this.players.push(p);
    return p;
  }

  /** The bagpipe on the Tree-Man's hat comes alive, and hops down off his disc. */
  pipesOffHat() {
    const T = this.s.peach?.tm;
    if (!T) return this.bring('pipes');
    const hat = T.mesh.userData.hat;
    const from = hat.getWorldPosition(new THREE.Vector3());
    // (his hat is bare after: only the disc left)
    hat.children.forEach((c, i) => (c.visible = i === 0));
    sfx.bagWheeze(1);
    const land = T.at.clone().add(new THREE.Vector3(0.25, 0, 0.2)).setY(0);
    return this.bring('pipes', { from, hop: { from, to: land, t: 0 } });
  }

  /** The holy things the world has come to (5d, the harpist): their names. */
  holyMilestones() {
    const s = this.s;
    const b = s.beest;
    if (!b) return [];
    const cfg = tuning.harpist;
    const met = {
      halo: !!b.halo, // (the holy wafers, all four)
      devout: (b.traits.piety ?? 0) >= cfg.pietyFrom,
      graceful: (b.evolved4?.grace ?? 0) >= cfg.graceFrom,
      choir: b.evolved2?.path === 'music' || !!b.traits.choir,
      'gilded throne': !!s.throne?.t?.look?.gilded,
      fountain: (s.fountain?.f?.rise ?? 0) >= 1 && !s.orb?.tower,
      altar: !!s.shrine?.altar && !s.shrine.sewage && s.shrine.altar.size + 1 >= cfg.altarTier,
    };
    return Object.keys(met).filter((k) => met[k]);
  }

  /** The world's holy enough for the harpist: enough holy things come to. */
  holy() {
    return this.holyMilestones().length >= tuning.harpist.milestones;
  }

  // ------------------------------------------------------------------ playing

  /**
   * `leader` strikes up its tune; everyone else about plays along. Returns how long it takes
   * (seconds). The minstrel's tempo is his own (eighths a second); the others' are sixteenths.
   */
  perform(key, unitsPerSec, leader) {
    const s = this.s;
    const has = (k) => this.present().some((p) => p.kind === k);
    const parts = [];
    const lead = { mountain: 'horn', bald: 'chanter', messiah: 'harp', staffan: 'horn', lucia: 'sing', midnatt: 'sing' }[key];
    parts.push({ role: 'melody', voice: lead });
    if (key === 'messiah') parts.push({ role: 'chords', voice: 'harp', strength: 0.55 });
    // (the Lucia procession's song, julafton.js: a choir leads, the harp under it, a second voice a third below)
    if (key === 'lucia') parts.push({ role: 'melody', voice: 'harp', strength: 0.4 }, { role: 'harmony', voice: 'sing', strength: 0.45 });
    // (Midnatt råder, julafton.js: the choir and the tuba both carry the tune, the harp a third under)
    if (key === 'midnatt') parts.push({ role: 'melody', voice: 'horn', shift: -24, strength: 1 }, { role: 'harmony', voice: 'sing', strength: 0.4 });
    if (key === 'bald' || (has('pipes') && leader !== 'pipes')) parts.push({ role: 'drone', voice: 'drone', strength: key === 'bald' ? 1 : 0.7 });
    if (has('minstrel') && leader !== 'minstrel' && key !== 'midnatt') parts.push({ role: 'bass', voice: 'horn', strength: 0.75 });
    if (has('harpist') && leader !== 'harpist' && key !== 'lucia') parts.push({ role: 'harmony', voice: 'harp', strength: 0.6 });
    if (has('gurdy') && key !== 'messiah') {
      parts.push({ role: 'octave', voice: 'gurdy', strength: 0.7 });
      if (!has('pipes')) parts.push({ role: 'drone', voice: 'drone', strength: 0.5 });
    }
    if (has('drummer')) parts.push({ role: 'drum' });
    if (has('backside') && key !== 'mountain') parts.push({ role: 'harmony', voice: 'sing', strength: 0.8 });
    const dur = sfx.playSong(key, unitsPerSec, parts);
    this.playing = dur + 0.1;
    this.song = key;
    this.leader = leader;
    this.startedAt = s.time + 0.05;
    this.eighths = ['mountain', 'staffan', 'lucia'].includes(key) ? unitsPerSec : unitsPerSec / 2; // (Midnatt råder's sixteenths: halved too)
    this.songs++;
    for (const p of this.players) if (p.state === 'rest') p.state = 'play';
    s.minstrel?.accompany?.(dur, this.eighths);
    this.dance(dur);
    return dur;
  }

  /** Skeletons (and the naked folk) near any player may be moved to dance. */
  dance(dur) {
    const s = this.s;
    const cfg = tuning.minstrel;
    const where = this.present().map((p) => p.pos);
    for (const sk of s.horde?.list ?? []) {
      if (!['walk', 'grab'].includes(sk.state) || sk.carrying || sk.kind === 'banner' || sk.peachJob) continue;
      if (!where.some((w) => sk.pos.distanceTo(w) <= cfg.danceRange)) continue;
      if (Math.random() < cfg.danceChance) {
        if (sk.state === 'grab') {
          s.horde.release(sk);
          sk.state = 'walk';
        }
        sk.dancing = dur;
        sk.danceSpin = Math.random() < 0.5 ? -1 : 1;
      }
    }
  }

  /** A skeleton's part (from its walk, before everything else): dancing, or null. */
  drive(sk, dt) {
    if (!(sk.dancing > 0)) return null;
    sk.dancing -= dt;
    if (this.playing <= 0) sk.dancing = 0;
    sk.heading += sk.danceSpin * dt * 2.2;
    return { speed: 0, mood: 'dance' };
  }

  /** The beest: kept near a player while it plays, it learns to dance; once it can, it dances. */
  updateBeest(gameDt) {
    const s = this.s;
    const cfg = tuning.minstrel;
    const b = s.beest;
    if (!b) return;
    const beat = this.beat;
    if (beat === null) {
      b.dancing = null;
      return;
    }
    const near = this.present().some((p) => b.pos.distanceTo(p.pos) < cfg.learnRange);
    if (near) b.danceSkill = Math.min(1, (b.danceSkill ?? 0) + cfg.learnPerSec * gameDt);
    b.temper = Math.max(-1, b.temper - cfg.calms * gameDt);
    const free = ['idle', 'wobble'].includes(b.state) && !b.hop && !b.eating && !(b.squat > 0) && !b.grabbedBy?.size;
    b.dancing = free && (b.danceSkill ?? 0) >= cfg.dancesFrom ? { beat, skill: b.danceSkill } : null;
    if (b.dancing) b.hopIn = Math.max(b.hopIn, 0.5);
  }

  // ------------------------------------------------------------------ every frame

  /**
   * The harpist, come down: a burst of light off it and feathers shed from its wings as it fans
   * them, cherubs (`harpist.cherubs`) springing up round it, and every hound of Hell about catching
   * fire and dying, yelping.
   */
  gloryBurst(p) {
    const s = this.s;
    const cfg = tuning.harpist;
    const at = p.mesh.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3 * cfg.size, 0));
    sfx.choir?.(2);
    sfx.shimmer(1.2);
    sfx.swish(1);
    s.afterDelay(0.35, () => sfx.swish(0.8));
    s.afterDelay(0.7, () => sfx.swish(0.6));
    // the light: a bright ball swelling and fading, and gold motes flung out
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff4d0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    flash.position.copy(at);
    flash.scale.setScalar(0.05);
    s.scene.add(flash);
    this.glows.push({ mesh: flash, t: 0 });
    for (let i = 0; i < 40; i++) {
      const d = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 - 0.2, Math.random() - 0.5).normalize();
      s.flames.spawn({ pos: at.clone(), vel: d.multiplyScalar(0.5 + Math.random() * 0.6), life: 0.6 + Math.random() * 0.5, size: 0.02, grow: -0.8, colors: [new THREE.Color(0xfffae0), new THREE.Color(0xe0b040)] });
    }
    // feathers off its wings, drifting down
    const mats = [0xf8f8f0, 0xb8d8f0, 0xf0e0a0].map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    for (let i = 0; i < cfg.feathers; i++) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.05), mats[i % mats.length]);
      f.position.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.25, (Math.random() - 0.2) * 0.2, (Math.random() - 0.5) * 0.15));
      f.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      s.scene.add(f);
      const out = f.position.clone().sub(at).setY(0).normalize();
      this.feathers.push({ mesh: f, vel: out.multiplyScalar(0.25 + Math.random() * 0.3).setY(0.25 + Math.random() * 0.3), t: 0, life: cfg.featherSec * (0.7 + Math.random() * 0.6), sway: Math.random() * 6 });
    }
    // cherubs, springing out of the light round it, each flying off to its own spot near it
    // (not at the julafton: its own cherubs only circle and sing, and plant no gardens: julafton.js)
    for (let i = 0; i < (s.julafton ? 0 : cfg.cherubs); i++) {
      const a = (i / cfg.cherubs) * Math.PI * 2 + Math.random() * 0.4;
      const spot = p.pos.clone().setY(0).add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a) * 0.8).multiplyScalar(cfg.cherubRing));
      s.afterDelay(0.15 * i, () => {
        const c = s.cherubs?.spawn(spot);
        if (c) c.mesh.position.copy(at);
      });
    }
    // the hounds of Hell: they catch fire, yelp, and burn away
    for (const h of s.hounds?.list ?? []) {
      if (h.state === 'dying' || h.burning) continue;
      if (h.state === 'duel') s.hounds.endDuel(h);
      // (its own materials, to char: hounds share theirs; the PS1 look kept)
      h.mesh.traverse((o) => {
        if (!o.material || Array.isArray(o.material)) return;
        const m = o.material.clone();
        m.onBeforeCompile = o.material.onBeforeCompile;
        if (o.material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) m.customProgramCacheKey = o.material.customProgramCacheKey;
        o.material = m;
      });
      h.burning = 0;
      h.state = 'flee';
      this.burning.push(h);
      sfx.dogYelp();
      sfx.fireStart(1);
    }
  }

  /** The glory's light, feathers and burning hounds, as they go (real time: a look). */
  updateGlory(dt) {
    const s = this.s;
    for (const g of [...this.glows]) {
      g.t += dt;
      const k = g.t / 1.1;
      g.mesh.scale.setScalar(0.1 + 1.6 * Math.sqrt(Math.min(1, k)));
      g.mesh.material.opacity = 0.85 * Math.max(0, 1 - k);
      if (k >= 1) {
        g.mesh.removeFromParent();
        this.glows = this.glows.filter((x) => x !== g);
      }
    }
    for (const f of [...this.feathers]) {
      f.t += dt;
      f.vel.y = Math.max(-0.12, f.vel.y - dt * 0.7); // (falling slow, held up by the air)
      f.vel.x *= 1 - dt * 1.2;
      f.vel.z *= 1 - dt * 1.2;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.mesh.position.x += Math.sin(f.t * 3 + f.sway) * dt * 0.06;
      f.mesh.rotation.z += dt * 2 * Math.sin(f.t * 2 + f.sway);
      f.mesh.rotation.y += dt;
      const floor = s.groundHeight(f.mesh.position.x, f.mesh.position.z) + 0.004;
      if (f.mesh.position.y <= floor) {
        f.mesh.position.y = floor;
        f.vel.set(0, 0, 0);
      }
      if (f.t > f.life) {
        f.mesh.removeFromParent();
        this.feathers = this.feathers.filter((x) => x !== f);
      }
    }
    for (const h of [...this.burning]) {
      h.burning += dt;
      if (Math.random() < dt * 40) {
        s.flames.spawn({ pos: h.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.14, 0.05 + Math.random() * 0.15, (Math.random() - 0.5) * 0.08)), vel: new THREE.Vector3(0, 0.35, 0), life: 0.5, size: 0.04, grow: -0.5, colors: [new THREE.Color(0xffd060), new THREE.Color(0xff3010)] });
      }
      // (charred as it burns)
      const k = Math.min(1, h.burning / tuning.harpist.houndBurnSec);
      h.mesh.traverse((o) => o.material?.color && !o.userData.charredFrom && (o.userData.charredFrom = o.material.color.clone()));
      h.mesh.traverse((o) => o.userData.charredFrom && o.material.color.copy(o.userData.charredFrom).multiplyScalar(1 - 0.85 * k));
      if (h.burning >= tuning.harpist.houndBurnSec) {
        this.burning = this.burning.filter((x) => x !== h);
        if (s.hounds?.list.includes(h) && h.state !== 'dying') s.hounds.die(h);
      }
    }
  }

  update(dt, gameDt) {
    const s = this.s;
    const b = s.beest;
    const alive = b && !['dead', 'taken'].includes(b.state);
    this.updateGlory(dt);
    // who comes
    if (!this.came.has('pipes')) {
      const T = s.peach?.tm;
      if (T && T.shown >= 0.95) {
        this.treeManT += gameDt;
        if (this.treeManT >= tuning.pipes.offHatAfterSec) this.pipesOffHat();
      } else if ((s.minstrel?.played ?? 0) >= tuning.pipes.afterMinstrelPlays) this.bring('pipes');
    }
    if (!this.came.has('harpist') && alive) {
      this.holyIn -= gameDt;
      if (this.holyIn <= 0) {
        this.holyIn = tuning.harpist.checkEverySec;
        if (this.holy()) this.bring('harpist', { descend: true });
      }
    }
    const count = this.present().length;
    if (!s.julafton && count >= 2 && this.songs >= tuning.band.joinAfterSongs && this.playing > 0 && JOINERS.some((k) => !this.came.has(k))) {
      this.joinIn ??= tuning.band.joinEverySec * 0.5;
      this.joinIn -= gameDt;
      if (this.joinIn <= 0) {
        this.joinIn = tuning.band.joinEverySec;
        this.bringJoiner();
      }
    }
    // the tune
    if (this.playing > 0) {
      this.playing -= dt;
      if (this.playing <= 0) {
        for (const p of this.players) if (p.state === 'play') p.state = 'rest';
        const cfg = tuning[this.leader];
        const lp = this.players.find((p) => p.kind === this.leader);
        if (lp) lp.restIn = cfg.restSec * (0.7 + Math.random() * 0.6);
      }
    } else if (alive) {
      // a leader whose rest is over strikes up
      for (const p of this.players) {
        if (!TUNES[p.kind] || p.state !== 'rest') continue;
        p.restIn -= gameDt;
        if (p.restIn <= 0 && this.playing <= 0) {
          this.perform(TUNES[p.kind], tuning[p.kind].tempo, p.kind);
          break;
        }
      }
    }
    this.updateBeest(gameDt);
    for (const p of this.players) this.updatePlayer(p, dt);
    this.updateEars(dt, gameDt, count);
  }

  bringJoiner() {
    const left = JOINERS.filter((k) => !this.came.has(k));
    if (!left.length) return null;
    const kind = left[Math.floor(Math.random() * left.length)];
    sfx.bandTap(kind);
    return this.bring(kind);
  }

  updatePlayer(p, dt) {
    const s = this.s;
    p.t += dt;
    p.bow = Math.max(0, p.bow - dt * 1.5);
    let speed = 0;
    if (p.state === 'hop') {
      // down off the Tree-Man's hat, in a long hop
      const H = p.hop;
      H.t = Math.min(1, H.t + dt / 1.1);
      p.pos.lerpVectors(H.from, H.to, H.t);
      p.y = H.from.y * (1 - H.t) + Math.sin(H.t * Math.PI) * 0.25;
      p.pos.y = 0;
      if (H.t >= 1) {
        p.state = 'arrive';
        p.y = 0;
        sfx.thud(0.4);
        sfx.bagWheeze(0.6);
      }
    } else if (p.state === 'descend') {
      // slowly down out of the dark above, in its shaft of light
      const k = Math.min(1, p.t / tuning.harpist.descendSec);
      p.y = 2.4 * (1 - k) * (1 - k) + 0.06 * k;
      p.shaft.material.opacity = 0.22 * Math.sin(Math.min(1, p.t / (tuning.harpist.descendSec + 2)) * Math.PI);
      if (k >= 1) {
        p.state = 'glory';
        p.glory = 0;
        this.gloryBurst(p);
      }
    } else if (p.state === 'glory') {
      // down: it spreads and fans its great wings, light bursting from it, feathers drifting
      p.glory += dt;
      if (p.glory >= tuning.harpist.glorySec) {
        p.state = 'rest';
        sfx.bandTap('harpist');
      }
    } else if (p.state === 'arrive') {
      const to = p.post.clone().sub(p.pos).setY(0);
      const d = to.length();
      speed = tuning.band.walkSpeed;
      if (d > 0.02) {
        p.heading = Math.atan2(-to.z, to.x);
        p.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      } else {
        p.state = this.playing > 0 ? 'play' : 'rest';
        speed = 0;
      }
    } else {
      // turned half to the beest, half out to you (a band plays to its audience)
      const toB = (s.beest?.pos ?? this.centre()).clone().sub(p.pos).setY(0).normalize();
      const toYou = s.camera.position.clone().sub(p.pos).setY(0).normalize();
      const look = toB.add(toYou);
      p.heading = Math.atan2(-look.z, look.x);
      if (p.state === 'play' && Math.random() < dt * 4) {
        // little dark notes rising off it
        const at = p.mesh.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.3 * p.mesh.scale.y, 0));
        s.smoke.spawn({ pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.18, (Math.random() - 0.5) * 0.1), life: 1.4, size: 0.012, grow: 0, colors: [new THREE.Color(p.kind === 'harpist' ? 0xc8a040 : 0x2a1a0a), new THREE.Color(0x1a0e06)], opacity: 0.9 });
      }
    }
    if (p.shaft && p.state !== 'descend') {
      p.shaft.material.opacity = Math.max(0, p.shaft.material.opacity - dt * 0.1);
      if (p.shaft.material.opacity <= 0) {
        p.shaft.removeFromParent();
        p.shaft = null;
      }
    }
    const ground = s.groundHeight(p.pos.x, p.pos.z);
    p.mesh.position.set(p.pos.x, ground + p.y, p.pos.z);
    let turn = p.heading - p.mesh.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    p.mesh.rotation.y += turn * Math.min(1, dt * 4);
    p.step += dt * speed * 30;
    this.pose(p, dt, speed);
  }

  /** How each moves: to the beat while it plays. */
  pose(p, dt, speed) {
    const P = p.parts;
    const beat = p.state === 'play' ? this.beat : null;
    const on = beat !== null ? Math.abs(Math.sin((beat * Math.PI) / 2)) : 0;
    const walk = speed ? Math.sin(p.step) : 0;
    const bow = -0.3 * p.bow;
    if (p.kind === 'pipes') {
      const swell = beat !== null ? 1 + 0.07 * Math.sin(beat * Math.PI * 0.5) : 1 + 0.02 * Math.sin(p.t * 1.5);
      P.bag.scale.set(swell, 1 / Math.sqrt(swell), swell);
      P.bag.position.y = 0.16 + 0.01 * on + (speed ? 0.008 * Math.abs(walk) : 0);
      P.bag.rotation.z = bow + (beat !== null ? 0.05 * Math.sin(beat * Math.PI * 0.25) : 0);
      P.drones.forEach((d, i) => (d.rotation.x = (i - 1) * 0.12 + (beat !== null ? 0.04 * Math.sin(p.t * 30 + i) : 0)));
      P.chanter.rotation.z = -0.35 + (beat !== null ? 0.08 * on : 0);
      P.legs.forEach((l, i) => (l.rotation.z = speed ? Math.sin(p.step + i * Math.PI) * 0.5 : (i ? 1 : -1) * 0.08 * on));
    } else if (p.kind === 'harpist') {
      P.body.position.y = 0.02 * Math.sin(p.t * 1.3);
      P.body.rotation.z = bow + (beat !== null ? 0.04 * Math.sin((beat * Math.PI) / 4) : 0);
      // (come down, in its glory, it fans its wings wide a few times, then settles)
      const fan = p.state === 'glory' ? Math.max(0, 1 - p.glory / tuning.harpist.glorySec) : 0;
      P.wings.forEach((w, i) => (w.rotation.x = (i ? 1 : -1) * (0.1 + 0.12 * Math.sin(p.t * 1.6) + fan * 0.75 * Math.abs(Math.sin(p.glory * 6)))));
      P.arms.forEach((a, i) => (a.rotation.z = beat !== null ? 0.12 * Math.sin(beat * Math.PI + i * 1.7) : 0));
      P.strings.scale.x = beat !== null ? 1 + 0.06 * Math.sin(p.t * 60) : 1;
      P.halo.rotation.z += dt * 0.5;
    } else if (p.kind === 'gurdy') {
      if (beat !== null) P.crank.rotation.z -= dt * 9;
      P.body.position.y = 0.12 + 0.008 * on + (speed ? 0.006 * Math.abs(walk) : 0);
      P.body.rotation.z = bow;
      P.head.rotation.x = beat !== null ? 0.12 * Math.sin((beat * Math.PI) / 4) : 0;
      P.legs.forEach((l, i) => (l.rotation.z = speed ? Math.sin(p.step + i * Math.PI) * 0.4 : 0));
    } else if (p.kind === 'drummer') {
      const hit = beat !== null ? Math.max(0, Math.sin(beat * Math.PI)) : 0;
      P.sticks.forEach((st, i) => (st.rotation.z = beat !== null ? (i === Math.floor(beat / 2) % 2 ? 0.6 - 0.9 * hit : 0.6) : 0.4));
      P.body.position.y = 0.1 + 0.01 * on + (speed ? 0.006 * Math.abs(walk) : 0);
      P.body.rotation.z = bow;
      P.legs.forEach((l, i) => (l.rotation.z = speed ? Math.sin(p.step + i * Math.PI) * 0.4 : (i ? 1 : -1) * 0.06 * on));
    } else if (p.kind === 'backside') {
      P.legs.forEach((l, i) => (l.rotation.z = speed ? Math.sin(p.step * 1.4 + (i % 2) * Math.PI + (i > 1 ? Math.PI / 2 : 0)) * 0.4 : 0));
      P.man.rotation.z = bow * 0.5;
      P.singers.forEach((sg, i) => {
        sg.mouth.scale.y = 0.006 * (beat !== null ? 1.4 + 0.8 * Math.abs(Math.sin(p.t * 6 + i)) : 0.6);
        sg.g.position.y = beat !== null ? 0.005 * on : speed ? 0.006 * Math.abs(Math.sin(p.step + i)) : 0;
      });
    }
  }

  // ------------------------------------------------------------------ the ears with the knife

  bringEars() {
    const s = this.s;
    if (this.ears) return;
    const cfg = tuning.ears;
    const mesh = makeEars();
    mesh.scale.setScalar(cfg.size);
    s.scene.add(mesh);
    const a = Math.random() * Math.PI * 2;
    const E = {
      name: 'the ears',
      mesh,
      parts: mesh.userData,
      pos: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(s.lightRadius + 0.6),
      heading: 0,
      theta: a,
      state: 'in',
      t: 0,
      flinch: 0,
      knockIn: 0,
      pickPriority: true,
      onTap: () => {
        E.flinch = 1;
        sfx.bandTap('ears');
      },
    };
    mesh.traverse((o) => (o.userData.entity = E));
    s.pickables.push(mesh);
    this.ears = E;
    sfx.creak?.(0.6);
  }

  updateEars(dt, gameDt, count) {
    const s = this.s;
    if (s.julafton) return; // (no knife at Christmas: julafton.js)
    const cfg = tuning.ears;
    if (!this.ears) {
      this.earsWait = count >= cfg.musicians ? this.earsWait + gameDt : 0;
      if (this.earsWait >= cfg.afterSec) {
        this.earsWait = 0;
        this.bringEars();
      }
      return;
    }
    const E = this.ears;
    E.t += dt;
    E.flinch = Math.max(0, E.flinch - dt * 2);
    E.knockIn = Math.max(0, E.knockIn - gameDt);
    // leaving, once the band's too small a while
    if (E.state !== 'out') {
      this.earsGone = count < cfg.musicians ? this.earsGone + gameDt : 0;
      if (this.earsGone >= cfg.leaveAfterSec) E.state = 'out';
    }
    const centre = this.centre();
    const R = cfg.circleRadius;
    let goal;
    if (E.state === 'out') goal = E.pos.clone().setY(0).normalize().multiplyScalar(s.lightRadius + 1);
    else {
      E.theta += (cfg.rollSpeed / R) * dt * (this.playing > 0 ? 0 : 1);
      goal = centre.clone().add(new THREE.Vector3(Math.cos(E.theta), 0, Math.sin(E.theta)).multiplyScalar(R));
      // (not up onto the box)
      const hx = BOX.w / 2 + 0.25;
      const hz = BOX.d / 2 + 0.25;
      if (Math.abs(goal.x) < hx && Math.abs(goal.z) < hz) {
        if (hx - Math.abs(goal.x) < hz - Math.abs(goal.z)) goal.x = Math.sign(goal.x || 1) * hx;
        else goal.z = Math.sign(goal.z || 1) * hz;
      }
    }
    const listening = this.playing > 0 && E.state !== 'out' && E.pos.distanceTo(goal) < 0.15;
    let moved = 0;
    if (listening) {
      // stopped, turned to the band, rocking to it
      const look = centre.clone().sub(E.pos);
      E.heading = Math.atan2(-look.z, look.x);
    } else {
      const to = goal.clone().sub(E.pos).setY(0);
      const d = to.length();
      if (d > 0.01) {
        const want = Math.atan2(-to.z, to.x);
        let turn = want - E.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        E.heading += turn * Math.min(1, dt * 2);
        const f = new THREE.Vector3(Math.cos(E.heading), 0, -Math.sin(E.heading));
        moved = Math.min(d, cfg.rollSpeed * (E.state === 'out' ? 1.5 : 1) * dt) * Math.max(0, Math.cos(turn));
        E.pos.addScaledVector(f, moved);
      }
      if (E.state === 'in' && d < 0.2) E.state = 'circle';
      if (E.state === 'out' && Math.hypot(E.pos.x, E.pos.z) > s.lightRadius + 0.9) {
        E.mesh.removeFromParent();
        s.pickables = s.pickables.filter((x) => x !== E.mesh);
        this.ears = null;
        this.earsGone = 0;
        return;
      }
    }
    if (moved > 0) this.cut(E);
    // the look of it: the ears turning as wheels, the blade steady (quivering on the beat)
    const P = E.parts;
    const r = P.radius * E.mesh.scale.y;
    for (const w of P.wheels) w.rotation.z -= moved / r;
    const beat = listening ? this.beat : null;
    P.carriage.rotation.z = beat !== null ? 0.05 * Math.sin((beat * Math.PI) / 2) : 0;
    P.knife.rotation.z = -0.25 + (beat !== null ? 0.02 * Math.sin(E.t * 50) * Math.abs(Math.sin((beat * Math.PI) / 2)) : 0);
    E.mesh.position.set(E.pos.x, s.groundHeight(E.pos.x, E.pos.z), E.pos.z);
    E.mesh.rotation.set(0, E.heading, beat !== null ? 0.04 * Math.sin((beat * Math.PI) / 4) : 0);
    E.mesh.scale.setScalar(tuning.ears.size * (1 + 0.06 * E.flinch * Math.sin(E.t * 40)));
  }

  /** Rolling: a skeleton or soul at the blade's tip is cut down; the beest, bowled aside. */
  cut(E) {
    const s = this.s;
    const cfg = tuning.ears;
    const tip = E.mesh.localToWorld(E.parts.carriage.position.clone().add(new THREE.Vector3(0.3, -0.05, 0)));
    for (const sk of [...(s.horde?.list ?? [])]) {
      if (['held', 'dragged', 'rising'].includes(sk.state) || sk.kind === 'banner') continue;
      if (Math.hypot(sk.pos.x - tip.x, sk.pos.z - tip.z) < cfg.crushReach) {
        s.horde.breakApart(sk);
        sfx.crunch();
        sfx.squelch(0.4);
      }
    }
    const b = s.beest;
    if (b && E.knockIn <= 0 && b.state === 'idle' && !b.drop && !b.held && b.pos.distanceTo(E.pos) < 0.25 * E.mesh.scale.y + 0.05) {
      const away = b.pos.clone().sub(E.pos).setY(0).normalize().multiplyScalar(cfg.knock);
      b.drop = { vel: away, y: b.pos.y, vy: 0.9, thrown: true };
      b.startle = 1;
      E.knockIn = 2;
      sfx.squawk(1);
    }
  }

  meters() {
    const all = this.present();
    if (!all.length && !this.ears) return this.holyMeter();
    const out = { band: `${all.map((p) => p.kind).join(', ') || 'none'}${this.playing > 0 ? `, playing ${this.song} (led by ${this.leader})` : ''}; ${this.songs} tunes` };
    const lead = this.players.filter((p) => TUNES[p.kind] && p.state === 'rest').map((p) => `${p.kind} in ${Math.max(0, p.restIn).toFixed(0)}s`);
    if (lead.length) out['next tunes'] = lead.join(', ');
    Object.assign(out, this.holyMeter());
    if (this.ears) out.ears = `${this.ears.state}${this.playing > 0 ? ', listening' : ''}`;
    else if (this.earsWait > 0) out.ears = `coming in ${Math.max(0, tuning.ears.afterSec - this.earsWait).toFixed(0)}s`;
    return out;
  }

  /** How near the harpist is (the debug overlay shows this from hatching on). */
  holyMeter() {
    if (this.came.has('harpist')) return {};
    const m = this.holyMilestones();
    return { holy: `${m.length}/${tuning.harpist.milestones} for the harpist${m.length ? `: ${m.join(', ')}` : ''}` };
  }

  // ------------------------------------------------------------------ debug

  debugBring(what) {
    if (what === 'pipes') return this.s.peach?.tm ? this.pipesOffHat() : this.bring('pipes');
    if (what === 'harpist') return this.bring('harpist', { descend: true });
    if (what === 'joiner') return this.bringJoiner();
    if (what === 'ears') return this.bringEars();
    if (what === 'play') {
      if (this.playing > 0) return null;
      const leaders = this.present().filter((p) => TUNES[p.kind]);
      if (!leaders.length) return null;
      const l = leaders[Math.floor(Math.random() * leaders.length)].kind;
      if (l === 'minstrel') return this.s.minstrel.play();
      return this.perform(TUNES[l], tuning[l].tempo, l);
    }
    return null;
  }
}
