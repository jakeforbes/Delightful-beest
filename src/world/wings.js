// The end of the world, the closing (5.9): Bosch, his last words said, closes the world up like
// the wings of his Garden of Earthly Delights: two great panels swing shut over the view, painted
// in greys as the outer wings are, with the globe of creation across them (a glass sphere, the flat
// disc of the world inside it under clouds, light falling on it from above). Tap the globe and it
// cracks, a little more each time; at the last it breaks, and its pieces fall away into the dark
// behind it; the panels go dark; black. (All painted here in code: original work after the
// painting, not a copy of it.)

import * as THREE from 'three';
import { tuning } from '../tuning.js';
import * as sfx from '../audio/sfx.js';

const W = 512;
const H = 1024;
const GLOBE = { x: 256, y: 450, r: 228 };

/** The closed wings, painted: in greys and grey-greens, the globe across the seam. `hole`: the globe's place left black. */
function paint(hole = false) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2e302a');
  bg.addColorStop(0.5, '#3c3e36');
  bg.addColorStop(1, '#24261f');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // the frames, and the seam where the wings meet
  g.strokeStyle = '#16170f';
  g.lineWidth = 18;
  g.strokeRect(9, 9, W - 18, H - 18);
  g.fillStyle = '#121309';
  g.fillRect(W / 2 - 3, 0, 6, H);
  // the words at their heads (Psalm 33:9 in the Vulgate, as on the painting)
  g.fillStyle = '#9a9c8c';
  g.font = 'italic 17px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('Ipse dixit,', W * 0.25, 70);
  g.fillText('et facta sunt.', W * 0.25, 92);
  g.fillText('Ipse mandavit,', W * 0.75, 70);
  g.fillText('et creata sunt.', W * 0.75, 92);
  // a small figure throned in the clouds at the top left, looking on
  g.fillStyle = '#8a8c7c';
  g.beginPath();
  g.ellipse(70, 150, 12, 18, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(70, 126, 7, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(150,152,138,0.5)';
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.ellipse(55 + i * 12, 172, 18, 8, 0, 0, Math.PI * 2);
    g.fill();
  }
  const { x, y, r } = GLOBE;
  if (hole) {
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    return c;
  }
  // the globe: inside it, a dim sky
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  const sky = g.createLinearGradient(0, y - r, 0, y + r);
  sky.addColorStop(0, '#6a6e62');
  sky.addColorStop(0.5, '#808478');
  sky.addColorStop(1, '#3e4238');
  g.fillStyle = sky;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  // light falling in from above, in rays
  g.strokeStyle = 'rgba(210,214,196,0.12)';
  g.lineWidth = 14;
  for (let i = 0; i < 7; i++) {
    g.beginPath();
    g.moveTo(x - r * 0.9 + i * 30, y - r);
    g.lineTo(x - r * 0.4 + i * 55, y + r * 0.1);
    g.stroke();
  }
  // clouds
  g.fillStyle = 'rgba(176,180,164,0.55)';
  for (let i = 0; i < 16; i++) {
    const cx = x - r + Math.random() * r * 2;
    const cy = y - r * 0.85 + Math.random() * r * 0.6;
    g.beginPath();
    g.ellipse(cx, cy, 20 + Math.random() * 36, 7 + Math.random() * 8, 0, 0, Math.PI * 2);
    g.fill();
  }
  // the disc of the world, seen edge-on: the land and its waters, the first green coming up
  const dy = y + r * 0.12;
  g.fillStyle = '#2e3229';
  g.beginPath();
  g.ellipse(x, dy + 30, r * 0.98, 70, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4c5244';
  g.beginPath();
  g.ellipse(x, dy, r * 0.97, 58, 0, 0, Math.PI * 2);
  g.fill();
  // waters on it
  g.fillStyle = '#7c8478';
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.ellipse(x - r * 0.7 + Math.random() * r * 1.4, dy - 10 + Math.random() * 30, 20 + Math.random() * 40, 5 + Math.random() * 6, 0, 0, Math.PI * 2);
    g.fill();
  }
  // hills and the first plants, strange, along its rim
  g.fillStyle = '#3a4034';
  for (let i = 0; i < 26; i++) {
    const px = x - r * 0.9 + (i / 25) * r * 1.8 + (Math.random() - 0.5) * 10;
    const top = dy - 40 - Math.random() * 40;
    if (i % 3 === 0) {
      g.beginPath();
      g.moveTo(px - 14, dy - 20);
      g.lineTo(px, top);
      g.lineTo(px + 14, dy - 20);
      g.fill();
    } else {
      g.fillRect(px - 2, top + 10, 4, dy - 20 - top - 10);
      g.beginPath();
      g.arc(px, top + 8, 7 + Math.random() * 5, 0, Math.PI * 2);
      g.fill();
    }
  }
  // the dark waters below the disc
  g.fillStyle = 'rgba(30,34,28,0.8)';
  g.fillRect(x - r, dy + 60, r * 2, r);
  g.restore();
  // the glass: its rim, its sheen
  g.strokeStyle = 'rgba(200,204,190,0.55)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(240,242,232,0.3)';
  g.lineWidth = 14;
  g.beginPath();
  g.arc(x, y, r - 18, Math.PI * 1.05, Math.PI * 1.45);
  g.stroke();
  g.fillStyle = 'rgba(255,255,250,0.35)';
  g.beginPath();
  g.ellipse(x - r * 0.45, y - r * 0.55, 22, 10, -0.7, 0, Math.PI * 2);
  g.fill();
  return c;
}

export class Wings {
  /**
   * @param {import('./session.js').Session} s
   * @param {() => void} onDone  black: the globe broken and fallen away
   */
  constructor(s, onDone) {
    this.s = s;
    this.onDone = onDone;
    this.blocking = true;
    this.ownCamera = true;
    this.pickables = [];
    this.t = 0;
    this.phase = 'close';
    this.taps = 0;
    const cam = s.camera;
    this.rig = new THREE.Group();
    cam.add(this.rig);
    if (!cam.parent) s.scene.add(cam);
    const d = 0.5;
    this.d = d;
    const halfH = d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.06;
    const halfW = halfH * cam.aspect * 1.02;
    this.size = { halfW, halfH };
    // the painting, and the same with the globe's place black (when it's broken away)
    const canvas = paint(false);
    this.tex = new THREE.CanvasTexture(canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.holeTex = new THREE.CanvasTexture(paint(true));
    this.holeTex.colorSpace = THREE.SRGBColorSpace;
    this.mats = [];
    this.panels = [-1, 1].map((sd) => {
      const pivot = new THREE.Group();
      pivot.position.set(sd * halfW, 0, -d);
      this.rig.add(pivot);
      const geo = new THREE.PlaneGeometry(halfW, halfH * 2);
      // (each wing shows its own half of the painting)
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, sd < 0 ? uv.getX(i) * 0.5 : 0.5 + uv.getX(i) * 0.5);
      const mat = new THREE.MeshBasicMaterial({ map: this.tex, side: THREE.DoubleSide, depthTest: false, fog: false });
      this.mats.push(mat);
      const panel = new THREE.Mesh(geo, mat);
      panel.position.x = -sd * halfW / 2;
      panel.renderOrder = 20;
      pivot.add(panel);
      pivot.rotation.y = -sd * Math.PI / 2; // (open: edge on, swung back out of the world's sides)
      return pivot;
    });
    // the globe's place: where taps land, and where the cracks are drawn
    const px = (u) => (u / W - 0.5) * halfW * 2;
    const py = (v) => (0.5 - v / H) * halfH * 2;
    this.globe = { cx: px(GLOBE.x), cy: py(GLOBE.y), r: (GLOBE.r / W) * halfW * 2 };
    const crackCanvas = document.createElement('canvas');
    crackCanvas.width = crackCanvas.height = 512;
    this.crackCanvas = crackCanvas;
    this.crackTex = new THREE.CanvasTexture(crackCanvas);
    const R = this.globe.r;
    this.crackPlane = new THREE.Mesh(new THREE.PlaneGeometry(R * 2, R * 2), new THREE.MeshBasicMaterial({ map: this.crackTex, transparent: true, depthTest: false, fog: false }));
    this.crackPlane.position.set(this.globe.cx, this.globe.cy, -d + 0.002);
    this.crackPlane.renderOrder = 21;
    this.crackPlane.visible = false;
    this.rig.add(this.crackPlane);
    const target = new THREE.Mesh(new THREE.CircleGeometry(R, 16), new THREE.MeshBasicMaterial({ visible: false }));
    target.position.copy(this.crackPlane.position);
    this.rig.add(target);
    target.userData.entity = { name: 'globe', onTap: (e) => this.tap(e) };
    this.target = target;
    sfx.creak(1);
  }

  /** A tap on the globe: it cracks from there, more each time; at the last, it breaks. */
  tap(e) {
    if (this.phase !== 'globe') return;
    this.taps++;
    const R = this.globe.r;
    // where on it (as a point on the crack canvas)
    let hx = 256;
    let hy = 256;
    if (e?.point) {
      const local = this.rig.worldToLocal(e.point.clone());
      hx = 256 + ((local.x - this.globe.cx) / R) * 256;
      hy = 256 - ((local.y - this.globe.cy) / R) * 256;
    }
    const g = this.crackCanvas.getContext('2d');
    g.strokeStyle = 'rgba(20,20,16,0.95)';
    g.lineCap = 'round';
    const branch = (x, y, a, len, w, depth) => {
      if (depth > 3 || len < 8) return;
      let px = x;
      let py = y;
      const steps = 4 + Math.floor(Math.random() * 4);
      for (let i = 0; i < steps; i++) {
        a += (Math.random() - 0.5) * 0.7;
        const nx = px + Math.cos(a) * (len / steps);
        const ny = py + Math.sin(a) * (len / steps);
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(nx, ny);
        g.stroke();
        // a pale edge beside the dark line: light catching the broken glass
        g.strokeStyle = 'rgba(230,232,220,0.5)';
        g.lineWidth = Math.max(0.6, w * 0.4);
        g.beginPath();
        g.moveTo(px + 1.5, py + 1.5);
        g.lineTo(nx + 1.5, ny + 1.5);
        g.stroke();
        g.strokeStyle = 'rgba(20,20,16,0.95)';
        if (Math.random() < 0.35) branch(nx, ny, a + (Math.random() < 0.5 ? 0.9 : -0.9), len * 0.5, w * 0.7, depth + 1);
        px = nx;
        py = ny;
      }
    };
    const n = 3 + this.taps;
    for (let i = 0; i < n; i++) branch(hx, hy, Math.random() * Math.PI * 2, 60 + this.taps * 18, 3, 0);
    this.crackTex.needsUpdate = true;
    this.crackPlane.visible = true;
    sfx.crack(0.5 + 0.05 * this.taps);
    sfx.tink(0.6);
    sfx.buzz(15);
    this.shiver = 1;
    if (this.taps >= tuning.doom.tapsToBreak) this.shatter();
  }

  /** Broken: its pieces fall away into the dark behind it. */
  shatter() {
    this.phase = 'fall';
    this.t = 0;
    this.pickables = [];
    sfx.crack(1.4);
    sfx.splinter();
    this.s.afterDelay?.(0.2, () => sfx.tink(1));
    this.s.afterDelay?.(0.5, () => sfx.abyssFall?.());
    // the globe's place goes black on the wings
    for (const m of this.mats) m.map = this.holeTex;
    for (const m of this.mats) m.needsUpdate = true;
    this.crackPlane.visible = false;
    // the pieces: a disc cut into shards (rings by sectors, jittered), each with its own bit of
    // the painting and the cracks
    const R = this.globe.r;
    const { halfW, halfH } = this.size;
    const toUV = (x, y) => new THREE.Vector2((x / (halfW * 2)) + 0.5, (y / (halfH * 2)) + 0.5);
    this.shards = [];
    const rings = [0, 0.45, 0.8, 1.0];
    const sectors = 9;
    const jitter = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
    const angles = Array.from({ length: sectors + 1 }, (_, i) => (i / sectors) * Math.PI * 2 + (i % sectors ? (Math.random() - 0.5) * 0.3 : 0));
    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let si = 0; si < sectors; si++) {
        const r0 = rings[ri] * R;
        const r1 = rings[ri + 1] * R;
        const a0 = angles[si];
        const a1 = angles[si + 1];
        const pts = r0 > 0 ? [jitter(r0, a0), jitter(r1, a0), jitter(r1, (a0 + a1) / 2), jitter(r1, a1), jitter(r0, a1)] : [[0, 0], jitter(r1, a0), jitter(r1, (a0 + a1) / 2), jitter(r1, a1)];
        const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
        const geo = new THREE.ShapeGeometry(shape);
        const uv = geo.attributes.uv;
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const t = toUV(this.globe.cx + pos.getX(i), this.globe.cy + pos.getY(i));
          uv.setXY(i, t.x, t.y);
        }
        const mid = pts.reduce((m, [x, y]) => m.add(new THREE.Vector2(x, y)), new THREE.Vector2()).multiplyScalar(1 / pts.length);
        geo.translate(-mid.x, -mid.y, 0);
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, fog: false, side: THREE.DoubleSide }));
        mesh.position.set(this.globe.cx + mid.x, this.globe.cy + mid.y, -this.d + 0.003);
        mesh.renderOrder = 22;
        this.rig.add(mesh);
        // (the cracks drawn over it, on a twin piece)
        const crackGeo = geo.clone();
        const cuv = crackGeo.attributes.uv;
        const cpos = crackGeo.attributes.position;
        for (let i = 0; i < cpos.count; i++) cuv.setXY(i, (cpos.getX(i) + mid.x) / (2 * R) + 0.5, (cpos.getY(i) + mid.y) / (2 * R) + 0.5);
        const crack = new THREE.Mesh(crackGeo, new THREE.MeshBasicMaterial({ map: this.crackTex, transparent: true, depthTest: false, fog: false, side: THREE.DoubleSide }));
        crack.renderOrder = 23;
        mesh.add(crack);
        this.shards.push({
          mesh,
          vel: new THREE.Vector3(mid.x * 0.6, mid.y * 0.6 - 0.02, -0.05 - Math.random() * 0.15),
          spin: new THREE.Vector3((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2),
          delay: (1 - Math.hypot(mid.x, mid.y) / R) * 0.5 + Math.random() * 0.3,
        });
      }
    }
  }

  onTapAt() {
    return false;
  }

  update(realDt) {
    this.t += realDt;
    const cfg = tuning.doom;
    if (this.phase === 'close') {
      // the wings swing shut
      const k = Math.min(1, this.t / cfg.wingsCloseSec);
      const e = 1 - Math.pow(1 - k, 3);
      this.panels.forEach((p, i) => (p.rotation.y = (i ? -1 : 1) * (Math.PI / 2) * (1 - e)));
      if (k >= 1) {
        this.phase = 'globe';
        this.pickables = [this.target];
        sfx.thud(1.2);
        sfx.knock(0.6);
      }
    } else if (this.phase === 'globe') {
      // a shiver through it when struck
      this.shiver = Math.max(0, (this.shiver ?? 0) - realDt * 4);
      this.crackPlane.position.x = this.globe.cx + (this.shiver ?? 0) * 0.002 * Math.sin(this.t * 90);
    } else if (this.phase === 'fall') {
      for (const sh of this.shards) {
        if (this.t < sh.delay) continue;
        const dt = realDt;
        sh.vel.y -= 0.12 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += sh.spin.x * dt;
        sh.mesh.rotation.y += sh.spin.y * dt;
        sh.mesh.rotation.z += sh.spin.z * dt;
        const fade = Math.max(0, 1 - (this.t - sh.delay) / 2.5);
        sh.mesh.material.opacity = fade;
        sh.mesh.children[0].material.opacity = fade;
        sh.mesh.scale.setScalar(Math.max(0.05, fade));
      }
      // then the wings go dark
      const dark = Math.max(0, Math.min(1, (this.t - 2.5) / cfg.toBlackSec));
      for (const m of this.mats) m.color.setScalar(1 - dark);
      if (dark >= 1 && !this.ended) {
        this.ended = true;
        this.onDone?.();
      }
    }
  }

  dispose() {
    this.rig.removeFromParent();
    if (this.s.visit === this) this.s.visit = null;
  }
}
