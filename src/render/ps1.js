// PS1-style rendering: a low internal resolution scaled up with nearest-neighbour
// filtering, vertices snapped to the pixel grid, affine (unperspective) texture
// mapping, and a final pass that cuts colour depth with ordered dithering.

import * as THREE from 'three';
import { tuning } from '../tuning.js';

// Shared by every PS1 material, so a resize updates them all.
const snapUniform = { value: new THREE.Vector2(200, 400) };

/**
 * Patch a built-in material (Lambert, Basic, Phong) for vertex snapping and
 * affine texture mapping. Returns the same material. `fine`: snap to a grid that many times
 * finer, for tiny things the full wobble would make jitter (the beest's eyes: render.faceSnap).
 */
export function ps1ify(material, { fine = 1 } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnap = fine === 1 ? snapUniform : { get value() { return snapUniform.value.clone().multiplyScalar(fine); } };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec2 uSnap;\nvarying float vAffW;',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          // Snap to the low-res pixel grid, which gives the PS1 wobble.
          vec4 p = gl_Position;
          p.xyz /= p.w;
          p.xy = floor(p.xy * uSnap * 0.5 + 0.5) / (uSnap * 0.5);
          p.xyz *= gl_Position.w;
          gl_Position = p;
        }
        vAffW = gl_Position.w;
        #ifdef USE_MAP
          // Undo perspective-correct interpolation (divided back out in the fragment shader).
          vMapUv *= gl_Position.w;
        #endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAffW;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv / vAffW );
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      );
  };
  material.customProgramCacheKey = () => (fine === 1 ? 'ps1' : `ps1-${fine}`);
  return material;
}

/** A Lambert material with PS1 treatment. */
export function ps1Lambert(params, opts) {
  return ps1ify(new THREE.MeshLambertMaterial({ flatShading: true, ...params }), opts);
}

/** A shiny material with PS1 treatment, for metal and wet things. */
export function ps1Phong(params) {
  return ps1ify(new THREE.MeshPhongMaterial({ flatShading: true, ...params }));
}

/** An unlit material with PS1 treatment. */
export function ps1Basic(params, opts) {
  return ps1ify(new THREE.MeshBasicMaterial(params), opts);
}

const postVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const postFragment = /* glsl */ `
  uniform sampler2D tScene;
  uniform float uLevels;
  uniform float uFade;
  uniform float uContrast;
  uniform float uSaturation;
  varying vec2 vUv;

  float bayer4(vec2 p) {
    ivec2 i = ivec2(mod(p, 4.0));
    int idx = i.x + i.y * 4;
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(m[idx]) + 0.5) / 16.0;
  }

  vec3 toSRGB(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }

  void main() {
    vec3 c = toSRGB(texture2D(tScene, vUv).rgb);
    // a little more punch: contrast round the mid-tones, and saturation
    c = (c - 0.45) * uContrast + 0.45;
    float grey = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(vec3(grey), c, uSaturation) * uFade;
    float d = bayer4(gl_FragCoord.xy) - 0.5;
    c += d / (uLevels - 1.0);
    c = floor(c * (uLevels - 1.0) + 0.5) / (uLevels - 1.0);
    gl_FragColor = vec4(c, 1.0);
  }
`;

export class PS1Renderer {
  constructor(canvas, stageEl) {
    this.canvas = canvas;
    this.stageEl = stageEl;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = true;

    this.target = new THREE.WebGLRenderTarget(4, 4, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    this.target.texture.colorSpace = THREE.SRGBColorSpace;

    this.postMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.target.texture },
        uLevels: { value: tuning.render.colorLevels },
        uFade: { value: 1 },
        uContrast: { value: tuning.render.contrast },
        uSaturation: { value: tuning.render.saturation },
      },
      vertexShader: postVertex,
      fragmentShader: postFragment,
      depthTest: false,
      depthWrite: false,
    });
    this.postScene = new THREE.Scene();
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial));
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.width = 0;
    this.height = 0;
    this.aspect = 0.5;
    this.detail = 1; // the internal resolution's scale (the wide yard view renders finer: setDetail)
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /** Fit a portrait-shaped stage to the window and size the low-res buffers. */
  resize() {
    const r = tuning.render;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const aspect = Math.min(r.maxAspect, Math.max(r.minAspect, winW / winH));
    let cssH = winH;
    let cssW = cssH * aspect;
    if (cssW > winW) {
      cssW = winW;
      cssH = cssW / aspect;
    }
    this.stageEl.style.width = `${Math.round(cssW)}px`;
    this.stageEl.style.height = `${Math.round(cssH)}px`;

    // (in steps, so it isn't remade every frame as the view moves)
    this.height = Math.round((r.internalHeight * this.detail) / r.detailStep) * r.detailStep;
    this.width = Math.round(this.height * aspect);
    this.aspect = this.width / this.height;
    this.renderer.setSize(this.width, this.height, false);
    this.target.setSize(this.width, this.height);
    snapUniform.value.set(this.width, this.height);
    this.onResize?.(this.aspect);
  }

  /**
   * Render finer (or back at the usual resolution): the wide yard view sets it, so that things
   * pulled back keep about the pixels they had close up.
   */
  setDetail(d) {
    const r = tuning.render;
    d = Math.max(1, Math.min(r.maxDetail, d));
    const h = Math.round((r.internalHeight * d) / r.detailStep) * r.detailStep;
    this.detail = d;
    if (h !== this.height) this.resize();
  }

  /** Overall brightness, 0–1, for fades. */
  set fade(v) {
    this.postMaterial.uniforms.uFade.value = v;
  }

  get fade() {
    return this.postMaterial.uniforms.uFade.value;
  }

  /**
   * Keep the number of lights the same, frame to frame: a torch, a glow, a brazier coming and
   * going changes it, and every lit material's shader is then rebuilt (a hitch, and things
   * blinking out while it's done). Spare lights, dark and far away, make up the difference; the
   * number only ever goes up (to the most seen at once).
   *
   * And never more than `render.pointLights` point lights at once (every lit pixel pays for each):
   * past that, only the nearest to where the view looks are drawn; the rest wait, on a layer the
   * camera doesn't see, till they're among the nearest again.
   */
  padLights(scene, camera, look) {
    if (this.spareScene !== scene) {
      this.spareScene = scene;
      this.spares = { point: [], spot: [] };
      this.most = { point: tuning.render.pointLights, spot: tuning.render.spotLights };
    }
    let spot = 0;
    const points = (this.points ??= []);
    points.length = 0;
    scene.traverseVisible((o) => {
      if (o.userData.spare) return;
      if (o.isPointLight) points.push(o);
      else if (o.isSpotLight) spot++;
    });
    const cap = tuning.render.pointLights;
    let point = points.length;
    this.rankIn = (this.rankIn ?? 0) - 1;
    if (point > cap && look && this.rankIn > 0) {
      // between rankings: as they were; one new since, drawn only if there's room
      let on = 0;
      for (const l of points) if (l.userData.budgetOn) on++;
      for (const l of points) {
        if (l.userData.budgetOn !== undefined) continue;
        l.userData.budgetOn = on < cap;
        if (l.userData.budgetOn) on++;
        l.layers.set(l.userData.budgetOn ? 0 : 31);
      }
      point = Math.min(on, cap);
    } else if (point > cap && look) {
      this.rankIn = 6; // (ranked every few frames: sorting them is the dearer part)
      // the nearest to where the view looks (for its reach), drawn; the rest held back
      const p = (this.lp ??= new THREE.Vector3());
      for (const l of points) {
        l.getWorldPosition(p);
        l.userData.budget = p.distanceTo(look) / Math.max(0.5, l.distance || 3) - (l.userData.budgetOn ? 0.15 : 0); // (a little stickiness: no flicker between two)
      }
      points.sort((a, b) => a.userData.budget - b.userData.budget);
      for (let i = 0; i < points.length; i++) {
        const on = i < cap;
        points[i].userData.budgetOn = on;
        points[i].layers.set(on ? 0 : 31);
      }
      point = cap;
    } else for (const l of points) if (l.userData.budgetOn === false) {
      l.userData.budgetOn = true;
      l.layers.set(0);
    }
    for (const [kind, n, make] of [
      ['point', point, () => new THREE.PointLight(0x000000, 0, 0.001)],
      ['spot', spot, () => new THREE.SpotLight(0x000000, 0, 0.001)],
    ]) {
      this.most[kind] = Math.max(this.most[kind], n);
      const list = this.spares[kind];
      while (list.length < this.most[kind]) {
        const l = make();
        l.userData.spare = true;
        l.position.set(0, -500, 0);
        scene.add(l);
        list.push(l);
      }
      for (let i = 0; i < list.length; i++) list[i].visible = i < this.most[kind] - n;
    }
  }

  render(scene, camera, look = null) {
    this.padLights(scene, camera, look);
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
