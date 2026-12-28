// Convert the four monochrome height samples to four registered material triplets.
// Input: a square 2x2 plate, top-left ring, top-right cuts, bottom-left spray, bottom-right dust.
import { execFileSync } from 'node:child_process';
const size = 640;
const convert = (...args) => execFileSync('convert', args, { maxBuffer: 8e6 });
const sheet = convert(process.argv[2], '-resize', '1280x1280!', '-depth', '8', 'gray:-');
const names = ['tide', 'cuts', 'spray', 'silt'];
for (const [q, key] of names.entries()) {
  const n = size * size,
    base = Buffer.alloc(n * 4, 255),
    normal = Buffer.alloc(n * 3),
    rough = Buffer.alloc(n);
  const height = (x, y) =>
    Math.min(1, Math.max(0, (sheet[(q % 2) * size + x + (y + (q >> 1) * size) * size * 2] - 5) / 185)) ** 0.69;
  for (let y = 2; y < size - 2; y++)
    for (let x = 2; x < size - 2; x++) {
      const i = y * size + x;
      const h = height(x, y),
        feather = Math.min(1, Math.min(x, y, size - x, size - y) / 21);
      const a = h * feather;
      base[i * 4 + 3] = Math.round(255 * a);
      const scale = [0.6, -1.25, 0.8, 0.55][q];
      const dx = scale * (height(x - 1, y) - height(x + 1, y)),
        dy = scale * (height(x, y + 1) - height(x, y - 1));
      const f = 127 / Math.hypot(dx, dy, 1);
      normal.set([128 + f * dx, 128 + f * dy, 128 + f], 3 * i);
      rough[i] = 255 * Math.min(1, [0.73, 0.45, 0.2, 0.89][q] + [0.26, 0.39, 0.61, 0.1][q] * a);
    }
  for (let i = 0; i < n; i++)
    if (!normal[3 * i + 2]) {
      base[4 * i + 3] = 0;
      normal.set([128, 128, 255], 3 * i);
    }
  for (const [suffix, channels, pixels] of [
    ['', 'rgba', base],
    ['-rough', 'gray', rough],
    ['-normal', 'rgb', normal],
  ]) {
    execFileSync(
      'convert',
      [
        '-size',
        size + 'x' + size,
        '-depth',
        '8',
        channels + ':-',
        '-strip',
        '-define',
        'webp:lossless=true',
        'public/palm/' + key + suffix + '.webp',
      ],
      { input: pixels },
    );
  }
}
