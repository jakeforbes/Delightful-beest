// Simple sprite particles for flames and smoke.

import * as THREE from 'three';

export class Particles {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.Texture} texture
   * @param {{ max?: number, additive?: boolean }} opts
   */
  constructor(scene, texture, { max = 80, additive = false } = {}) {
    this.pool = [];
    this.live = [];
    for (let i = 0; i < max; i++) {
      const mat = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        fog: true,
      });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      scene.add(s);
      this.pool.push(s);
    }
  }

  /**
   * @param {{ pos: THREE.Vector3, vel: THREE.Vector3, life: number, size: number, grow?: number,
   *           colors: THREE.Color[], opacity?: number, gravity?: number, floor?: number }} p
   */
  spawn(p) {
    const s = this.pool.pop();
    if (!s) return;
    s.visible = true;
    s.position.copy(p.pos);
    s.userData = { ...p, vel: p.vel.clone(), age: 0 };
    s.scale.setScalar(p.size);
    this.live.push(s);
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i];
      const d = s.userData;
      d.age += dt;
      const t = d.age / d.life;
      if (t >= 1) {
        s.visible = false;
        this.live.splice(i, 1);
        this.pool.push(s);
        continue;
      }
      if (d.gravity) d.vel.y -= d.gravity * dt;
      s.position.addScaledVector(d.vel, dt);
      if (d.floor !== undefined && s.position.y < d.floor) {
        s.position.y = d.floor;
        d.vel.set(0, 0, 0);
      }
      s.scale.setScalar(d.size * (1 + (d.grow ?? 0) * t));
      // colour runs through the list over the particle's life
      const c = d.colors;
      const f = t * (c.length - 1);
      const k = Math.min(c.length - 2, Math.floor(f));
      s.material.color.copy(c[k]).lerp(c[k + 1], f - k);
      s.material.opacity = (d.opacity ?? 1) * Math.sin(Math.PI * Math.min(1, t * 1.2));
    }
  }
}
