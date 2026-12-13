// Simple particles for flames and smoke: each kind drawn as one batch of points (one draw call,
// not one for each puff), each point a camera-facing square of the texture, sized in the world.

import * as THREE from 'three';

const VERT = `
attribute float psize;
attribute float alpha;
attribute vec3 pcolor;
uniform float uScale;
varying vec3 vColor;
varying float vAlpha;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = psize * uScale / max(0.001, -mvPosition.z);
  gl_Position = projectionMatrix * mvPosition;
  vColor = pcolor;
  vAlpha = alpha;
  #include <fog_vertex>
}`;

const FRAG = `
uniform sampler2D map;
varying vec3 vColor;
varying float vAlpha;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(map, vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y));
  gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
  if (gl_FragColor.a < 0.004) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

export class Particles {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.Texture} texture
   * @param {{ max?: number, additive?: boolean }} opts
   */
  constructor(scene, texture, { max = 80, additive = false } = {}) {
    this.max = max;
    this.additive = additive;
    this.live = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.alpha = new Float32Array(max);
    this.size = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('psize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: texture }, uScale: { value: 400 } }]),
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.material.uniforms.map.value = texture;
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    // just before it's drawn: the puffs written in, far ones first (so near ones draw over them)
    this.points.onBeforeRender = (renderer, sc, camera) => this.fill(renderer, camera);
    scene.add(this.points);
  }

  /**
   * @param {{ pos: THREE.Vector3, vel: THREE.Vector3, life: number, size: number, grow?: number,
   *           colors: THREE.Color[], opacity?: number, gravity?: number, floor?: number }} p
   */
  spawn(p) {
    if (this.live.length >= this.max) return;
    this.live.push({ ...p, pos: p.pos.clone(), vel: p.vel.clone(), age: 0, color: new THREE.Color(), alpha: 0, scale: p.size });
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const d = this.live[i];
      d.age += dt;
      const t = d.age / d.life;
      if (t >= 1) {
        this.live.splice(i, 1);
        continue;
      }
      if (d.gravity) d.vel.y -= d.gravity * dt;
      d.pos.addScaledVector(d.vel, dt);
      if (d.floor !== undefined && d.pos.y < d.floor) {
        d.pos.y = d.floor;
        d.vel.set(0, 0, 0);
      }
      d.scale = d.size * (1 + (d.grow ?? 0) * t);
      // colour runs through the list over the particle's life
      const c = d.colors;
      const f = t * (c.length - 1);
      const k = Math.min(c.length - 2, Math.floor(f));
      d.color.copy(c[k]).lerp(c[k + 1], f - k);
      d.alpha = (d.opacity ?? 1) * Math.sin(Math.PI * Math.min(1, t * 1.2));
    }
  }

  /** Into the buffers, sorted far to near (blended over each other as they should be). */
  fill(renderer, camera) {
    const list = this.live;
    if (!this.additive && list.length > 1) {
      const cp = camera.getWorldPosition(new THREE.Vector3());
      for (const d of list) d.depth = d.pos.distanceToSquared(cp);
      list.sort((a, b) => b.depth - a.depth);
    }
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      this.pos[i * 3] = d.pos.x;
      this.pos[i * 3 + 1] = d.pos.y;
      this.pos[i * 3 + 2] = d.pos.z;
      this.col[i * 3] = d.color.r;
      this.col[i * 3 + 1] = d.color.g;
      this.col[i * 3 + 2] = d.color.b;
      this.alpha[i] = d.alpha;
      this.size[i] = d.scale;
    }
    const g = this.points.geometry;
    for (const a of ['position', 'pcolor', 'alpha', 'psize']) g.attributes[a].needsUpdate = true;
    g.setDrawRange(0, list.length);
    // a world size, in the render target's pixels, at a distance of 1 (as a sprite of that size)
    const h = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    this.material.uniforms.uScale.value = h / (2 * Math.tan(((camera.fov ?? 50) * Math.PI) / 360));
  }
}
