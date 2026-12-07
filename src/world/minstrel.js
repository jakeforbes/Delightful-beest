// The minstrel. See 5.6d (the minstrel) in docs/design.md.
//
// After the second merchant, once a while has gone by with no skeleton dying, we cut to a
// close-up, like the merchant's: a squat, pot-bellied musician out of Bosch's Hell, a great brass
// horn coiled round him, who admires the place and offers to stay and play, for nothing (he grins
// at that, all teeth), and holds out a little bell: ring it, and he stays. Poke him in the face, or
// anywhere but the bell, and he scowls and curses, and goes.
//
// Staying (Minstrel, below), he plants himself by the box and every so often strikes up his tune
// on the horn (the creeping theme of Grieg's "In the Hall of the Mountain King", a little faster
// each time). Skeletons near him are sometimes moved to dance; and the beest, kept near him while
// he plays, learns to dance too, and then dances whenever he plays.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { TextBox } from '../ui/overlay.js';
import { makeMinstrel, BOX } from './models.js';
import { MINSTREL_OFFER, MINSTREL_YES, MINSTREL_NO } from '../stages/text.js';

const invisible = () => new THREE.MeshBasicMaterial({ visible: false });

function passiveLine(overlay, text) {
  overlay.showPassive(`<div class="ov-textbox"><div class="line shown">${text}</div></div>`);
}

/** The face he makes: 0 none … 1 full. Grin and scowl, on his parts. */
function face(p, grin, scowl, dt) {
  const m = p.mouth;
  m.scale.z = 1 + 0.45 * grin + 0.1 * scowl;
  m.scale.y = 1 + 0.6 * grin + 0.4 * scowl;
  m.rotation.x = 0;
  p.teeth.visible = grin > 0.3 || scowl > 0.5;
  m.userData.gap.scale.y = 0.003 * (1 + 2.5 * grin + 1.5 * scowl);
  m.userData.upper.position.y = 0.004 + 0.004 * grin + 0.003 * scowl;
  m.userData.lower.position.y = -0.005 - 0.004 * grin - 0.003 * scowl;
  // the corners: up for the grin, down for the scowl (tipping the lips)
  m.userData.upper.rotation.x = 0;
  m.rotation.z = 0;
  for (const [i, b] of p.brows.entries()) {
    const side = i ? 1 : -1;
    b.rotation.x = side * (0.55 * scowl - 0.25 * grin);
    b.position.y = 0.026 - 0.006 * scowl + 0.004 * grin;
  }
}

export class MinstrelVisit {
  /**
   * @param {import('./session.js').Session} session
   * @param {import('../ui/overlay.js').Overlay} overlay
   * @param {{ onDone:(stays:boolean)=>void }} opts
   */
  constructor(session, overlay, { onDone }) {
    this.s = session;
    this.overlay = overlay;
    this.onDone = onDone;
    this.blocking = true; // the world holds still; only he takes touches
    this.pickables = [];
    this.phase = 'enter';
    this.t = 0;
    this.clock = 0;
    this.talk = 0;
    this.jolt = 0;
    this.grin = 0;
    this.scowl = 0;
    this.offer = 0; // how far his hand's held out with the bell
    this.stays = null;
    this.box = null;
    // the close-up, on a rig held in front of the camera, against black
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0x060403, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.backdrop.position.z = -1.1;
    this.backdrop.renderOrder = -1;
    this.rig.add(this.backdrop);
    // warm, merry light: a lamp from the front and below, a little gold behind
    const lamp = new THREE.PointLight(0xffb870, 2.4, 2.4, 1);
    lamp.position.set(0.25, -0.15, -0.3);
    this.rig.add(lamp);
    this.lamp = lamp;
    const rim = new THREE.PointLight(0xc89040, 1.2, 1.6, 1);
    rim.position.set(-0.3, 0.35, -1.0);
    this.rig.add(rim);
    // him, facing you
    const m = makeMinstrel(Math.floor(Math.random() * 1000));
    m.scale.setScalar(1.55);
    m.position.set(0, -0.36, -0.85);
    m.rotation.y = -Math.PI / 2 + 0.3;
    m.visible = false;
    this.rig.add(m);
    this.m = m;
    this.parts = m.userData;
    // touch: the bell (ring it: he stays), his face (a poke: he goes)
    const bellTarget = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), invisible());
    this.parts.bell.add(bellTarget);
    bellTarget.userData.entity = { name: 'bell', pickPriority: true, onTap: () => this.ring() };
    const faceTarget = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), invisible());
    this.parts.head.add(faceTarget);
    faceTarget.userData.entity = { name: 'minstrel', onTap: () => this.refuse() };
    this.bellTarget = bellTarget;
    this.faceTarget = faceTarget;
    sfx.hornHonk(0.6);
  }

  setPhase(p) {
    this.phase = p;
    this.t = 0;
  }

  say(lines, onDone) {
    this.box = new TextBox(this.overlay, lines, { hold: tuning.cutscene.lineHoldSec, onDone });
    this.lastLine = -1;
  }

  // ---------------------------------------------------------------- the answer

  /** A tap anywhere but the bell, while he waits: no. */
  onTapAt(ndc, hit) {
    if (this.phase !== 'choose' || this.t < 0.4) return false;
    if (hit?.entity) return false; // (the bell, or his face: theirs to hear)
    this.refuse();
    return true;
  }

  ring() {
    if (this.phase !== 'choose') return;
    this.stays = true;
    this.overlay.clear();
    this.pickables = [];
    this.ringing = 1;
    sfx.handbell(1);
    this.s.afterDelay?.(0.35, () => sfx.handbell(0.7));
    this.setPhase('yes');
  }

  refuse() {
    if (this.phase !== 'choose') return;
    this.stays = false;
    this.overlay.clear();
    this.pickables = [];
    this.jolt = 1;
    sfx.huff();
    this.setPhase('no');
  }

  leave() {
    this.setPhase('leave');
    this.overlay.clear();
  }

  // ---------------------------------------------------------------- per frame

  update(realDt, dt) {
    this.t += realDt;
    this.clock += realDt;
    this.box?.update(dt);
    if (this.box && this.box.index !== this.lastLine) {
      this.lastLine = this.box.index;
      this.talk = 1.2;
      sfx.chatter();
      // "I axe no hire. Musik is al my mede." and a big toothy grin
      if (this.phase === 'offer' && this.box.index === 2) this.grinFor = 2.5;
      // "Ryngeth a belle if I may dwelle." and out comes the bell
      if (this.phase === 'offer' && this.box.index === 3) this.parts.bell.visible = true;
    }
    if (this.box?.done) this.box = null;
    const t = this.t;
    const bd = this.backdrop.material;
    this.grinFor = Math.max(0, (this.grinFor ?? 0) - realDt);
    switch (this.phase) {
      case 'enter':
        bd.opacity = Math.min(1, t / 0.6);
        this.m.visible = t > 0.4;
        if (t > 1.6) {
          this.setPhase('offer');
          this.say(MINSTREL_OFFER, () => {
            this.setPhase('choose');
            this.pickables = [this.bellTarget, this.faceTarget];
            passiveLine(this.overlay, MINSTREL_OFFER[3]);
          });
        }
        break;
      case 'choose':
        // he waits, the bell held out, swaying, a little smile
        if (Math.random() < realDt * 0.3) sfx.handbell(0.15);
        break;
      case 'yes':
        if (t > 0.6 && !this.said) {
          this.said = true;
          this.grinFor = 3;
          this.say(MINSTREL_YES, () => this.leave());
          sfx.hornHonk(0.8);
        }
        break;
      case 'no':
        if (t > 0.3 && !this.said) {
          this.said = true;
          this.say(MINSTREL_NO, () => this.leave());
        }
        break;
      case 'leave':
        bd.opacity = Math.max(0, 1 - t / 0.8);
        this.m.visible = t < 0.35;
        if (t > 0.35 && this.blocking) {
          this.blocking = false;
          this.onDone?.(!!this.stays);
        }
        if (t > 0.9) this.dispose();
        break;
    }
    this.animate(realDt);
    this.lamp.intensity = 2.3 + 0.3 * Math.sin(this.clock * 2.1);
  }

  animate(dt) {
    const p = this.parts;
    const c = this.clock;
    const ph = this.phase;
    const ease = (cur, goal, k = 6) => cur + (goal - cur) * Math.min(1, dt * k);
    this.talk = Math.max(0, this.talk - dt);
    this.jolt = Math.max(0, this.jolt - dt * 1.5);
    this.ringing = Math.max(0, (this.ringing ?? 0) - dt * 2);
    // his face: grinning at "no hire" and when he's to stay; a scowl when refused
    const grinGoal = this.grinFor > 0 ? 1 : ph === 'choose' ? 0.25 : 0;
    const scowlGoal = ph === 'no' || (ph === 'leave' && this.stays === false) ? 1 : 0;
    this.grin = ease(this.grin, grinGoal, 8);
    this.scowl = ease(this.scowl, scowlGoal, 8);
    face(p, this.grin, this.scowl, dt);
    // talking: the lips flap
    if (this.talk > 0 && this.grin < 0.5) p.mouth.scale.y *= 1 + Math.abs(Math.sin(c * 14)) * 0.8;
    // a merry rocking from foot to foot; stiff with rage when refused
    const rock = ph === 'no' ? Math.sin(c * 40) * 0.03 * this.jolt : Math.sin(c * 2.6) * 0.08;
    p.body.rotation.x = ease(p.body.rotation.x, rock, 8);
    p.body.rotation.z = ease(p.body.rotation.z, ph === 'no' ? -0.15 : 0.05 + (this.grinFor > 0 ? 0.1 : 0));
    p.head.rotation.z = ease(p.head.rotation.z, ph === 'choose' ? 0.12 + Math.sin(c * 2) * 0.05 : ph === 'no' ? -0.2 : 0.05);
    p.head.rotation.x = ease(p.head.rotation.x, ph === 'choose' ? 0.2 : 0, 4);
    // the left hand: holding out the bell from the last line on (shaken when rung)
    const out = ['choose', 'yes'].includes(ph) || (ph === 'offer' && p.bell.visible) || (ph === 'leave' && this.stays) ? 1 : 0;
    this.offer = ease(this.offer, out, 4);
    const [left, right] = p.arms;
    // (held out in front of his chest, toward you, above the words)
    left.shoulder.rotation.z = ease(left.shoulder.rotation.z, 0.3 + 0.75 * this.offer + (ph === 'no' ? 0.6 : 0));
    left.shoulder.rotation.x = ease(left.shoulder.rotation.x, 0.55 * this.offer);
    left.elbow.rotation.z = ease(left.elbow.rotation.z, 0.2 + 0.9 * this.offer);
    p.bell.rotation.x = Math.sin(c * 30) * 0.4 * this.ringing;
    // the right at the horn; flung up, fist shaken, when refused
    right.shoulder.rotation.z = ease(right.shoulder.rotation.z, ph === 'no' ? 2.4 + Math.sin(c * 18) * 0.15 : 0.9);
    right.elbow.rotation.z = ease(right.elbow.rotation.z, ph === 'no' ? 0.4 : 1.4);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.blocking = false;
    this.rig.removeFromParent();
    if (this.s.visit === this) this.s.visit = null;
  }
}

// ------------------------------------------------------------------ staying: the musician

export class Minstrel {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.m = null;
    this.playing = 0; // real seconds left of the tune
    this.restIn = 0;
    this.tempo = tuning.minstrel.tempo;
    this.played = 0;
  }

  /** He comes and plants himself by the box. */
  join() {
    const s = this.s;
    const cfg = tuning.minstrel;
    const mesh = makeMinstrel(Math.floor(Math.random() * 1000));
    mesh.scale.setScalar(cfg.size);
    s.scene.add(mesh);
    const target = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, 0.18), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.set(0, 0.2, 0);
    mesh.add(target);
    // his post: by a front corner of the box, in the light
    const post = new THREE.Vector3((BOX.w / 2 + 0.2) * (Math.random() < 0.5 ? 1 : -1), 0, BOX.d / 2 + 0.2);
    const a = Math.atan2(post.z, post.x);
    const from = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(s.lightRadius + 0.5);
    const m = {
      name: 'minstrel',
      mesh,
      parts: { ...mesh.userData },
      pos: from,
      post,
      heading: 0,
      state: 'arrive', // arrive | rest | play
      t: 0,
      step: 0,
      bow: 0,
      pickPriority: true,
      onTap: () => {
        m.bow = 1;
        sfx.hornHonk(0.6);
      },
    };
    mesh.traverse((o) => (o.userData.entity = m));
    m.parts = { ...mesh.userData };
    s.pickables.push(mesh);
    this.m = m;
    this.restIn = cfg.firstPlaySec;
  }

  /** The beat of his tune, in eighths since he started it (or null, if he's not playing). */
  get beat() {
    if (this.playing <= 0) return null;
    return (this.s.time - this.startedAt) * this.tempo;
  }

  /** He strikes up the tune: each time a little faster (and back to slow once it's a gallop). */
  play() {
    const s = this.s;
    const cfg = tuning.minstrel;
    const m = this.m;
    const dur = sfx.tubaRiff(this.tempo, 1);
    this.playing = dur + 0.1;
    this.startedAt = s.time + 0.05;
    this.played++;
    m.state = 'play';
    // skeletons (and the naked folk) near him may be moved to dance
    // (even one clinging to the beest may let go of it to dance)
    for (const sk of s.horde?.list ?? []) {
      if (!['walk', 'grab'].includes(sk.state) || sk.carrying || sk.kind === 'banner') continue;
      if (sk.pos.distanceTo(m.pos) > cfg.danceRange) continue;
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

  /** A skeleton's part in it (from its walk, before everything else): dancing, or null. */
  drive(sk, dt) {
    if (!(sk.dancing > 0)) return null;
    sk.dancing -= dt;
    if (this.playing <= 0) sk.dancing = 0;
    // round and round, bobbing to the beat
    sk.heading += sk.danceSpin * dt * 2.2;
    return { speed: 0, mood: 'dance' };
  }

  update(dt, gameDt) {
    const s = this.s;
    const cfg = tuning.minstrel;
    const m = this.m;
    if (!m) return;
    m.t += dt;
    m.bow = Math.max(0, m.bow - dt * 1.5);
    let speed = 0;
    if (m.state === 'arrive') {
      const to = m.post.clone().sub(m.pos).setY(0);
      const d = to.length();
      speed = cfg.walkSpeed;
      if (d > 0.02) {
        m.heading = Math.atan2(-to.z, to.x);
        m.pos.addScaledVector(to.normalize(), Math.min(d, speed * dt));
      } else {
        m.state = 'rest';
        speed = 0;
      }
    } else {
      // turned to face the beest (or the middle of things)
      const b = s.beest;
      const look = (b?.pos ?? new THREE.Vector3()).clone().sub(m.pos);
      m.heading = Math.atan2(-look.z, look.x);
      if (this.playing > 0) {
        this.playing -= dt;
        if (this.playing <= 0) {
          m.state = 'rest';
          this.restIn = cfg.restSec * (0.7 + Math.random() * 0.6);
          this.tempo = this.tempo * cfg.speedUp > cfg.maxTempo ? cfg.tempo : this.tempo * cfg.speedUp;
        }
        // notes rising out of the horn's bell
        if (Math.random() < dt * 6) {
          const at = m.parts.flare.getWorldPosition(new THREE.Vector3());
          s.smoke.spawn({ pos: at, vel: new THREE.Vector3((Math.random() - 0.5) * 0.1, 0.18, (Math.random() - 0.5) * 0.1), life: 1.4, size: 0.012, grow: 0, colors: [new THREE.Color(0x2a1a0a), new THREE.Color(0x100a04)], opacity: 0.85 });
        }
      } else {
        this.restIn -= gameDt;
        if (this.restIn <= 0 && b && !['dead', 'taken'].includes(b.state)) this.play();
      }
    }
    m.pos.y = s.groundHeight(m.pos.x, m.pos.z);
    this.updateBeest(gameDt);
    this.pose(m, dt, speed);
  }

  /** The beest: kept near him while he plays, it learns to dance; once it can, it dances to him. */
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
    const near = b.pos.distanceTo(this.m.pos) < cfg.learnRange;
    if (near) b.danceSkill = Math.min(1, (b.danceSkill ?? 0) + cfg.learnPerSec * gameDt);
    b.temper = Math.max(-1, b.temper - cfg.calms * gameDt);
    const free = ['idle', 'wobble'].includes(b.state) && !b.hop && !b.eating && !(b.squat > 0) && !b.grabbedBy?.size;
    b.dancing = free && (b.danceSkill ?? 0) >= cfg.dancesFrom ? { beat, skill: b.danceSkill } : null;
    if (b.dancing) b.hopIn = Math.max(b.hopIn, 0.5); // (it stays put to dance)
  }

  pose(m, dt, speed) {
    const p = m.parts;
    const mesh = m.mesh;
    mesh.position.copy(m.pos);
    let turn = m.heading - mesh.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    mesh.rotation.y += turn * Math.min(1, dt * 4);
    m.step += dt * speed * 30;
    const beat = this.beat;
    const on = beat !== null ? Math.abs(Math.sin((beat * Math.PI) / 2)) : 0; // (a bounce every quarter)
    // waddling in; bouncing on the beat as he plays, cheeks puffed out
    p.body.position.y = 0.14 + 0.012 * on + (speed ? 0.008 * Math.abs(Math.sin(m.step)) : 0);
    p.body.rotation.x = speed ? Math.sin(m.step) * 0.12 : beat !== null ? Math.sin((beat * Math.PI) / 4) * 0.1 : Math.sin(m.t * 1.2) * 0.04;
    p.body.rotation.z = -0.25 * m.bow;
    for (const [i, leg] of p.legs.entries()) leg.rotation.z = speed ? Math.sin(m.step + i * Math.PI) * 0.4 : (i ? 1 : -1) * 0.1 * on;
    for (const cheek of p.cheeks) cheek.scale.setScalar(0.02 * (beat !== null ? 1.5 + 0.25 * on : 1));
    p.flare.rotation.x = -0.45 + (beat !== null ? 0.08 * on : 0);
    const [left, right] = p.arms;
    right.shoulder.rotation.z = 0.9;
    right.elbow.rotation.z = 1.4 + (beat !== null ? 0.15 * on : 0); // (fingering the valves)
    left.shoulder.rotation.z = beat !== null ? 0.5 + 0.2 * on : 0.3;
    left.elbow.rotation.z = 0.4;
    face(p, beat === null ? 0.2 : 0, 0, dt);
  }

  meters() {
    const m = this.m;
    const b = this.s.beest;
    if (!m) return this.s.minstrelAsked ? { minstrel: this.s.minstrelStays ? 'coming' : 'sent away' } : {};
    return {
      minstrel: `${m.state}${this.playing > 0 ? ` (tempo ${this.tempo.toFixed(1)})` : ` (next in ${Math.max(0, this.restIn).toFixed(0)}s)`}, ${this.played} played`,
      dancing: `beest skill ${(b?.danceSkill ?? 0).toFixed(2)}${b?.dancing ? ', dancing' : ''}; skeletons ${(this.s.horde?.list ?? []).filter((k) => k.dancing > 0).length}`,
    };
  }
}
