// The purse: the player's gold, counted in the top right corner (a gold coin, turning, and how
// many). See 5.5 (gold) in docs/design.md.
//
// Touch the coin there and drag, and one coin comes out into the world under the finger, carried:
// a little loose thing like any other, to be set down, dropped down a hole, and tapped to put back
// in the purse. Looking down a hole (src/world/belfry.js), a coin dragged out goes down it.

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';
import { makeCoin } from './models.js';
import { groups, G_LOOSE, G_WORLD, G_GROUND } from './groups.js';

const Z = -0.12; // in front of the camera (m), as the bag is
const ON_TOP = 100;

export class Purse {
  /** @param {import('./session.js').Session} session */
  constructor(session) {
    this.s = session;
    this.shown = 0; // 0 hidden … 1 up in the corner
    this.bounce = 0;
    this.out = null; // the coin dragged out of it, carried in the world
    this.peerCoin = null; // looking down a hole: the coin dragged out, on the screen
    const cam = session.camera;
    if (!cam.parent) session.scene.add(cam);
    this.rig = new THREE.Group();
    cam.add(this.rig);
    this.coin = makeCoin(7);
    this.coin.userData.glint.visible = false;
    this.rig.add(this.coin);
    this.coin.traverse((o) => (o.renderOrder = ON_TOP));
    const target = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    this.coin.add(target);
    this.ent = {
      name: 'purse',
      pickPriority: true,
      onTap: () => {
        this.bounce = 1;
        sfx.clink();
      },
      onDragStart: (e) => this.dragOut(e),
      onDragMove: (e) => this.dragMove(e),
      onDragEnd: (e) => this.dragEnd(e),
    };
    this.coin.traverse((o) => (o.userData.entity = this.ent));
    this.lamp = new THREE.PointLight(0xffe0a0, 0, 0.12, 1); // (its own light, so it shines in the dark)
    this.rig.add(this.lamp);
    // how many, beside it
    this.label = document.createElement('div');
    this.label.className = 'purse-count';
    document.getElementById('stage')?.appendChild(this.label);
    this.shownCount = -1;
  }

  get count() {
    return this.s.purse ?? 0;
  }

  /** A coin's come in (found, earned): the counter jumps. */
  bump() {
    this.bounce = 1;
  }

  pickables() {
    return this.shown > 0.6 && this.count > 0 ? [this.coin] : [];
  }

  /** Dragged out: a coin in the world, in the finger (or, looking down a hole, on the screen). */
  dragOut(e) {
    const s = this.s;
    if (this.count <= 0) return;
    if (s.bag?.peering) {
      // looking down a hole: a coin on the screen, after the finger, to drop in
      const holder = makeCoin(Math.floor(Math.random() * 1000));
      holder.userData.glint.visible = false;
      holder.traverse((o) => (o.renderOrder = ON_TOP));
      this.rig.add(holder);
      this.peerCoin = { kind: 'coin', holder, ent: null };
      sfx.tink(0.3);
      return this.dragMove(e);
    }
    const at = s.groundPoint(e.ndc, 0) ?? new THREE.Vector3(0, 0, 0.6);
    const b = s.light.bounds;
    at.x = Math.max(b.xMin + 0.1, Math.min(b.xMax - 0.1, at.x));
    at.z = Math.max(b.zMin + 0.1, Math.min(b.zMax - 0.1, at.z));
    at.y = s.groundHeight(at.x, at.z) + 0.12;
    s.purse = this.count - 1;
    this.bounce = 1;
    sfx.clink();
    const coin = this.drop(at);
    this.out = coin;
    coin.onDragStart(e);
  }

  dragMove(e) {
    if (this.out) return this.out.onDragMove?.(e);
    if (!this.peerCoin) return;
    // in the rig's own plane: a rig unit is half the screen's height
    this.peerCoin.holder.position.set(e.ndc.x * this.s.camera.aspect, e.ndc.y, 0.05);
  }

  dragEnd(e) {
    if (this.out) {
      const c = this.out;
      this.out = null;
      return c.onDragEnd?.(e);
    }
    const pc = this.peerCoin;
    if (!pc) return;
    this.peerCoin = null;
    // over the hole's mouth: down it goes, out of the purse
    if (this.s.bag?.peering?.drop(pc, e.ndc)) {
      this.s.purse = Math.max(0, this.count - 1);
      this.bump();
      return;
    }
    pc.holder.removeFromParent(); // (back into the purse)
    sfx.tink(0.2);
  }

  /** A gold coin, loose in the world at `at`: carried, set down, dropped down a hole; tapped, back into the purse. */
  drop(at) {
    const s = this.s;
    const mesh = makeCoin(Math.floor(Math.random() * 1000));
    mesh.userData.glint.visible = false;
    mesh.position.copy(at);
    s.scene.add(mesh);
    const body = s.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setLinearDamping(0.6).setAngularDamping(1));
    s.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.0015, 0.016).setDensity(900).setFriction(0.9).setRestitution(0.3).setCollisionGroups(groups(G_LOOSE, G_WORLD | G_GROUND | G_LOOSE)),
      body,
    );
    const target = new THREE.Mesh(new THREE.SphereGeometry(tuning.purse.tapRadius, 6, 4), new THREE.MeshBasicMaterial({ visible: false }));
    mesh.add(target);
    const coin = {
      name: 'gold coin',
      kind: 'coin',
      body,
      mesh,
      pickPriority: true,
      onTap: () => this.pocket(coin),
      onPick: () => sfx.clink(),
    };
    s.holdable(coin, 0.12);
    mesh.traverse((o) => (o.userData.entity = coin));
    s.pickables.push(mesh);
    s.synced.push({ body, object: mesh });
    return coin;
  }

  /** Tapped: it flips up, glinting, and back into the purse. */
  pocket(coin) {
    const s = this.s;
    if (coin.gone || coin.held) return;
    const mesh = coin.mesh;
    s.removeLoose(coin);
    s.scene.add(mesh);
    s.purse = this.count + 1;
    this.bump();
    sfx.clink();
    sfx.chime(0.4);
    const y0 = mesh.position.y;
    let t = 0;
    s.animations.push((dt) => {
      t = Math.min(1, t + dt / 0.5);
      mesh.position.y = y0 + Math.sin(Math.PI * t) * 0.1;
      mesh.rotation.x += dt * 25;
      mesh.scale.setScalar(Math.max(0.001, 1 - 0.8 * t * t));
      if (t < 1) return true;
      mesh.removeFromParent();
      return false;
    });
  }

  /** realDt: it moves in real time. */
  update(dt) {
    const s = this.s;
    const cam = s.camera;
    // (put away in the merchant's, the minstrel's, the fruit merchant's and the skins' close-ups)
    const away = (s.visit?.blocking && !s.bag?.peering) || s.noBag; // (noBag: the rebirth, 5.9)
    const want = !away && (this.count > 0 || this.out || this.peerCoin) ? 1 : 0;
    this.shown += (want - this.shown) * Math.min(1, dt * 6);
    this.rig.visible = this.shown > 0.02;
    this.label.style.opacity = String(Math.max(0, (this.shown - 0.3) / 0.7));
    if (this.count !== this.shownCount) {
      this.shownCount = this.count;
      this.label.textContent = `×${this.count}`;
    }
    if (!this.rig.visible) return;
    const halfH = Math.tan(((cam.fov / 2) * Math.PI) / 180) * -Z;
    this.rig.position.set(0, 0, Z);
    this.rig.scale.setScalar(halfH);
    const cfg = tuning.purse;
    const px = cam.aspect - cfg.fromRight;
    const py = 1 - cfg.fromTop + (1 - this.shown) * 0.5; // (a rig unit is half the screen)
    this.bounce = Math.max(0, this.bounce - dt * 3);
    this.coin.position.set(px, py, 0);
    this.coin.scale.setScalar(cfg.size * (1 + 0.25 * Math.sin(this.bounce * Math.PI)));
    this.coin.rotation.set(1.25, (this.coin.rotation.y + dt * 1.2) % (Math.PI * 2), 0); // (face on, turning)
    this.lamp.position.set(px - 0.15, py + 0.1, 0.4);
    this.lamp.intensity = 1.2 * this.shown;
    // the count, to the left of it
    const el = this.label.parentElement;
    if (el) {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const x = ((px - 0.016 * cfg.size * 1.35 + cam.aspect) / (2 * cam.aspect)) * w; // (just left of the coin's rim)
      const y = ((1 - py) / 2) * h;
      this.label.style.right = `${w - x}px`;
      this.label.style.top = `${y}px`;
    }
  }

  dispose() {
    this.label.remove();
  }
}
