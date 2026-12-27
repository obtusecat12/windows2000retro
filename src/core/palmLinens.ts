import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Fittings } from './palmFittings';
const { sin, cos, PI, abs, pow } = Math,
  tau = 2 * PI;
type Point = [number, number, number];
type Shape = (u: number, v: number) => Point;

function cloth(f: Fittings) {
  return new T.MeshPhysicalMaterial({
    ...f.surface('terry'),
    sheen: 0.78,
    sheenColor: 0xffefe5,
    sheenRoughness: 0.81,
    normalScale: new T.Vector2(0.78, 0.78),
    side: T.DoubleSide,
  });
}
function surface(parent: T.Object3D, name: string, g: T.BufferGeometry, m: T.Material) {
  const o = new T.Mesh(g, m);
  o.name = name;
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
export function patch(n: number, k: number, fn: Shape, scaleX = 1, scaleY = 1) {
  const g = new T.PlaneGeometry(1, 1, n, k);
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    p.setXYZ(i, ...fn(u, v));
    uv.setXY(i, u * scaleX, v * scaleY);
  }
  g.computeVertexNormals();
  return g;
}
export function cord(fn: (u: number) => Point, r: number, n = 48) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => new T.Vector3(...fn(i / n)))),
    n,
    r,
    6,
  );
}
function batch(parent: T.Object3D, name: string, parts: T.BufferGeometry[], mat: T.Material) {
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return surface(parent, name, g, mat);
}
function finish(color: number, roughness = 0.42) {
  return new T.MeshStandardMaterial({ color, roughness, side: T.DoubleSide });
}

// A rolled strip with a rounded cross-section at both selvages.
function roll(r: number, height: number, phase: number) {
  const turns = 2.86;
  const contour = [
    [1, 0.025],
    [1, 0.36],
    [1, 0.68],
    [1, 0.97],
    [0.83, 0.993],
    [0, 1],
    [-0.85, 0.993],
    [-1, 0.971],
    [-1, 0.56],
    [-1, 0.03],
    [-0.77, 0.008],
    [0, 0],
    [0.8, 0.006],
    [1, 0.025],
  ];
  return patch(
    146,
    contour.length - 1,
    (u, v) => {
      const [w, h] = contour[Math.round(v * (contour.length - 1))];
      const a = phase + tau * u * turns + 0.07 * sin(5 * h + phase);
      const radius =
        r *
        (0.23 +
          0.703 * u +
          0.119 * w +
          0.014 * sin(3 * a + 5 * h) +
          0.013 * cos(7 * a + h) +
          0.02 * sin(9 * h + a));
      return [
        radius * cos(a) + 0.002 * h,
        height * h + 0.004 * h * (sin(3 * a + u) + 0.37 * sin(8 * a)) + 0.001,
        radius * sin(a),
      ];
    },
    r * turns * 24,
    (2 * height) / 0.15,
  );
}

export function tray(parent: T.Group, f: Fittings) {
  const linen = cloth(f);
  const green = finish(0x859651, 0.29);
  const plate = new T.LatheGeometry(
    [
      [0.001, 0],
      [0.126, 0],
      [0.163, 0.004],
      [0.193, 0.015],
      [0.203, 0.029],
      [0.199, 0.032],
      [0.193, 0.03],
      [0.175, 0.019],
      [0.15, 0.012],
      [0.001, 0.012],
    ].map(([x, y]) => new T.Vector2(x, y)),
    88,
  );
  plate.scale(1, 1, 0.606);
  plate.translate(-0.54, 0.842, 0.399);
  surface(parent, 'Olive ceramic tray', plate, green);
  const rolls: T.BufferGeometry[] = [];
  for (const [x, z, r, h, a] of [
    [-0.661, 0.421, 0.048, 0.103, 0.46],
    [-0.542, 0.398, 0.064, 0.157, 1.7],
    [-0.424, 0.422, 0.042, 0.096, 2.45],
  ]) {
    rolls.push(roll(r, h, a).translate(x, 0.854, z));
    const fan: Shape = (u, v) => {
      const b = (u - 0.5) * 1.98;
      const pleat = sin(tau * 7 * u + 0.2 * sin(v * 6));
      const spread = r * (0.12 + v * 1.32);
      return [
        x + spread * sin(b) + 0.009 * v * v * sin(a),
        0.854 + h - 0.023 + v * (0.026 + r * 1.06 * cos(0.83 * b)) + 0.003 * v * cos(14 * PI * u),
        z + (0.002 + v * r * 0.16) * pleat + 0.01 * v * v * cos(b * 4) - 0.011 * v,
      ];
    };
    rolls.push(
      patch(84, 14, fan, 1, 0.64),
      cord((u) => fan(u, 1), 0.0019, 84),
    );
  }
  batch(parent, 'Cotton | rolled towels and pleated fans', rolls, linen);
  // Long arching blades crossing the stems, from a compact vase behind the towels.
  let seed = 133;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const foliage = [[], [], []] as T.BufferGeometry[][];
  for (let i = 0; i < 89; i++) {
    const a = i * 2.399,
      reach = 0.09 + 0.245 * rnd(),
      height = 0.145 + 0.31 * rnd(),
      width = 0.003 + 0.01 * rnd();
    const droop = reach * 0.82 * rnd();
    foliage[i % 3].push(
      patch(4, 17, (u, v) => {
        const w = (u - 0.5) * width * 2 * pow(Math.max(0.0001, sin(PI * v)), 0.68);
        const bend = reach * v * v + 0.024 * sin(5 * v + a) * v;
        return [
          -0.545 + cos(a) * bend + sin(a) * w,
          1.002 + height * v + 0.17 * sin(PI * v) - droop * v * v + 0.7 * abs(w),
          0.184 + 0.37 * sin(a) * bend - w * cos(a),
        ];
      }),
    );
  }
  foliage.forEach((g, i) =>
    batch(parent, 'Bouquet | fountain grass', g, finish([0x849434, 0x436222, 0x284620][i], 0.51)),
  );
}

export function toiletries(v: T.Group) {
  const white = finish(0xfffaf0, 0.31),
    mint = finish(0x207c78, 0.33),
    rose = finish(0xaa454a, 0.31);
  const tumbler = new T.LatheGeometry(
    [
      [0, 0],
      [0.035, 0],
      [0.041, 0.009],
      [0.047, 0.121],
      [0.046, 0.125],
      [0.043, 0.126],
      [0.041, 0.123],
      [0.035, 0.014],
      [0, 0.014],
    ].map(([x, y]) => new T.Vector2(x, y)),
    80,
  );
  const p = tumbler.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const scale = 1 + 0.013 * sin(32 * Math.atan2(p.getZ(i), p.getX(i)));
    p.setXYZ(i, p.getX(i) * scale, p.getY(i), p.getZ(i) * scale);
  }
  tumbler.computeVertexNormals();
  surface(v, 'Fluted tumbler', tumbler, white).position.set(0.628, 0.842, 0.241);
  for (const sign of [-1, 1]) {
    const b = new T.Group();
    v.add(b);
    b.position.set(0.627 + sign * 0.008, 0.857, 0.24 + sign * 0.009);
    b.rotation.order = 'ZXY';
    b.rotation.z = -sign * 0.236;
    b.rotation.y = sign === 1 ? -0.83 : 0.27;
    b.rotation.x = -0.055;
    const rubber = sign === 1 ? mint : rose;
    const handle = new T.LatheGeometry(
      [
        [0, 0],
        [0.006, 0.003],
        [0.008, 0.028],
        [0.007, 0.084],
        [0.009, 0.113],
        [0.007, 0.134],
        [0.0037, 0.16],
        [0.004, 0.181],
        [0, 0.183],
      ].map(([x, y]) => new T.Vector2(x, y)),
      20,
    );
    handle.scale(1, 1, 0.72);
    surface(b, 'Toothbrush | handle', handle, white);
    const grip: T.BufferGeometry[] = [
      new RoundedBoxGeometry(0.012, 0.048, 0.004, 3, 0.002).translate(0, 0.108, 0.0043),
    ];
    for (let i = 0; i < 9; i++)
      grip.push(
        new T.CapsuleGeometry(0.00085, 0.008, 2, 5).rotateZ(PI / 2).translate(0, 0.094 + 0.0037 * i, 0.0065),
      );
    batch(
      b,
      'Rubber thumb grip',
      grip.map((g) => (g.index ? g.toNonIndexed() : g)),
      rubber,
    );
    surface(b, 'Brush head', new RoundedBoxGeometry(0.0125, 0.032, 0.005, 3, 0.0024), rubber).position.set(
      0,
      0.19,
      0.001,
    );
    const tufts: T.BufferGeometry[][] = [[], []];
    for (let i = 0; i < 9; i++)
      for (let j = -1; j <= 1; j++) {
        const l = 0.008 + 0.0017 * cos(i * 0.81) + 0.0006 * j;
        tufts[(i < 3 || i >= 7) && j ? 1 : 0].push(
          new T.CylinderGeometry(0.00142, 0.00103, l, 7)
            .rotateX(PI / 2 + j * 0.046)
            .translate(j * 0.00342, 0.178 + 0.0031 * i, 0.0034 + l / 2),
        );
      }
    tufts.forEach((g, i) => batch(b, 'Nylon tufts', g, i ? mint : white));
  }
  const dish = new T.LatheGeometry(
    [
      [0.001, 0.002],
      [0.059, 0.002],
      [0.076, 0.006],
      [0.095, 0.014],
      [0.099, 0.023],
      [0.095, 0.026],
      [0.089, 0.022],
      [0.075, 0.012],
      [0.001, 0.009],
    ].map(([x, y]) => new T.Vector2(x, y)),
    72,
  );
  const soapGroup = new T.Group();
  soapGroup.position.set(0.518, 0.841, 0.526);
  soapGroup.rotation.y = -0.2;
  v.add(soapGroup);
  surface(soapGroup, 'Soap dish', dish.scale(1, 1, 0.665), white);
  const slats = [];
  for (let i = -2; i <= 2; i++)
    slats.push(new RoundedBoxGeometry(0.007, 0.005, 0.066, 2, 0.002).translate(i * 0.021, 0.012, 0));
  batch(soapGroup, 'Drain ribs', slats, white);
  const soap = new RoundedBoxGeometry(0.111, 0.032, 0.067, 6, 0.0158);
  const sp = soap.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i),
      y = sp.getY(i),
      z = sp.getZ(i);
    const indent = 0.0054 * Math.exp(-(x * x * 1520 + z * z * 4100));
    sp.setXYZ(
      i,
      x * (1 - 0.04 * sin(76 * z)),
      y - (y > 0 ? indent : 0) + 0.00045 * cos(137 * x + 70 * z),
      z * (1 - 0.07 * sin(64 * x)),
    );
  }
  soap.computeVertexNormals();
  surface(
    soapGroup,
    'Worn olive bar',
    soap,
    new T.MeshPhysicalMaterial({ color: 0xa3b183, roughness: 0.39, clearcoat: 0.33, clearcoatRoughness: 0.18 }),
  ).position.set(0.004, 0.0305, 0.002);
  const suds = [];
  for (let i = 0; i < 33; i++) {
    const r = 0.001 + 0.002 * (0.5 + 0.5 * sin(i * 118));
    suds.push(
      new T.SphereGeometry(r, 8, 5).translate(0.047 * cos(i * 1.8) + 0.012, 0.013, 0.036 + 0.004 * sin(i * 1.3)),
    );
  }
  batch(
    soapGroup,
    'Lather',
    suds,
    new T.MeshPhysicalMaterial({ transparent: true, opacity: 0.55, roughness: 0.08, clearcoat: 0.9 }),
  );
}

export function floorLinens(scene: T.Scene, f: Fittings, caddy: T.Group) {
  const linen = cloth(f);
  const stool = new T.Group();
  stool.rotation.y = 0.38;
  stool.position.set(-1.1, 0, 0.34);
  scene.add(stool);
  // Seat top at 267 mm. Wrap around the front rail with a 17 mm bend radius.
  const drape: Shape = (u, v) => {
    const x = -0.162 + 0.137 * u;
    const len = v * (0.402 + 0.009 * sin(5 * u) + 0.003 * cos(13 * u));
    const d = Math.max(0, len - 0.205),
      ang = Math.min(PI / 2, d / 0.017);
    const fall = Math.max(0, d - (0.017 * PI) / 2);
    const w = 0.0026 * sin(u * 18 + 3 * v) + 0.0018 * cos(28 * u - 4 * v);
    return [
      x + 0.025 * fall * sin(6 * u),
      0.276 + w - 0.017 * (1 - cos(ang)) - fall,
      -0.084 + Math.min(0.205, len) + 0.017 * sin(ang) + 0.013 * fall * fall + w * (ang + 0.7 * fall),
    ];
  };
  const towel = patch(48, 72, drape, 0.9, 2.6);
  batch(
    stool,
    'Draped hand towel',
    [
      towel,
      cord((u) => drape(u, 1), 0.0026),
      cord((u) => drape(u, 0), 0.0026),
      cord((v) => drape(0, v), 0.002),
      cord((v) => drape(1, v), 0.002),
    ],
    linen,
  );
  const border = [];
  for (const v of [0.91, 0.924, 0.963])
    border.push(
      cord((u) => {
        const [x, y, z] = drape(u, v);
        return [x, y, z + 0.0008];
      }, 0.0013),
    );
  batch(stool, 'Woven selvage', border, finish(0x6c896c, 0.94));
  const bathRoll = roll(0.041, 0.19, 0.74);
  bathRoll.translate(0, -0.095, 0);
  bathRoll.rotateZ(-PI / 2);
  surface(caddy, 'Terry roll', bathRoll, linen).position.set(0, 0.061, -0.245);
  for (const s of [-1, 1]) {
    const foot = new T.Group();
    scene.add(foot);
    foot.rotation.y = s === 1 ? -0.45 : -0.175;
    foot.position.set(0.744 + 0.092 * s, 0.001, 0.362 + s * 0.052);
    const rim = (a: number, y: number, k = 1): Point => {
      const z = -cos(a);
      return [k * (0.051 * sin(a) * (0.94 - 0.112 * z) + 0.004 * s * (1 - z * z)), y, -0.137 * k * cos(a)];
    };
    const bands = [
      [0.01, 0],
      [0.95, 0],
      [1, 0.004],
      [1, 0.012],
      [0.98, 0.015],
      [0.9, 0.016],
      [0.01, 0.016],
    ];
    const base = patch(64, 6, (u, v) => {
      const [k, y] = bands[Math.round(6 * v)];
      return rim(u * tau, y, k);
    });
    const strap: Shape = (u, v) => {
      const a = PI * (u - 0.5),
        z = -0.097 + 0.106 * v + 0.008 * cos(a);
      return [0.049 * sin(a) + s * 0.004, 0.016 + cos(a) * (0.034 + 0.018 * v + 0.002 * sin(15 * v + 4 * a)), z];
    };
    const trim = finish(0xe1c5a2, 0.79);
    surface(foot, 'Slipper | cork outsole', base, finish(0x73553d, 0.81));
    const pad = patch(56, 12, (u, v) => rim(u * tau, 0.018 + 0.003 * v * v, v * 0.972));
    batch(foot, 'Slipper | terry lining', [pad, patch(36, 24, strap)], linen);
    batch(
      foot,
      'Slipper | binding',
      [
        cord((u) => strap(u, 0), 0.0028),
        cord((u) => strap(u, 1), 0.0032),
        cord((u) => rim(u * tau, 0.019), 0.0025),
      ],
      trim,
    );
    batch(
      foot,
      'Slipper | woven fern stripe',
      [0.76, 0.84].map((t) =>
        cord((u) => {
          const [x, y, z] = strap(u, t);
          return [x, y + 0.001, z];
        }, 0.0018),
      ),
      finish(0x526951, 0.85),
    );
  }
}
