// Run with node --import tsx scripts/palm_surfaces.test.ts
import { floorLinens } from '../src/core/palmLinens';
import assert from 'node:assert/strict';
import * as T from 'three';
import { fitVanity, type Fittings } from '../src/core/palmFittings';
import { floorMat, planter, weatherSeams } from '../src/core/palmSurfaces';
import type { PalmBathTextureSet } from '../src/core/palmBathTextures';

const scene = new T.Scene();
const texture = new T.Texture();
const t = new Proxy({} as PalmBathTextureSet, { get: () => texture });
const f: Fittings = {
  vanity: new T.Group(),
  surface: () => ({ map: texture, normalMap: texture, roughnessMap: texture, roughness: 1 }),
  dispose: () => {},
  plate: () => texture,
};
const vanity = fitVanity(scene, f, t, texture);
const liquid = vanity.tap.children.find((o) => o.userData.surface === 'pool');
const stream = f.vanity.children.find((o) => o.userData.surface === 'stream');
assert(liquid instanceof T.Mesh && stream instanceof T.Mesh);
for (const flow of [1, 0.7, 0, 1, 0]) {
  vanity.update(flow, 1, true, 1, 0);
  assert.equal(stream.visible, flow > 0.025);
  assert.equal(liquid.visible, true);
  assert.equal(liquid.material.uniforms.uFlow.value, flow);
  assert.equal(liquid.material.uniforms.uIsSink.value, 1);
}
const pot = new T.Group();
scene.add(pot);
planter(pot, f, t);
floorMat(scene, f);
weatherSeams(scene, t);
for (const name of ['Celadon', 'Saucer', 'Aged caulking', 'Tufted cotton', 'Cotton knots']) {
  const obj = scene.getObjectByName(name);
  assert(obj instanceof T.Mesh);
  for (const attr of ['position', 'normal', 'uv'])
    assert(obj.geometry.attributes[attr].array.every(Number.isFinite));
  obj.geometry.computeBoundingBox();
}
const cloth = scene.getObjectByName('Tufted cotton') as T.Mesh;
const bounds = cloth.geometry.boundingBox!;
assert(bounds.min.y >= 0 && bounds.max.y > 0.03);
vanity.dispose();

// Regressions for the measured stool and the new water shader.
const stoolScene = new T.Scene();
const caddy = new T.Group();
floorLinens(stoolScene, f, caddy);
stoolScene.updateMatrixWorld(true);
const hand = stoolScene.getObjectByName('Draped hand towel') as T.Mesh;
const vertices = hand.geometry.getAttribute('position');
let low = 1;
for (let i = 0; i < vertices.count; i++) {
  const y = vertices.getY(i),
    z = vertices.getZ(i);
  assert(y > 0.267 || z > 0.121, 'cloth crossed the front of the seat');
  low = Math.min(y, low);
}
assert(low > 0.055 && low < 0.1);
assert(caddy.getObjectByName('Terry roll'));
assert(liquid.material.transmission > 0.85 && liquid.material.ior === 1.333);
const shader = {
  vertexShader: '#define STANDARD\n#include <begin_vertex>',
  fragmentShader: '#define STANDARD\n#include <normal_fragment_maps>\n#include <opaque_fragment>',
  uniforms: {},
};
liquid.material.onBeforeCompile(shader);
for (const src of [shader.vertexShader, shader.fragmentShader]) assert(src.includes('\n#define STANDARD'));
assert(shader.fragmentShader.includes('heightAt(pond'));

// Transparent surface transfers need all three maps, no phantom shadows, and
// valid point tints for both WebGL and the offline snapshot.
const overlays = f.vanity.children.filter(o => o.userData.surface === 'transfer');
assert(overlays.length >= 4);
for (const overlay of overlays) {
  assert(overlay instanceof T.Mesh);
  const mat = overlay.material;
  assert(mat.map && mat.roughnessMap && mat.normalMap);
  assert(mat.transparent && mat.opacity < 1 && !mat.depthWrite && !overlay.castShadow);
  const a = overlay.geometry.attributes;
  assert.equal(a.color.count, a.position.count);
  for (const key of ['color','uv','normal','position']) assert(a[key].array.every(Number.isFinite));
}
const sticker = f.vanity.getObjectByName('Transfer / Aloha');
assert(sticker instanceof T.Mesh && sticker.material.alphaTest > 0);
assert(sticker.position.z > .082 && sticker.position.x + .047 < .773/2);
assert(!vanity.tap.children.some(o=>o.userData.surface==='transfer'));
