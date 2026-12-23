// What the evolved forms do: the clockwork's turning key and gears, the second forms' living
// parts (flames, frost, wings, spores, pipes, flies), and how a second-evolution beest fights
// the skeletons. See 5.7 in docs/design.md.

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { poseFeatherWing } from './models.js';

/** Every frame: the moving parts of its evolved forms. dt real time. */
export function animateForms(s, b, dt) {
  const e1 = b.evolved;
  const e2 = b.evolved2;
  const t = b.t;
  const alive = b.state !== 'dead';
  // clockwork: the key turns as it goes, the cogs in its sides turn, and it ticks
  if (e1?.key && alive) {
    e1.key.rotation.y += dt * 2.5;
    for (const [i, cog] of e1.cogs.entries()) cog.rotation.y += dt * (i ? -3 : 3);
    b.tickIn = (b.tickIn ?? 0) - dt;
    if (b.tickIn <= 0) {
      b.tickIn = 0.5;
      sfx.tick?.();
    }
  }
  // feathered wings (the first evolution's, if it kept them): spread as it leaps
  if (e1?.wings && !e2?.wings && alive) {
    const goal = b.hop ? 0.55 + 0.45 * Math.abs(Math.sin(t * 18)) : 0;
    for (const w of e1.wings) poseFeatherWing(w, w.userData.spread + (goal - w.userData.spread) * Math.min(1, dt * 12));
  }
  if (!e2 || !alive) return;
  if (e2.flames) {
    for (const [i, fl] of e2.flames.entries()) {
      const flick = 0.85 + 0.2 * Math.sin(t * 13 + i * 2) * Math.sin(t * 5 + i);
      fl.scale.y = fl.scale.x * flick;
    }
    if (Math.random() < dt * 3) b.puff?.('ember');
  }
  if (e2.frost && Math.random() < dt * 0.8) b.puff?.('frost');
  if (e2.spores && Math.random() < dt * 1.2) b.puff?.('spore');
  if (e2.stink && Math.random() < dt * 1.5) b.puff?.('stink');
  if (e2.orbiters) {
    e2.orbiters.forEach((f, i) => {
      const a = t * (2.2 + i * 0.4) + (i * Math.PI * 2) / 3;
      f.position.set(Math.cos(a) * 0.12, 0.17 + Math.sin(t * 3 + i) * 0.03, Math.sin(a) * 0.12);
      for (const [k, w] of f.userData.wings.entries()) w.rotation.y = Math.sin(t * 90 + k) * 0.8;
    });
  }
  if (e2.gears) {
    for (const [i, g] of e2.gears.entries()) g.rotation.y += dt * (i % 2 ? -2.5 : 2) * (i === 0 ? 0.6 : 1);
    b.tickIn = (b.tickIn ?? 0) - dt;
    if (b.tickIn <= 0) {
      b.tickIn = 0.4;
      sfx.tick?.();
    }
  }
  if (e2.wings) {
    // spread and beating while it's in the air, folded otherwise
    const goal = b.hop ? 0.55 + 0.45 * Math.abs(Math.sin(t * 18)) : b.lookAt > 0.5 ? 0.15 : 0;
    for (const w of e2.wings) poseFeatherWing(w, w.userData.spread + (goal - w.userData.spread) * Math.min(1, dt * 12));
  }
  if (e2.pipes && b.singing > 0) {
    for (const [i, p] of e2.pipes.entries()) p.scale.y = 1 + 0.08 * Math.sin(t * 30 + i);
  }
}

/** Every frame: a second-evolution beest strikes at skeletons that come within its reach. dt game time. */
export function fightBack(s, b, dt) {
  const e2 = b.evolved2;
  if (!e2 || !s.horde || s.peace > 0) return; // (not in the church bell's peace)
  if (!['idle', 'wobble', 'fallen'].includes(b.state) || b.eating || b.tongue) return;
  b.fightIn = (b.fightIn ?? 0) - dt;
  if (b.fightIn > 0) return;
  const kind = e2.fights;
  let target = null;
  let best = tuning.fight.reach[kind];
  for (const sk of s.horde.list) {
    if (['held', 'thrown', 'charmed'].includes(sk.state)) continue;
    if (sk.provision && !b.grabbedBy.has(sk)) continue; // (not one bringing it food: provision.js)
    let d = Math.hypot(sk.pos.x - b.pos.x, sk.pos.z - b.pos.z);
    if (b.grabbedBy.has(sk)) d *= 0.5; // one holding on to it, first
    if (d < best) {
      best = d;
      target = sk;
    }
  }
  // a hound of Hell that has turned on it, too
  for (const h of s.hounds?.hostile() ?? []) {
    const d = Math.hypot(h.pos.x - b.pos.x, h.pos.z - b.pos.z);
    if (d < best) {
      best = d;
      target = h;
    }
  }
  if (!target) return;
  // a content beest is slow to strike; a cross one quick
  b.fightIn = tuning.fight.everySec * (b.temper < 0 ? 1 - b.temper : 1 - 0.4 * b.temper);
  const to = target.pos.clone().sub(b.pos);
  b.heading = Math.atan2(-to.z, to.x);
  const dmg = tuning.fight.damage;
  // (the hounds take blows, throws and songs just as the skeletons do)
  const horde = target.isHound ? s.hounds : s.horde;
  const chest = () => target.pos.clone().add(new THREE.Vector3(0, 0.18, 0));
  switch (kind) {
    case 'burn': {
      // a gout of flame from its mouth
      const from = b.mouth();
      const dir = chest().sub(from);
      for (let i = 0; i < 26; i++) {
        s.afterDelay(i * 0.012, () =>
          s.flames.spawn({
            pos: from.clone(),
            vel: dir.clone().multiplyScalar(2.2 + Math.random()).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, Math.random() * 0.15, (Math.random() - 0.5) * 0.2)),
            life: 0.4,
            size: 0.05 + Math.random() * 0.05,
            grow: 0.5,
            colors: [new THREE.Color(0xfff0b0), new THREE.Color(0xff8020), new THREE.Color(0x601000)],
          }),
        );
      }
      b.burp = 1;
      sfx.flameBreath?.();
      s.afterDelay(0.3, () => {
        horde.hurt(target, dmg.burn, { charred: true });
        if (Math.random() < 0.3) s.fire.spark(target.pos.clone()); // it may set the straw alight
      });
      break;
    }
    case 'peck': {
      b.peck = 1;
      b.jerk = 0.6;
      b.snapJaw = 1;
      sfx.snap();
      sfx.clatter(0.8);
      horde.hurt(target, dmg.peck, { frozen: e2.path === 'ice' });
      if (e2.path === 'ice') {
        sfx.crack(0.4);
        b.puff?.('frost');
      }
      break;
    }
    case 'tongue': {
      b.shootTongue({
        at: chest,
        flick: true,
        onHit: () => {
          sfx.clatter(1);
          horde.hurt(target, dmg.tongue);
        },
      });
      break;
    }
    case 'grab': {
      // seized in its beak, shaken, and flung away
      b.peck = 1;
      b.jerk = 1;
      sfx.squawk(1);
      horde.fling(target, b.pos);
      break;
    }
    case 'charm': {
      // it sings, and the skeletons near it stop, sway, and wander off
      if (b.traits.choir) sfx.choir(2);
      else sfx.warble(true);
      b.singing = 2;
      b.lookAt = 2;
      for (const sk of [...s.horde.list]) {
        if (Math.hypot(sk.pos.x - b.pos.x, sk.pos.z - b.pos.z) < tuning.fight.reach.charm) s.horde.charm(sk);
      }
      for (const h of [...(s.hounds?.list ?? [])]) {
        if (Math.hypot(h.pos.x - b.pos.x, h.pos.z - b.pos.z) < tuning.fight.reach.charm) s.hounds.charm(h);
      }
      s.song?.sparkle(10);
      break;
    }
    default:
      break;
  }
}
