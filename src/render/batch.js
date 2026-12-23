// Fewer draw calls (a phone's GPU pays for each): a creature, a tree, an altar is built of many
// little meshes, and a busy world draws a thousand of them. Siblings that share a material are
// drawn as one: their geometries merged (each in its place) into a single mesh beside them.
//
// Nothing that moves is lost: the originals stay where they were, only hidden from the camera
// (layer HIDDEN), and are watched. The moment game code moves one, hides it, swaps its material
// or takes it away, the merge is undone and the originals are drawn again as they were.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const HIDDEN = 31; // a layer the camera never draws (raycasters, on layer 0, don't see it either)

/** A mesh's transform and state, to notice any change to it. */
function stamp(m) {
  m.updateMatrix();
  return { parent: m.parent, visible: m.visible, material: m.material, e: Float64Array.from(m.matrix.elements) };
}

/** Is it still as stamped? (Every frame, for every batched part: so nothing's made anew, for a phone's sake.) */
function unchanged(st, m) {
  if (st.parent !== m.parent || st.visible !== m.visible || st.material !== m.material) return false;
  m.updateMatrix();
  const e = m.matrix.elements;
  const a = st.e;
  for (let i = 0; i < 16; i++) if (Math.abs(a[i] - e[i]) > 1e-7) return false;
  return true;
}

export class Batcher {
  constructor() {
    this.batches = []; // { merged, parent, parts: [{ mesh, stamp }] }
    this.seen = new WeakSet(); // top-level objects already batched
    this.never = new WeakSet(); // parents whose meshes move: left alone
    this.first = new WeakMap(); // when a top-level object was first seen (it's let settle first)
  }

  /**
   * Batch what's new among the scene's top-level objects (`skip`: objects to leave alone, such
   * as the beest, which changes as it grows).
   */
  sweep(scene, now, skip = []) {
    for (const top of scene.children) {
      if (this.seen.has(top) || skip.includes(top) || top.isCamera || top.isLight) continue;
      // (let it settle a moment first: dressed, coloured, placed)
      if (!this.first.has(top)) this.first.set(top, now);
      if (now - this.first.get(top) < 1.5) continue;
      this.seen.add(top);
      this.batchTree(top);
    }
  }

  /** Every node under root: its leaf meshes, sharing a material, merged. */
  batchTree(root) {
    // what's held on to by name (userData, the entity's own fields): those may be moved one by one
    const refs = new Set();
    const collect = (v, depth) => {
      if (!v || depth > 3) return;
      if (v.isObject3D) return void refs.add(v);
      if (Array.isArray(v)) {
        for (const x of v) collect(x, depth + 1);
        return;
      }
      if (typeof v === 'object' && v.constructor === Object) for (const k in v) collect(v[k], depth + 1);
    };
    root.traverse((o) => {
      collect(o.userData, 0);
    });
    const nodes = [];
    root.traverse((o) => nodes.push(o));
    for (const node of nodes) {
      if (this.never.has(node)) continue;
      const groups = new Map();
      for (const c of node.children) {
        if (!c.isMesh || c.isSkinnedMesh || c.isInstancedMesh || c.children.length || refs.has(c)) continue;
        if (c.name || c.morphTargetInfluences || c.layers.mask !== 1 || c.renderOrder || !c.visible) continue;
        const m = c.material;
        if (!m || Array.isArray(m) || m.visible === false || m.transparent) continue;
        const g = c.geometry;
        if (!g?.attributes?.position) continue;
        const sig = `${m.uuid}|${Object.keys(g.attributes).sort().join(',')}|${c.userData.entity ? 'e' : ''}|${c.frustumCulled}`;
        if (!groups.has(sig)) groups.set(sig, []);
        groups.get(sig).push(c);
      }
      for (const parts of groups.values()) if (parts.length >= 2) this.merge(node, parts);
    }
  }

  merge(parent, parts) {
    const geos = [];
    for (const p of parts) {
      p.updateMatrix();
      let g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      g.morphAttributes = {};
      g.applyMatrix4(p.matrix);
      g.clearGroups();
      geos.push(g);
    }
    let geo;
    try {
      geo = mergeGeometries(geos, false);
    } catch {
      geo = null;
    }
    for (const g of geos) g.dispose();
    if (!geo) return;
    const merged = new THREE.Mesh(geo, parts[0].material);
    merged.userData.entity = parts[0].userData.entity;
    merged.userData.batch = true;
    parent.add(merged);
    const batch = { merged, parent, parts: parts.map((mesh) => ({ mesh, stamp: stamp(mesh) })) };
    for (const p of parts) p.layers.set(HIDDEN);
    this.batches.push(batch);
  }

  /** Undo a merge: the originals drawn again, the merged mesh gone. */
  undo(batch) {
    for (const { mesh } of batch.parts) mesh.layers.set(0);
    batch.merged.removeFromParent();
    batch.merged.geometry.dispose();
    this.never.add(batch.parent);
  }

  /** Every frame: any original changed (moved, hidden, taken away)? Undo its merge. */
  watch() {
    for (let i = this.batches.length - 1; i >= 0; i--) {
      const b = this.batches[i];
      let changed = !b.merged.parent || b.merged.parent !== b.parent;
      // the merged mesh shows (and is picked) as its originals would be: with them
      if (!changed) for (const p of b.parts) if (!unchanged(p.stamp, p.mesh)) {
        changed = true;
        break;
      }
      if (changed) {
        this.undone = (this.undone ?? 0) + 1;
        if (globalThis.__batchDebug) {
          const why = !b.merged.parent ? 'merged gone' : b.parts.map((p) => { const a = p.stamp; const m = p.mesh; return a.parent !== m.parent ? 'parent' : a.visible !== m.visible ? 'visible' : a.material !== m.material ? 'material' : !unchanged(a, m) ? 'matrix' : ''; }).filter(Boolean)[0];
          let n = b.parent; let name = ''; while (n && !name) { name = n.userData?.entity?.name ?? ''; n = n.parent; }
          (globalThis.__undo ??= {})[name + ':' + why] = ((globalThis.__undo ??= {})[name + ':' + why] ?? 0) + 1;
        }
        this.undo(b);
        this.batches.splice(i, 1);
      } else if (b.merged.userData.entity !== b.parts[0].mesh.userData.entity) b.merged.userData.entity = b.parts[0].mesh.userData.entity;
    }
  }

  get count() {
    return this.batches.length;
  }
}
