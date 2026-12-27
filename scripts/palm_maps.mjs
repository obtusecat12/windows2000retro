// Bake tangent normals and linear roughness from independent, registered albedos.
// Run from the project root with Node and ImageMagick.
import { execFileSync } from 'node:child_process';
for (const [key, gain, roughness, contrast] of [
  ['koa', 0.32, 0.35, 0.14],
  ['stone', 0.36, 0.32, 0.32],
  ['copper', 0.92, 0.33, 0.37],
  ['cane', 1.25, 0.57, 0.25],
  ['tuft', 1.4, 0.95, 0.13],
  ['patina', 0.81, 0.48, 0.31],
  ['kiln', 0.62, 0.21, 0.35],
  ['mural', 0.14, 0.8, 0.06],
  ['strand', 0.18, 0.78, 0.1],
  ['terry', 1.65, 0.91, 0.17],
  ['duck', 0.55, 0.36, 0.18],
  ['stool', 0.88, 0.48, 0.25],
  ['bowl', 0.87, 0.38, 0.26],
  ['cedar', 0.58, 0.42, 0.2],
  ['lagoon', 0.15, 0.35, 0.1],
  ['oil', 0.22, 0.48, 0.14],
  ['salt', 1.42, 0.58, 0.27],
]) {
  const w = key === 'mural' ? 1152 : 768,
    h =
      key === 'mural'
        ? 384
        : ['strand', 'oil', 'lagoon'].includes(key)
          ? 512
          : ['tuft', 'kiln', 'patina', 'cedar'].includes(key)
            ? w / 2
            : w,
    root = 'public/palm/' + key;
  if (process.argv.length > 2 && !process.argv.slice(2).includes(key)) continue;
  const data = execFileSync('convert', [
    root + '.webp',
    '-resize',
    w + 'x' + h + '!',
    '-colorspace',
    'Gray',
    '-depth',
    '8',
    'gray:-',
  ]);
  const normals = Buffer.alloc(w * h * 3),
    rough = Buffer.alloc(w * h);
  const sample = (x, y) => data[((y + h) % h) * w + ((x + w) % w)] / 255;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const dx = (sample(x - 1, y) - sample(x + 1, y)) * gain,
        dy = (sample(x, y + 1) - sample(x, y - 1)) * gain;
      const f = 127 / Math.hypot(dx, dy, 1);
      normals[i * 3] = 128 + dx * f;
      normals[i * 3 + 1] = 128 + dy * f;
      normals[i * 3 + 2] = 128 + f;
      rough[i] = 255 * Math.min(1, Math.max(0.1, roughness + (0.52 - sample(x, y)) * contrast));
    }
  for (const [name, buf, format] of [
    ['normal', normals, 'rgb'],
    ['rough', rough, 'gray'],
  ])
    execFileSync(
      'convert',
      ['-size', w + 'x' + h, '-depth', '8', format + ':-', '-quality', '95', root + '-' + name + '.webp'],
      { input: buf },
    );
}
