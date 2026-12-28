import { stoneWear, sillWear } from './palmWear';
import { pump } from './palmObjects';
import { tray, toiletries } from './palmLinens';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { PalmBathTextureSet } from './palmBathTextures';
import { createEmeraldLiquidMaterial, createWaterStreamMaterial } from './palmBathShaders';

// Shared by the offline exporter so deferred props finish before traversal.
export const sceneManager = new GLTFLoader().manager;

export async function loadFittings() {
  const loader = new T.TextureLoader();
  const maps = new Map<string, T.Texture>();
  const keys = [
    'koa',
    'stone',
    'copper',
    'cane',
    'strand',
    'terry',
    'patina',
    'tuft',
    'kiln',
    'duck',
    'bowl',
    'cedar',
    'stool',
    'oil',
    'lagoon',
    'salt',
    'spray',
    'tide',
    'cuts',
    'silt',
  ];
  const [asset] = await Promise.all([
    new GLTFLoader().loadAsync('/palm/vanity.glb'),
    loader.loadAsync('/palm/aloha.webp').then((tex) => {
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      maps.set('aloha', tex);
    }),
    ...['grille', 'dial-legend', 'tuner', 'bounce'].map(async (key) => {
      const tex = await loader.loadAsync('/palm/' + key + '.png');
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      maps.set(key, tex);
    }),
    ...keys.flatMap((key) =>
      ['', '-normal', '-rough'].map(async (suffix) => {
        const tex = await loader.loadAsync('/palm/' + key + suffix + '.webp');
        if (!suffix) tex.colorSpace = T.SRGBColorSpace;
        tex.flipY = [
          'strand',
          'terry',
          'patina',
          'tuft',
          'kiln',
          'duck',
          'bowl',
          'cedar',
          'stool',
          'oil',
          'lagoon',
          'salt',
          'spray',
          'tide',
          'cuts',
          'silt',
        ].includes(key);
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
  return { vanity: asset.scene, surface, dispose, plate: (key: string) => maps.get(key)! };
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
    if (/^(Towels_|Wash_)/.test(child.name)) {
      child.visible = false;
      continue;
    }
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
  tray(vanity, fittings);
  toiletries(vanity);
  vanity.rotation.y = -Math.PI / 2;
  vanity.position.set(2.22, 0, -0.12);
  scene.add(vanity);
  pump(vanity, fittings);
  stoneWear(vanity, fittings);
  const streamMat = createWaterStreamMaterial(t.waterEmeraldSwirl);
  const stream = new T.Mesh(new T.CylinderGeometry(0.0048, 0.0036, 0.205, 12), streamMat);
  stream.position.set(0, 0.977, 0.376);
  vanity.add(stream);
  stream.userData.surface = 'stream';
  // Restore the original emerald shader on a tessellated oval matching the
  // copper bowl cross-section. The drain stays plugged when flow stops.
  const basinSurface = new T.PlaneGeometry(0.452, 0.394, 54, 46);
  const { position: vp, uv } = basinSurface.attributes;
  for (let i = 0; i < vp.count; i++) {
    const a = uv.getX(i) * 2 - 1,
      b = uv.getY(i) * 2 - 1;
    const x = a * Math.sqrt(1 - b * b * 0.5),
      y = b * Math.sqrt(1 - a * a * 0.5);
    vp.setXYZ(i, 0.226 * x, 0.197 * y, 0.002 * Math.pow(x * x + y * y, 16));
    uv.setXY(i, 0.5 + x * 0.5, 0.5 + y * 0.5);
  }
  basinSurface.computeVertexNormals();
  const liquid = createEmeraldLiquidMaterial({
    isSink: true,
    swirlTex: t.waterEmeraldSwirl,
    pourUV: [0.5, 0.614],
  });
  const water = new T.Mesh(basinSurface, liquid);
  water.position.set(0, 0.942, 0.421);
  water.rotation.x = -Math.PI / 2;
  water.userData.surface = 'pool';
  tap.add(water);
  stream.scale.y = 0.69;
  stream.position.y = 1.009;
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
  function update(flow: number, time: number, on: boolean, open: number, sun: number) {
    const u = liquid.uniforms;
    u.uTime.value = time;
    u.uFlow.value = flow;
    u.uShutterOpen.value = open;
    u.uSunBoost.value = sun;
    u.uCandleGlow.value = on ? 1 : 0;
    stream.visible = flow > 0.025;
    streamMat.uniforms.uTime.value = time;
    streamMat.uniforms.uFlow.value = flow;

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
  addSillRadio(scene, bronze, fittings);
  const hit = new T.Mesh(new T.PlaneGeometry(2.43, 1.72), new T.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, 1.76, -1.99);
  frame.add(hit);
  const koa = new T.MeshStandardMaterial({ ...fittings.surface('patina'), color: 0xfff3de });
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
    const geometry = new RoundedBoxGeometry(w, h, d, 2, Math.min(0.006, 0.16 * Math.min(w, h, d)));
    if (h > w && mat === koa) {
      const uv = geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * 0.32);
    }
    const mesh = new T.Mesh(geometry, mat);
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
  const glass = condensation(frame, t);
  const grime = new T.MeshStandardMaterial({ roughness: 0.85, color: 0x35271d });
  const pinMat = new T.MeshStandardMaterial({ metalness: 0.79, roughness: 0.41, color: 0xab8156 });
  for (const sign of [-1, 1]) {
    box(frame, 0.021, 1.86, 0.031, sign * 1.218, 1.76, -1.849, grime);
    box(frame, 0.017, 1.89, 0.025, sign * 1.306, 1.76, -1.796);
    box(frame, 2.57, 0.018, 0.021, 0, 1.76 + sign * 0.881, -1.783);
  }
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
      slat.rotation.z = 0.0018 * Math.sin(i * 39 + sign);
      slat.position.set(c, y, 0.002 * Math.sin(i * 2.6));
      slat.receiveShadow = slat.castShadow = true;
      pivot.add(slat);
      slats.push(slat);
    }
    const bar = box(pivot, 0.015, 1.5, 0.014, c, 0, 0.052, bronze);
    const latch = box(pivot, 0.024, 0.123, 0.03, 1.9 * c, -0.25, 0.061, bronze);
    for (const y of [-0.69, 0, 0.69]) {
      box(pivot, 0.051, 0.119, 0.008, -sign * 0.035, y, 0.042, bronze);
      const pin = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.13, 16), pinMat);
      pin.position.set(0, y, 0.04);
      pivot.add(pin);
      for (const offset of [-0.041, 0.041]) {
        const screw = new T.Mesh(new T.CylinderGeometry(0.0055, 0.0055, 0.005, 10), pinMat);
        screw.position.set(-sign * 0.036, y + offset, 0.0471);
        screw.rotation.x = Math.PI / 2;
        pivot.add(screw);
        const slot = box(pivot, 0.008, 0.0016, 0.001, -sign * 0.036, y + offset, 0.0497, grime);
        slot.rotation.z = y * 21 + offset * 8;
      }
    }
    for (const edge of [-1, 1]) {
      box(pivot, 0.011, 1.565, 0.019, c + edge * 0.541, 0, 0.04);
      box(pivot, 1.074, 0.012, 0.018, c, edge * 0.787, 0.04);
    }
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
  function update(dt: number, time: number, target: number, sun: number) {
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
    glass.uniforms.clock.value = time;
    glass.uniforms.rain.value = 1 - sun;
    glass.uniforms.opening.value = mean;
    return mean;
  }
  return { frame, update };
}

// Pearl ABS shower radio with an analogue tuning scale and a raised grille.
function addSillRadio(scene: T.Scene, metal: T.Material, f: Fittings) {
  const { PI } = Math;
  const radio = new T.Group();
  radio.position.set(0.871, 0.891, -1.758);
  radio.rotation.y = -0.21;
  scene.add(radio);
  sillWear(scene, radio, f);
  const cream = new T.MeshStandardMaterial({ color: 0xe8debe, roughness: 0.45 });
  const trim = new T.MeshStandardMaterial({ color: 0x394841, roughness: 0.37 });
  const add = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) => {
    const obj = new T.Mesh(geo, mat);
    obj.position.set(x, y, z);
    obj.castShadow = obj.receiveShadow = true;
    radio.add(obj);
    return obj;
  };
  const rim = new T.MeshStandardMaterial({ color: 0x326561, roughness: 0.35 });
  add(new RoundedBoxGeometry(0.26, 0.154, 0.09, 5, 0.023), rim, 0, 0.078, 0);
  add(new RoundedBoxGeometry(0.256, 0.15, 0.049, 5, 0.022), cream, 0, 0.078, 0.022);
  add(new RoundedBoxGeometry(0.254, 0.148, 0.038, 4, 0.017), cream, 0, 0.078, -0.028);
  const print = (key: string, w: number, h: number, x: number, y: number, z: number) => {
    add(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: f.plate(key), roughness: 0.44 }), x, y, z);
  };
  const legend = add(
    new T.PlaneGeometry(0.097, 0.009),
    new T.MeshStandardMaterial({ map: f.plate('dial-legend'), alphaTest: 0.28, roughness: 0.7 }),
    0.059,
    0.0243,
    0.04672,
  );
  legend.name = 'Radio / pad print';
  // Let the stamped rim catch a narrow line of light at oblique angles.
  const knob = (radius: number, h: number, b: number) =>
    new T.LatheGeometry(
      [
        [0, -h / 2],
        [radius - b, -h / 2],
        [radius - b * 0.28, -h / 2 + b * 0.28],
        [radius, -h / 2 + b],
        [radius, h / 2 - b],
        [radius - b * 0.28, h / 2 - b * 0.28],
        [radius - b, h / 2],
        [0, h / 2],
      ].map(([r, y]) => new T.Vector2(r, y)),
      48,
    );
  for (const [x, y] of [
    [0.114, 0.038],
    [-0.109, 0.03],
    [-0.109, 0.129],
    [0.114, 0.13],
  ]) {
    add(knob(0.0028, 0.0014, 0.00043), metal, x, y, 0.0467).rotation.x = PI / 2;
    for (const turn of [0, PI / 2])
      add(new RoundedBoxGeometry(0.0036, 0.00072, 0.0003, 1, 0.00013), trim, x, y, 0.04741).rotation.z =
        x * 16 + y * 5 + turn;
  }
  add(
    new T.CircleGeometry(0.056, 80),
    new T.MeshStandardMaterial({ map: f.plate('grille'), roughness: 0.52 }),
    -0.056,
    0.078,
    0.0468,
  );
  add(new T.TorusGeometry(0.056, 0.003, 8, 68), rim, -0.056, 0.078, 0.047);
  add(new T.TorusGeometry(0.059, 0.0009, 6, 64), metal, -0.056, 0.078, 0.048);
  add(new RoundedBoxGeometry(0.102, 0.043, 0.009, 2, 0.004), trim, 0.061, 0.105, 0.046);
  print('tuner', 0.095, 0.036, 0.061, 0.105, 0.0506);
  add(
    new T.BoxGeometry(0.0011, 0.023, 0.0008),
    new T.MeshStandardMaterial({ color: 0xd53c22 }),
    0.055,
    0.11,
    0.0513,
  );
  for (const x of [0.035, 0.086]) {
    add(new T.CircleGeometry(0.0124, 48), cream, x, 0.05, 0.06808);
    add(new T.TorusGeometry(0.0146, 0.00055, 8, 52), metal, x, 0.05, 0.06662);
    add(knob(0.02, 0.006, 0.0011), trim, x, 0.05, 0.048).rotation.x = PI / 2;
    add(knob(0.0166, 0.017, 0.0014), rim, x, 0.05, 0.058).rotation.x = PI / 2;
    add(knob(0.013, 0.002, 0.00064), cream, x, 0.05, 0.067).rotation.x = PI / 2;
    const ridges = new T.InstancedMesh(new RoundedBoxGeometry(0.0013, 0.0016, 0.014, 1, 0.00035), trim, 32);
    for (let i = 0; i < 32; i++) {
      const a = (i * PI) / 16;
      ridges.setMatrixAt(
        i,
        new T.Matrix4().makeRotationZ(a).setPosition(x + 0.0166 * Math.cos(a), 0.05 + 0.0166 * Math.sin(a), 0.058),
      );
    }
    radio.add(ridges);
    const ang = x < 0.05 ? -0.62 : 1.11;
    add(
      new T.BoxGeometry(0.0018, 0.009, 0.001),
      trim,
      x - Math.sin(ang) * 0.008,
      0.05 + Math.cos(ang) * 0.008,
      0.0685,
    ).rotation.z = ang;
  }
  for (let i = 0; i < 3; i++)
    add(new RoundedBoxGeometry(0.017, 0.008, 0.021, 2, 0.003), i === 0 ? rim : trim, 0.018 + 0.024 * i, 0.154, 0);
  for (const s of [-1, 1]) {
    add(new T.CylinderGeometry(0.01, 0.01, 0.008, 24), trim, 0.127 * s, 0.115, 0).rotation.z = PI / 2;
    add(new RoundedBoxGeometry(0.045, 0.007, 0.042, 2, 0.003), trim, s * 0.073, 0.003, 0);
  }
  const handle = new T.CatmullRomCurve3([
    new T.Vector3(-0.095, 0.139, 0),
    new T.Vector3(-0.084, 0.188, 0),
    new T.Vector3(0, 0.191, 0),
    new T.Vector3(0.084, 0.188, 0),
    new T.Vector3(0.095, 0.139, 0),
  ]);
  add(new T.TubeGeometry(handle, 52, 0.007, 16, false), trim, 0, 0, 0);
  const aerial = add(new T.CylinderGeometry(0.0014, 0.0026, 0.27, 8), metal, 0.127, 0.264, -0.029);
  aerial.rotation.z = -0.21;
}

// An inner pane remains in its rebate when the exterior shutters swing.
// Roughness changes with the original window condensation mask. Running
// beads clear a narrow path through the film while stationary drops remain.
function condensation(frame: T.Group, t: PalmBathTextureSet) {
  const uniforms = {
    clock: { value: 0 },
    rain: { value: 1 },
    opening: { value: 1 },
    condensate: { value: t.windowFog },
  };
  const mat = new T.MeshPhysicalMaterial({
    transmission: 0.92,
    thickness: 0.005,
    ior: 1.49,
    color: 0xe9f4ee,
    roughness: 0.16,
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'varying vec2 paneUV;\n' +
      shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\npaneUV=uv;');
    shader.fragmentShader =
      `
      varying vec2 paneUV;
      uniform float clock, rain, opening;
      uniform sampler2D condensate;
      vec3 moisture(vec2 p,vec2 cells,float movement){
        vec2 q=p*cells;
        float lane=fract(sin(dot(vec2(floor(q.x),57.2),vec2(79.17,13.38)))*1139.49);
        q.y+=lane*13.+movement*(clock*(.13+lane*.17)+.045*sin(clock*2.+8.*lane));
        vec2 cell=floor(q);
        float n=fract(sin(dot(cell,vec2(51.24,71.13)))*3247.16);
        vec2 d=fract(q)-vec2(.26+.48*lane+.033*sin(p.y*44.+n),.28+n*.34);
        d.x+=.12*sin(q.y*4.)*(1.-movement);
        vec2 b=d*vec2(1.,movement>.1?3.3:1.);
        float bead=1.-smoothstep(.033,.046+.065*n,length(b));
        float trail=exp(-1200.*d.x*d.x)*smoothstep(0.,.04,d.y)*(1.-smoothstep(.09,.34,d.y))*movement;
        return vec3(b*bead*5.,bead+trail*.86)*smoothstep(.42,.81,n);
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        vec3 drops=moisture(paneUV,vec2(164.,118.),0.)*.58+moisture(paneUV,vec2(56.,9.),1.)*rain;
        float edge=1.-smoothstep(.0,.192,min(min(paneUV.x,1.-paneUV.x),min(paneUV.y,1.-paneUV.y)));
        float wetness=texture2D(condensate,paneUV).a;
        float fogFilm=clamp((.32*wetness*wetness+.43*edge)*(.46+.54*rain)*(.75+.25*opening)-drops.z,0.,1.);
        roughnessFactor=.02+fogFilm*.32;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.87,.84),fogFilm);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3(drops.xy,0.));
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        outgoingLight=mix(outgoingLight,vec3(.54,.63,.62),fogFilm*.29);
        #include <opaque_fragment>
    `,
        );
  };
  const pane = new T.Mesh(new T.PlaneGeometry(2.45, 1.754), mat);
  pane.position.set(0, 1.76, -1.855);
  pane.userData.surface = 'pane';
  frame.parent!.add(pane);
  return { uniforms };
}

// Each island has eight texels of padding at 1024. The source UV set
// stays unmodified so tiled albedo/ORM and baked transport can coexist.
export function bakedLight(scene: T.Scene, f: Fittings) {
  const lit = new Set<T.MeshStandardMaterial>();
  const atlas = f.plate('bounce');
  atlas.channel = 1;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const surface = o.userData.bake || (o.name === 'Cabinet_stone' ? 'counter' : null);
    if (!surface) return;
    const geo = o.geometry,
      p = geo.attributes.position;
    const uv = new T.BufferAttribute(new Float32Array(2 * p.count), 2);
    for (let i = 0; i < p.count; i++) {
      const q = new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      let a = 0,
        b = 0;
      if (surface === 'floor') {
        a = 0.008 + (0.484 * (q.x + 2.22)) / 4.44;
        b = 0.008 + (0.484 * (q.z + 1.9)) / 5.25;
      } else if (surface === 'counter') {
        a = 0.008 + (0.484 * (q.z + 0.922)) / 1.604;
        b = 0.535 + (0.24 * (2.22 - q.x - 0.028)) / 0.688;
      } else {
        a = 0.508 + 0.484 * (surface === 'back' ? (q.x + 2.22) / 4.44 : (q.z + 1.9) / 5.25);
        b = 0.008 + (surface === 'left' ? 0 : surface === 'back' ? 1 : 2) / 3 + (0.316 * q.y) / 3.1;
      }
      uv.setXY(i, a, b);
    }
    geo.setAttribute('uv1', uv);
    o.userData.bake = surface;
    o.material.lightMap = atlas;
    lit.add(o.material);
  });
  return (open: number, sun: number, bulbs: boolean) => {
    for (const m of lit)
      m.lightMapIntensity = (0.34 + 0.66 * open) * (0.89 + 0.11 * Number(bulbs)) * (1 + 0.22 * sun) * 2.65;
  };
}
