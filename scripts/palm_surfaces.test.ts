// Run with node --import tsx scripts/palm_surfaces.test.ts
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
