import { woodWear } from './palmWear';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Fittings } from './palmFittings';
import { patch, cord } from './palmLinens';
const { sin, cos, PI, abs, pow } = Math,
  tau = PI * 2;
type P = [number, number, number];
const plastic = (color: number, roughness = 0.33) =>
  new T.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.23, clearcoatRoughness: 0.23, side: T.DoubleSide });
function part(g: T.Object3D, name: string, geo: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, m);
  o.name = g.name + ' | ' + name;
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}
const ell = (x: number, y: number, z: number) => new T.SphereGeometry(1, 28, 16).scale(x, y, z);
const lathe = (profile: number[][], n = 48) =>
  new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    n,
  );
function plank(x: number, y: number, z: number, b: number, phase: number) {
  const g = new RoundedBoxGeometry(x, y, z, 3, b);
  const { position: p, normal, uv } = g.attributes;
  const long = x > z;
  const tone = [];
  // The softened arrises expose a paler band of wood, interrupted at the ends.
  const edge = (v: number, full: number) => Math.max(0, (abs(v) - full * 0.5 + b) / b);

  for (let i = 0; i < p.count; i++) {
    const a = long ? p.getX(i) : p.getZ(i),
      c = long ? p.getZ(i) : p.getX(i);
    const worn = Math.max(0, Math.min(1, edge(p.getX(i), x) + edge(p.getZ(i), z) + edge(p.getY(i), y) - 0.99));
    const grain = sin(a * 133 + c * 349 + phase * 13) * sin(347 * a + phase * 47);
    const scuff = worn * (0.51 + 0.42 * grain + 0.12 * sin(a * 518));
    tone.push(0.92 + scuff * 0.68, 0.89 + scuff * 1.02, 0.86 + scuff * 1.35);
    uv.setXY(i, 0.46 + a / (long ? 0.43 : 0.63), phase + (abs(normal.getY(i)) > 0.48 ? c : p.getY(i)) / 0.34);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(tone, 3));
  return g;
}
export function duck(f: Fittings) {
  const g = new T.Group();
  g.name = 'Duck';
  const shell = new T.MeshPhysicalMaterial({
    ...f.surface('duck'),
    clearcoat: 0.39,
    clearcoatRoughness: 0.24,
    side: T.DoubleSide,
  });
  const orange = plastic(0xf46b20),
    dark = plastic(0x381815),
    eye = plastic(0x151311, 0.13),
    milk = plastic(0xfffaed);
  // Submerged flat base and a continuous upturned tail across the back of the vinyl casting.
  const form = patch(
    80,
    42,
    (u, v) => {
      const a = u * tau,
        b = PI * (v - 0.5),
        x = cos(b) * sin(a),
        z = cos(b) * cos(a);
      const tail = pow(Math.max(0, -x), 5);
      return [
        x * 0.073 - 0.004 - 0.009 * tail,
        0.02 + 0.045 * sin(b) + 0.042 * tail + 0.007 * x,
        z * (0.052 + 0.005 * x) * (1 - 0.34 * tail),
      ];
    },
    3,
    1.4,
  );
  part(g, 'Body', form, shell);
  part(g, 'Head', ell(0.042, 0.042, 0.043), shell, 0.039, 0.078, 0);
  for (const s of [-1, 1]) {
    const wing = patch(44, 18, (u, v) => {
      const a = u * tau,
        t = 2 * v - 1,
        c = sin(v * PI);
      return [
        -0.018 + 0.048 * t,
        0.027 + 0.021 * c * cos(a) - 0.008 * t + 0.011 * t * t,
        s * (0.041 + 0.014 * c * sin(a) - 0.016 * t * t + 0.006 * t),
      ];
    });
    part(g, 'Moulded wing', wing, shell);
    for (let j = 0; j < 3; j++) {
      const vane = ell(0.021 - j * 0.002, 0.0045, 0.0035).rotateZ(-0.35 + j * 0.11);
      part(g, 'Feather', vane, shell, -0.028 + 0.006 * j, 0.041 - 0.007 * j, s * (0.051 + 0.001 * j));
    }
    part(g, 'Painted eye', ell(0.008, 0.009, 0.003).rotateY(s * 0.46), milk, 0.058, 0.087, s * 0.036).rotation.z =
      -0.08;
    part(g, 'Iris', ell(0.0064, 0.007, 0.0028).rotateY(s * 0.46), eye, 0.0596, 0.0872, s * 0.038);
    part(g, 'Catchlight', ell(0.0018, 0.0018, 0.0013), milk, 0.061, 0.09, s * 0.0402);
    part(g, 'Nostril', ell(0.002, 0.0006, 0.0012), dark, 0.083, 0.074, s * 0.008);
  }
  const bill = patch(52, 32, (u, v) => {
    const a = u * tau,
      rad = pow(Math.max(0, sin(v * PI)), 0.54);
    return [
      0.069 + 0.041 * v,
      0.063 + 0.0085 * rad * cos(a) + 0.003 * sin(PI * v) + 0.004 * pow(v, 5),
      0.026 * rad * sin(a) * (1 - 0.25 * v),
    ];
  });
  part(g, 'Upper bill', bill, orange);
  part(g, 'Mouth', ell(0.018, 0.002, 0.021), dark, 0.088, 0.058, 0.0001);
  part(g, 'Lower bill', ell(0.018, 0.005, 0.0205), orange, 0.087, 0.056, 0);
  const seam = cord((t) => [0.039 + 0.0421 * cos(t * tau), 0.078 + 0.0421 * sin(t * tau), 0], 0.00042, 80);
  part(g, 'Parting line', seam, shell);
  return g;
}

export function pump(parent: T.Group, f: Fittings) {
  const g = new T.Group();
  parent.add(g);
  g.name = 'Wash';
  g.position.set(0.445, 0.842, 0.204);
  g.rotation.y = -0.23;
  const pale = plastic(0xf3eee0, 0.27),
    jade = plastic(0x2f7971),
    wall = plastic(0xe2f7ef, 0.18);
  wall.transparent = true;
  wall.opacity = 0.34;
  wall.depthWrite = false;
  const profile = [
    [0.001, 0],
    [0.029, 0],
    [0.037, 0.003],
    [0.042, 0.011],
    [0.043, 0.022],
    [0.043, 0.106],
    [0.042, 0.119],
    [0.038, 0.128],
    [0.031, 0.135],
    [0.019, 0.141],
    [0.016, 0.144],
    [0.016, 0.152],
    [0.014, 0.152],
    [0.014, 0.142],
    [0.029, 0.133],
    [0.038, 0.122],
    [0.041, 0.11],
    [0.041, 0.016],
    [0.032, 0.005],
    [0.001, 0.005],
  ];
  const body = lathe(profile, 76).scale(1, 1, 0.81);
  const flask = part(g, 'Blown bottle', body, wall);
  flask.castShadow = false;
  const gel = plastic(0x5dbfb1, 0.19);
  gel.transparent = true;
  gel.opacity = 0.83;
  part(
    g,
    'Aloe gel',
    lathe(
      [
        [0, 0.006],
        [0.031, 0.006],
        [0.04, 0.014],
        [0.04, 0.087],
        [0.039, 0.089],
        [0.037, 0.087],
        [0, 0.087],
      ],
      60,
    ).scale(1, 1, 0.805),
    gel,
  );
  part(
    g,
    'Dip tube',
    cord((t) => [0.009 * (1 - t) ** 5, 0.009 + t * 0.149, 0.002 * cos(3 * t)], 0.0027, 20),
    pale,
  );
  part(
    g,
    'Threaded collar',
    lathe([
      [0.015, 0.141],
      [0.021, 0.142],
      [0.021, 0.145],
      [0.02, 0.146],
      [0.02, 0.16],
      [0.018, 0.162],
      [0.009, 0.162],
      [0.009, 0.177],
      [0.016, 0.178],
      [0, 0.179],
    ]),
    pale,
  );
  const ridges = Array.from({ length: 46 }, (_, i) =>
    new T.CylinderGeometry(0.00065, 0.00065, 0.012, 5).translate(
      0.0201 * cos((i * tau) / 46),
      0.153,
      0.0201 * sin((i * tau) / 46),
    ),
  );
  part(g, 'Knurling', mergeGeometries(ridges), pale);
  part(g, 'Neck band', new T.TorusGeometry(0.0203, 0.0013, 8, 42).rotateX(PI / 2), jade, 0, 0.145);
  part(g, 'Plunger', new RoundedBoxGeometry(0.039, 0.014, 0.036, 5, 0.006), pale, 0, 0.182, 0);
  const spout = patch(24, 24, (u, v) => {
    const a = u * tau,
      w = 0.012 - 0.007 * v;
    return [
      -0.042 * v + 0.68 * w * sin(a),
      0.182 + 0.004 * sin(v * PI) - 0.012 * v ** 5 + 0.005 * cos(a),
      0.039 * v + 0.74 * w * sin(a),
    ];
  });
  part(g, 'Pump arm', spout, pale);
  part(g, 'Nozzle', new T.CylinderGeometry(0.004, 0.003, 0.009, 18), pale, -0.041, 0.168, 0.039);
  part(g, 'Opening', new T.CircleGeometry(0.0019, 16).rotateX(PI / 2), plastic(0x345b55), -0.041, 0.1634, 0.039);
  const paper = patch(72, 32, (u, v) => {
    const a = (u - 0.5) * 2.56,
      fold = Math.max(0, 1 - (1 - u) * 8 - v * 7),
      r = 0.04345 + 0.00018 * cos(u * 58 + v * 3) + 0.003 * fold * fold;
    return [
      sin(a) * r,
      0.024 + 0.076 * v + 0.00065 * (u - 0.5) + 0.0022 * fold ** 2 + 0.00029 * cos(u * 88) * Math.exp(-14 * v),
      0.81 * cos(a) * r,
    ];
  });
  const yellowing = [];
  const st = paper.attributes.uv;
  for (let i = 0; i < st.count; i++) {
    const u = st.getX(i),
      v = st.getY(i);
    const stain =
      Math.exp(-v * (22 + 11 * sin(33 * u))) * (0.78 + 0.19 * sin(79 * u)) + 0.34 * Math.exp(-34 * (1 - v));
    yellowing.push(1 - 0.29 * stain, 0.98 - 0.45 * stain, 0.95 - 0.58 * stain);
  }
  paper.setAttribute('color', new T.Float32BufferAttribute(yellowing, 3));
  part(
    g,
    'Isla Verde label',
    paper,
    new T.MeshStandardMaterial({ vertexColors: true, ...f.surface('lagoon'), side: T.DoubleSide }),
  );
  const bubbles = Array.from({ length: 34 }, (_, i) =>
    new T.SphereGeometry(0.00068 + 0.00052 * sin(i * 7), 7, 4).translate(
      0.037 * cos(11 * i),
      0.084 + 0.0025 * sin(i * 76),
      0.029 * sin(i * 11),
    ),
  );
  part(g, 'Air pearls', mergeGeometries(bubbles), pale);
}

export function stool(scene: T.Scene, f: Fittings) {
  const g = new T.Group();
  g.name = 'Stool';
  woodWear(g, f, false);
  g.rotation.y = 0.38;
  g.position.set(-1.1, 0, 0.34);
  scene.add(g);
  const timber = new T.MeshPhysicalMaterial({
    vertexColors: true,
    ...f.surface('stool'),
    clearcoat: 0.32,
    clearcoatRoughness: 0.36,
  });
  const brass = new T.MeshPhysicalMaterial({ ...f.surface('bowl'), metalness: 0.66, clearcoat: 0.23 });
  const pins = plastic(0x492414, 0.66);
  for (let i = -1; i <= 1; i++) {
    part(g, 'Seat', plank(0.374, 0.026, 0.079, 0.005, 0.51 + i * 0.246), timber, 0, 0.254, i * 0.081);
    for (const s of [-1, 1])
      part(g, 'Plug', new T.CylinderGeometry(0.004, 0.0038, 0.0012, 14), pins, s * 0.143, 0.267, i * 0.081);
  }
  for (const s of [-1, 1]) {
    part(g, 'Apron', plank(0.295, 0.044, 0.014, 0.003, 0.44), timber, 0, 0.219, s * 0.082);
    part(g, 'Side apron', plank(0.018, 0.038, 0.19, 0.003, 0.22), timber, s * 0.143, 0.222, 0);
    part(g, 'Rail', plank(0.298, 0.016, 0.021, 0.004, 0.17), timber, 0, 0.081, s * 0.089);
    part(g, 'Short rail', plank(0.021, 0.019, 0.18, 0.004, 0.23), timber, s * 0.149, 0.073, 0);
    for (const t of [-1, 1]) {
      const leg = lathe(
        [
          [0.001, 0],
          [0.018, 0],
          [0.019, 0.003],
          [0.019, 0.009],
          [0.014, 0.014],
          [0.015, 0.02],
          [0.017, 0.023],
          [0.016, 0.03],
          [0.014, 0.034],
          [0.018, 0.061],
          [0.019, 0.091],
          [0.015, 0.115],
          [0.012, 0.152],
          [0.014, 0.166],
          [0.02, 0.174],
          [0.02, 0.181],
          [0.016, 0.186],
          [0.023, 0.193],
          [0.023, 0.241],
        ],
        30,
      );
      const p = leg.attributes.position,
        uv = leg.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const a = 1 - p.getY(i) / 0.241;
        p.setXYZ(i, p.getX(i) + 0.011 * t * a, p.getY(i), p.getZ(i) + 0.009 * s * a);
        uv.setXY(i, p.getY(i) / 0.28, uv.getX(i) * 0.35 + 0.2);
      }
      // Moisture darkens the feet, with a slightly crooked tide line.
      const tone = [];
      for (let j = 0; j < p.count; j++) {
        const w = Math.exp(-Math.max(0, p.getY(j) - 0.008 - 0.002 * sin(16 * uv.getY(j) + s * 3 + t)) / 0.013);
        tone.push(1 - w * 0.49, 1 - w * 0.58, 1 - w * 0.55);
      }
      leg.setAttribute('color', new T.Float32BufferAttribute(tone, 3));
      leg.computeVertexNormals();
      part(g, 'Turned leg', leg, timber, t * 0.143, 0, s * 0.082);
    }
  }
  const bowl = lathe(
    [
      [0.001, 0],
      [0.044, 0],
      [0.045, 0.003],
      [0.043, 0.007],
      [0.051, 0.013],
      [0.072, 0.021],
      [0.087, 0.037],
      [0.092, 0.058],
      [0.095, 0.063],
      [0.094, 0.066],
      [0.09, 0.065],
      [0.087, 0.048],
      [0.079, 0.035],
      [0.066, 0.025],
      [0.051, 0.017],
      [0.025, 0.014],
      [0.001, 0.014],
    ],
    80,
  );
  part(g, 'Hammered bowl', bowl, brass, 0.077, 0.267, -0.008);
  for (const y of [0.323, 0.33])
    part(g, 'Lip', new T.TorusGeometry(0.092, 0.0013, 8, 64).rotateX(PI / 2), brass, 0.077, y, -0.008);
  for (const s of [-1, 1]) {
    part(
      g,
      'Ring',
      new T.TorusGeometry(0.013, 0.0018, 8, 32).rotateX(-s * 0.24),
      brass,
      0.077,
      0.308,
      -0.008 + s * 0.093,
    );
    part(g, 'Rivet', ell(0.006, 0.004, 0.005), brass, 0.077, 0.32, -0.008 + s * 0.091);
  }
}

export function bridge(g: T.Group, f: Fittings) {
  g.name = 'Caddy';
  woodWear(g, f, true);
  const wood = new T.MeshPhysicalMaterial({
    ...f.surface('cedar'),
    vertexColors: true,
    clearcoat: 0.27,
    clearcoatRoughness: 0.26,
    color: 0xe0c3a4,
  });
  const brass = new T.MeshPhysicalMaterial({ ...f.surface('bowl'), metalness: 0.73 });
  const line = plastic(0x5c3519, 0.64);
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.057;
    part(g, 'Drain slat', plank(0.051, 0.02, 0.91, 0.004, 0.11 + (i + 2) * 0.194), wood, x, 0.01, 0);
    for (const s of [-1, 1]) {
      part(
        g,
        'Countersunk screw',
        lathe(
          [
            [0.003, -0.001],
            [0.00388, 0.00055],
            [0.00377, 0.00089],
            [0.00343, 0.001],
            [0.00015, 0.001],
          ],
          24,
        ),
        brass,
        x,
        0.0201,
        s * 0.346,
      );
      part(
        g,
        'Slot',
        new RoundedBoxGeometry(0.0055, 0.0005, 0.0009, 1, 0.0002),
        line,
        x,
        0.0212,
        s * 0.346,
      ).rotation.y = i * 2 + s;
    }
  }
  for (const s of [-1, 1]) {
    part(g, 'Runner', plank(0.286, 0.018, 0.036, 0.004, 0.46), wood, 0, -0.009, 0.32 * s);
    part(g, 'End rail', plank(0.287, 0.026, 0.021, 0.005, 0.58), wood, 0, 0.018, 0.45 * s);
    part(g, 'Side rail', plank(0.015, 0.033, 0.882, 0.004, 0.83), wood, 0.147 * s, 0.016, 0);
    const handle = new T.CatmullRomCurve3(
      [
        [-0.073, 0.025],
        [-0.07, 0.064],
        [-0.058, 0.074],
        [-0.037, 0.079],
        [0, 0.08],
        [0.037, 0.079],
        [0.058, 0.074],
        [0.07, 0.064],
        [0.073, 0.025],
      ].map(([x, y]) => new T.Vector3(x, y, s * 0.417)),
    );
    part(g, 'Handle', new T.TubeGeometry(handle, 52, 0.0045, 18), brass);
    for (const t of [-1, 1])
      part(
        g,
        'Socket',
        lathe(
          [
            [0.008, 0],
            [0.008, 0.006],
            [0.006, 0.009],
            [0.005, 0.014],
          ],
          24,
        ),
        brass,
        0.073 * t,
        0.02,
        0.417 * s,
      );
    for (const side of [-1, 1]) {
      const x = side * 0.073;
      part(
        g,
        'Collar',
        lathe(
          [
            [0.0098, 0],
            [0.0106, 0.00035],
            [0.0106, 0.0013],
            [0.0101, 0.0018],
            [0.0074, 0.0021],
          ],
          32,
        ),
        brass,
        x,
        0.0201,
        s * 0.417,
      );
      part(g, 'Gasket', new T.TorusGeometry(0.01055, 0.00061, 8, 32).rotateX(PI / 2), line, x, 0.02037, s * 0.417);
    }
    // Wind one continuous length around the actual centreline, tight at both ends.
    const grip = new T.MeshStandardMaterial({ ...f.surface('stool'), color: 0xc8a78a, roughness: 0.8 });
    const winding = cord(
      (u) => {
        const center = handle.getPoint(0.41 + u * 0.18);
        const a = tau * 19 * u;
        return [center.x, center.y + 0.00516 * cos(a), center.z + 0.00516 * sin(a)];
      },
      0.00117,
      282,
    );
    const windingUV = winding.attributes.uv;
    for (let i = 0; i < windingUV.count; i++) windingUV.setXY(i, 3 * windingUV.getX(i), 0.07 * windingUV.getY(i));
    part(g, 'Reed winding', winding, grip);
    for (const u of [0.403, 0.597]) {
      const p = handle.getPoint(u);
      part(
        g,
        'Grip bead',
        new T.TorusGeometry(0.00535, 0.00115, 9, 28).rotateY(Math.PI / 2),
        brass,
        p.x,
        p.y,
        p.z,
      );
    }
  }
}
