// Export the live Three scene for Cycles. From repo root, after installing Playwright:
// node scripts/palm_snapshot.mjs /tmp/palm.json
import { createServer } from 'vite';
import { writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({
  optimizeDeps: {
    include: [
      'three',
      'three/examples/jsm/utils/BufferGeometryUtils.js',
      'three/examples/jsm/geometries/RoundedBoxGeometry.js',
      'three/examples/jsm/objects/Reflector.js',
      'three/examples/jsm/loaders/GLTFLoader.js',
    ],
  },
  server: { host: '127.0.0.1', port: 5220, hmr: false, watch: null },
});
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  page.on('pageerror', console.error);
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.warn(m.text());
  });
  await page.route('**/snapshot.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Snapshot</title>' }),
  );
  await page.goto(new URL('snapshot.html', server.resolvedUrls.local[0]).href);
  const data = await page.evaluate(async () => {
    const { buildPalmBathScene } = await import('/src/core/palmBathSceneBuilder.ts');
    const { loadFittings } = await import('/src/core/palmFittings.ts');
    const { loadPalmBathTextures } = await import('/src/core/palmBathTextures.ts');
    const assets = await Promise.all([loadPalmBathTextures(4), loadFittings()]);
    const { sceneManager: manager } = await import('/src/core/palmFittings.ts');
    const ready = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out loading GLB props')), 45000);
      manager.onLoad = () => {
        clearTimeout(timeout);
        resolve();
      };
      manager.onError = (url) => reject(new Error('Missing asset ' + url));
    });
    const scene = buildPalmBathScene(...assets);
    const state = {
      atmosphere: 'rain',
      shutterOpenTarget: 1,
      tubFlowOn: true,
      sinkFlowOn: true,
      candleOn: true,
      sconceOn: true,
      duckyPulse: 0,
      monsteraRustle: 0,
      hoveredId: null,
      giInspect: false,
    };
    const objects = [],
      materials = {},
      geometries = {};
    const texture = (m) => (m?.image?.src ? new URL(m.image.src).pathname.split('/').at(-1) : null);
    const pack = (a) => {
      const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
      let result = '';
      for (let i = 0; i < b.length; i += 32766) result += btoa(String.fromCharCode(...b.subarray(i, i + 32766)));
      return result;
    };
    const read = (o) => {
      const m = o.material,
        g = o.geometry;
      if (!o.isMesh || !m.visible || !g.attributes.position) return;
      const special = o.isReflector ? 'mirror' : o.userData.surface;
      if (!special && (m.isShaderMaterial || (m.isMeshBasicMaterial && m.transparent))) return;
      if (!geometries[g.uuid]) {
        const a = g.attributes,
          n = a.position.count;
        const buffer = (v, count) => {
          if (!v) return null;
          const dest = new Float32Array(n * count);
          for (let i = 0; i < n; i++) for (let j = 0; j < count; j++) dest[i * count + j] = v.getComponent(i, j);
          return pack(dest);
        };
        geometries[g.uuid] = {
          p: buffer(a.position, 3),
          lightUV: o.userData.bake ? buffer(a.uv1, 2) : null,
          tint: buffer(a.color, 3),
          normal: buffer(a.normal, 3),
          uv: buffer(a.uv, 2),
          idx: g.index ? pack(Uint32Array.from(g.index.array)) : null,
        };
      }
      if (!materials[m.uuid]) {
        const tex = m.map || m.uniforms?.uMap?.value;
        materials[m.uuid] = {
          name: m.name,
          vertexTint: !!(m.vertexColors && g.attributes.color),
          instanceTint: !!o.instanceColor,
          special,
          color: m.color?.toArray(),
          albedo: texture(tex),
          flip: tex?.flipY,
          repeat: tex?.repeat.toArray(),
          mirror: tex?.wrapS === 1002,
          normal: texture(m.normalMap),
          rough: texture(m.roughnessMap),
          metal: texture(m.metalnessMap),
          ao: texture(m.aoMap),
          alpha: m.alphaTest,
          coverage: special === "transfer" ? m.opacity : undefined,
          roughness: m.roughness,
          metallic: m.metalness,
          strength: m.normalScale?.x,
          emission: m.emissive?.clone().multiplyScalar(m.emissiveIntensity).toArray(),
        };
      }
      for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
        const mat = o.matrixWorld.clone();
        if (o.isInstancedMesh) {
          const tmp = mat.clone();
          o.getMatrixAt(i, tmp);
          mat.multiply(tmp);
        }
        objects.push({
          instanceTint: o.instanceColor ? Array.from(o.instanceColor.array.slice(i * 3, i * 3 + 3)) : null,
          bake: o.userData.bake,
          name: o.name || m.name || special || 'Bath',
          geo: g.uuid,
          mat: m.uuid,
          transform: mat.toArray(),
        });
      }
    };
    await ready;
    scene.update(0.033, 1.2, state);
    scene.scene.updateMatrixWorld(true);
    scene.scene.traverseVisible(read);
    return JSON.stringify({ objects, geometries, materials });
  });
  await writeFile(process.argv[2] || '/tmp/palm.json', data);
  console.log('Snapshot bytes', data.length);
} finally {
  await browser.close();
  await server.close();
}
