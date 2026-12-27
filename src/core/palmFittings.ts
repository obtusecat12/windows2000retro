import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PalmBathTextureSet } from './palmBathTextures';
import { createWaterStreamMaterial } from './palmBathShaders';

export async function loadFittings() {
  const loader = new T.TextureLoader();
  const maps = new Map<string, T.Texture>();
  const keys = ['koa', 'stone', 'copper', 'cane', 'mural'];
  const [asset] = await Promise.all([
    new GLTFLoader().loadAsync('/palm/vanity.glb'),
    ...keys.flatMap((key) =>
      ['', '-normal', '-rough'].map(async (suffix) => {
        const tex = await loader.loadAsync('/palm/' + key + suffix + '.webp');
        if (!suffix) tex.colorSpace = T.SRGBColorSpace;
        tex.flipY = key === 'mural';
        tex.anisotropy = 4;
        tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
        maps.set(key + suffix, tex);
      }),
    ),
  ]);
  function surface(key: string) {
    return {
      map: maps.get(key)!,
      normalMap: maps.get(key + '-normal')!,
      roughnessMap: maps.get(key + '-rough')!,
      roughness: 1,
    };
  }
  function dispose() {
    maps.forEach((texture) => texture.dispose());
  }
  return { vanity: asset.scene, surface, dispose };
}
export type Fittings = Awaited<ReturnType<typeof loadFittings>>;

export function fitVanity(scene: T.Scene, fittings: Fittings, t: PalmBathTextureSet, contact: T.Texture) {
  const vanity = fittings.vanity;
  const tap = new T.Group(),
    sconce = new T.Group();
  const cloth = t.linenTowelAlbedo.clone();
  cloth.flipY = false;
  cloth.needsUpdate = true;

  for (const child of [...vanity.children]) {
    if (!(child instanceof T.Mesh)) continue;
    const m = child.material as T.MeshStandardMaterial;
    if (['copper', 'koa', 'stone', 'cane'].includes(m.name)) {
      Object.assign(m, fittings.surface(m.name));
      if (m.name === 'koa') m.color.set(0xd4a079);
      if (m.name === 'cane') m.color.set(0xb47d59);
    }
    if (m.name === 'linen')
      Object.assign(m, { map: cloth, normalMap: t.linenTowelNormal, roughnessMap: t.linenTowelOrm });
    if (m.name === 'brass' || m.name === 'nickel') {
      m.normalMap = t.brushedBrassNormal;
      m.normalScale.setScalar(0.11);
    }
    m.side = T.DoubleSide;
    child.receiveShadow = true;
    child.castShadow = !child.name.startsWith('Shell');
    if (child.name.startsWith('Shell')) {
      child.material = m.clone();
      sconce.add(child);
      child.material.emissive.set(m.name === 'ivory' ? 0xffdea2 : 0xfd9352);
    }
    if (/^(Tap|Basin)/.test(child.name)) tap.add(child);
  }
  // Small countertop contact shadows keep the props grounded even in the
  // diffuse light between the two lamps. Dimensions follow the Blender bases.
  for (const [x, z, w, d] of [
    [0, 0.421, 0.312, 0.274],
    [-0.538, 0.421, 0.278, 0.173],
    [-0.545, 0.178, 0.109, 0.096],
    [0.445, 0.204, 0.086, 0.08],
    [0.628, 0.241, 0.082, 0.08],
    [0.518, 0.526, 0.162, 0.115],
    [-0.136, 0.144, 0.075, 0.068],
    [0.136, 0.144, 0.075, 0.068],
    [0, 0.144, 0.076, 0.07],
  ]) {
    const shade = new T.Mesh(
      new T.PlaneGeometry(w * 2, d * 2),
      new T.MeshBasicMaterial({
        map: contact,
        transparent: true,
        depthWrite: false,
        opacity: 0.94,
      }),
    );
    shade.rotation.x = -Math.PI / 2;
    shade.position.set(x, 0.8426, z);
    vanity.add(shade);
  }
  const mirror = new Reflector(new T.PlaneGeometry(0.773, 0.809), {
    textureWidth: 640,
    textureHeight: 640,
    clipBias: 0.001,
    color: 0xbdbebc,
    multisample: 0,
  });
  mirror.position.set(0, 1.586, 0.082);
  vanity.add(tap, sconce, mirror);
  vanity.rotation.y = -Math.PI / 2;
  vanity.position.set(2.22, 0, -0.12);
  scene.add(vanity);
  const label = new T.Mesh(
    new T.CylinderGeometry(0.0424, 0.0424, 0.071, 40, 1, true, -1.49, 2.71),
    new T.MeshStandardMaterial({ map: t.handwashLabelAlbedo, roughness: 0.48 }),
  );
  label.position.set(0.445, 0.91, 0.204);
  vanity.add(label);
  const streamMat = createWaterStreamMaterial(t.waterEmeraldSwirl);
  const stream = new T.Mesh(new T.CylinderGeometry(0.0048, 0.0036, 0.205, 12), streamMat);
  stream.position.set(0, 0.977, 0.376);
  vanity.add(stream);
  const water = new T.Mesh(
    new T.CircleGeometry(0.2, 72),
    new T.MeshPhysicalMaterial({
      color: 0xb9c7ad,
      roughness: 0.115,
      transparent: true,
      opacity: 0.22,
      metalness: 0.38,
      depthWrite: false,
    }),
  );
  water.position.set(0, 0.896, 0.421);
  water.rotation.x = -Math.PI / 2;
  water.scale.y = 0.87;
  tap.add(water);
  const ripples = Array.from({ length: 3 }, () => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.96, 1, 56),
      new T.MeshBasicMaterial({
        color: 0xfff9e7,
        transparent: true,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.897, 0.376);
    vanity.add(ring);
    return ring;
  });
  const lights = [-1, 1].map((sign) => {
    const light = new T.SpotLight(0xffd9a2, 1.1, 3.4, 1.33, 0.65, 2);
    light.position.set(sign * 0.61, 1.584, 0.186);
    light.target.position.set(sign * 0.41, 0.772, 0.4);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    light.shadow.camera.near = 0.045;
    light.shadow.bias = -0.00022;
    light.shadow.normalBias = 0.002;
    light.shadow.radius = 3;
    vanity.add(light, light.target);
    return light;
  });
  function update(flow: number, time: number, on: boolean) {
    ripples.forEach((ring, i) => {
      const phase = (time * 1.55 + i / 3) % 1;
      ring.scale.setScalar(0.004 + 0.103 * phase);
      ring.material.opacity = 0.28 * flow * (1 - phase) ** 2;
    });
    stream.visible = flow > 0.025;
    streamMat.uniforms.uTime.value = time;
    streamMat.uniforms.uFlow.value = flow;
    water.visible = flow > 0.01;
    water.material.opacity = flow * (0.17 + 0.018 * Math.sin(time * 8));
    for (const light of lights) light.intensity = on ? 1.075 : 0;
    sconce.children.forEach((c) => {
      const m = (c as T.Mesh).material as T.MeshStandardMaterial;
      m.emissiveIntensity = on ? (m.name === 'ivory' ? 3.2 : 0.22) : 0;
    });
  }
  function dispose() {
    mirror.dispose();
    cloth.dispose();
    fittings.dispose();
  }
  return { tap, sconce, mirror, update, dispose };
}

// Each leaf has its own hinge, return torque and unilateral stops. Substeps
// keep reversals stable after a slow frame. Impact energy drives the latch.
export class LeafHinge {
  angle = 1.39;
  speed = 0;
  kick = 0;
  advance(dt: number, open: number, stiffness: number) {
    const n = Math.max(1, Math.ceil(dt * 180)),
      h = dt / n;
    for (let step = 0; step < n; step++) {
      this.speed += h * (stiffness * (open * 1.39 - this.angle) - 8.6 * this.speed);
      this.angle += h * this.speed;
      this.kick *= Math.exp(-h * 11);
      if (this.angle < 0 || this.angle > 1.39) {
        this.angle = T.MathUtils.clamp(this.angle, 0, 1.39);
        this.kick += this.speed * 0.024;
        this.speed = Math.abs(this.speed) > 0.14 ? -0.17 * this.speed : 0;
      }
    }
  }
}
export function fitWindow(scene: T.Scene, fittings: Fittings, t: PalmBathTextureSet, bronze: T.Material) {
  const frame = new T.Group();
  scene.add(frame);
  addSillRadio(scene, bronze);
  const hit = new T.Mesh(new T.PlaneGeometry(2.43, 1.72), new T.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, 1.76, -1.99);
  frame.add(hit);
  const koa = new T.MeshStandardMaterial({ ...fittings.surface('koa'), color: 0xdac4ab });
  const box = (
    p: T.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: T.Material = koa,
  ) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    p.add(mesh);
    return mesh;
  };
  for (const sign of [-1, 1]) {
    box(frame, 0.102, 1.92, 0.164, sign * 1.28, 1.76, -1.89);
    box(frame, 2.69, 0.101, 0.19, 0, 1.76 + sign * 0.925, -1.89);
  }
  box(frame, 2.78, 0.062, 0.268, 0, 0.857, -1.81);
  const panes = [-1, 1].map((sign) => {
    const pivot = new T.Group();
    frame.add(pivot);
    pivot.position.set(sign * 1.22, 1.76, -1.973);
    const c = -sign * 0.608;
    const slats: T.Mesh[] = [];
    const bladeMat = koa.clone();
    bladeMat.color.set(0xe4ca9f);
    bladeMat.vertexColors = true;
    const section = new T.Shape();
    section.absellipse(0, 0, 0.0385, 0.005, 0, Math.PI * 2, false, 0);
    const blade = new T.ExtrudeGeometry(section, { depth: 1.079, bevelEnabled: false, curveSegments: 6 });
    blade.center().rotateY(Math.PI / 2);
    // Project the grain along each board. Darken the narrow overlapping
    // edge of the airfoil where the next louvre occludes ambient light.
    const positions = blade.attributes.position;
    const edgeColors = [];
    for (let i = 0; i < positions.count; i++) {
      const shade = 0.38 + 0.62 * T.MathUtils.smoothstep(positions.getZ(i), -0.038, -0.012);
      edgeColors.push(shade, shade, shade);
    }
    blade.setAttribute('color', new T.Float32BufferAttribute(edgeColors, 3));
    const boards = Array.from({ length: 5 }, (_, row) => {
      const geo = blade.clone();
      for (let i = 0; i < positions.count; i++) {
        geo.attributes.uv.setXY(
          i,
          positions.getX(i) * 1.19 + 0.5 + row * 0.173,
          positions.getZ(i) * 1.22 + 0.11 + row * 0.19,
        );
      }
      return geo;
    });
    blade.dispose();
    for (const end of [-1, 1]) {
      box(pivot, 0.069, 1.729, 0.076, c + end * 0.571, 0, 0);
      box(pivot, 1.09, 0.08, 0.077, c, end * 0.825, 0);
    }
    for (let i = 0; i < 22; i++) {
      const y = (i - 10.5) * 0.071;
      const slat = new T.Mesh(boards[i % boards.length], bladeMat);
      slat.position.set(c, y, 0);
      slat.receiveShadow = slat.castShadow = true;
      pivot.add(slat);
      slats.push(slat);
    }
    const bar = box(pivot, 0.015, 1.5, 0.014, c, 0, 0.052, bronze);
    const latch = box(pivot, 0.024, 0.123, 0.03, 1.9 * c, -0.25, 0.061, bronze);
    for (const y of [-0.69, 0, 0.69]) box(pivot, 0.032, 0.119, 0.042, 0, y, 0.033, bronze);
    return { pivot, sign, slats, latch, bar, hinge: new LeafHinge() };
  });
  // Bend the textured leaf surface at the midrib. Vines occupy the gap
  // outside each hinge and spring away under contact with the moving fan.
  const leafGeo = new T.PlaneGeometry(1, 1, 12, 16),
    v = leafGeo.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      y = v.getY(i) + 0.5;
    v.setXYZ(i, x, y, 0.42 * y * y - 0.32 * Math.abs(x) + 0.025 * Math.sin(16 * y + 6 * x));
  }
  leafGeo.computeVertexNormals();
  const greens = [t.monsteraLeaf, t.monsteraLeafAlt, t.rainforestNear].map(
    (map) =>
      new T.MeshStandardMaterial({
        map,
        alphaTest: 0.45,
        side: T.DoubleSide,
        roughness: 0.43,
        emissiveMap: map,
        emissive: 0x8b9676,
      }),
  );
  let seed = 253;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const foliage = Array.from({ length: 32 }, (_, i) => {
    const s = i % 2 ? 1 : -1,
      near = i < 8;
    const mesh = new T.Mesh(leafGeo, greens[i % 3]);
    const height = near ? 0.29 + random() * 0.2 : 0.25 + random() * 0.42;
    mesh.scale.set(height * 0.81, height, height);
    mesh.position.set(
      s * (near ? 1.42 + random() * 0.08 : random() * 2.32),
      i % 5 === 0 ? 3.27 : 0.25 + random() * 0.53,
      near ? -2.21 - random() * 0.8 : -3.77 - random() * 1.25,
    );
    const lean = s * (0.27 + random() * 0.89) + (i % 5 === 0 ? Math.PI : 0);
    mesh.rotation.set(random() * 0.38 - 0.33, random() * 0.84 - 0.42, lean);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return { mesh, lean, s, near, bend: 0, speed: 0 };
  });
  function update(dt: number, time: number, target: number) {
    let mean = 0;
    for (const { pivot, sign, hinge, slats, latch, bar } of panes) {
      hinge.advance(dt, target, sign < 0 ? 52 : 44);
      pivot.rotation.y = -sign * hinge.angle;
      const fraction = hinge.angle / 1.39;
      mean += fraction * 0.5;
      latch.rotation.z = hinge.kick * Math.sin(time * 36);
      const tilt = 1.26 - 1.03 * fraction;
      bar.position.y = -0.038 * Math.sin(tilt);
      bar.position.z = 0.01 + 0.038 * Math.cos(tilt);
      slats.forEach((slat, i) => {
        slat.rotation.x = tilt + 0.004 * Math.sin(i * 17);
      });
    }
    for (const f of foliage) {
      const { mesh, s, lean, near } = f;
      const angle = panes[s === 1 ? 1 : 0].hinge.angle;
      const span = mesh.scale.y * 0.73;
      const setback = -mesh.position.z - 1.973;
      const contact = near
        ? Math.max(0, span - (mesh.position.x * s - 1.22) * Math.sin(angle) - setback * Math.cos(angle))
        : 0;
      const n = Math.max(1, Math.ceil(dt * 120));
      for (let k = 0; k < n; k++) {
        f.speed += ((64 * (contact * 2.15 - f.bend) - 10 * f.speed) * dt) / n;
        f.bend += (f.speed * dt) / n;
      }
      if (near) mesh.position.x = s * (1.42 + f.bend * 0.41);
      mesh.rotation.z = lean - s * f.bend + 0.031 * Math.sin(1.4 * time + mesh.position.x * 3);
    }
    return mean;
  }
  return { frame, update };
}

// Pearl ABS shower radio with an analogue tuning scale and a raised grille.
function addSillRadio(scene: T.Scene, metal: T.Material) {
  const radio = new T.Group();
  radio.position.set(0.871, 0.891, -1.758);
  radio.rotation.y = -0.21;
  scene.add(radio);
  const cream = new T.MeshStandardMaterial({ color: 0xe8debe, roughness: 0.45 });
  const trim = new T.MeshStandardMaterial({ color: 0x394841, roughness: 0.37 });
  const dial = new T.MeshStandardMaterial({ color: 0x9cae8d, roughness: 0.25 });
  const add = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) => {
    const obj = new T.Mesh(geo, mat);
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    radio.add(obj);
    return obj;
  };
  add(new RoundedBoxGeometry(0.256, 0.151, 0.092, 3, 0.023), cream, 0, 0.076, 0);
  add(new RoundedBoxGeometry(0.129, 0.12, 0.012, 3, 0.006), trim, -0.05, 0.075, 0.046);
  const grille = new T.InstancedMesh(new T.BoxGeometry(0.116, 0.003, 0.007), cream, 17);
  for (let i = 0; i < 17; i++)
    grille.setMatrixAt(i, new T.Matrix4().makeTranslation(-0.05, 0.022 + i * 0.0065, 0.054));
  radio.add(grille);
  add(new T.BoxGeometry(0.082, 0.03, 0.007), trim, 0.066, 0.108, 0.046);
  add(new T.BoxGeometry(0.075, 0.022, 0.004), dial, 0.066, 0.108, 0.051);
  add(new T.BoxGeometry(0.002, 0.021, 0.002), new T.MeshBasicMaterial({ color: 0x992211 }), 0.05, 0.108, 0.054);
  for (const x of [0.044, 0.086]) {
    add(new T.CylinderGeometry(0.016, 0.018, 0.022, 24), metal, x, 0.051, 0.054).rotation.x = Math.PI / 2;
    add(new T.CylinderGeometry(0.012, 0.013, 0.003, 24), cream, x, 0.051, 0.066).rotation.x = Math.PI / 2;
  }
  const handle = new T.CatmullRomCurve3([
    new T.Vector3(-0.095, 0.139, 0),
    new T.Vector3(-0.084, 0.188, 0),
    new T.Vector3(0, 0.191, 0),
    new T.Vector3(0.084, 0.188, 0),
    new T.Vector3(0.095, 0.139, 0),
  ]);
  add(new T.TubeGeometry(handle, 32, 0.007, 8, false), trim, 0, 0, 0);
  const aerial = add(new T.CylinderGeometry(0.0014, 0.0026, 0.27, 8), metal, 0.127, 0.264, -0.029);
  aerial.rotation.z = -0.21;
}
