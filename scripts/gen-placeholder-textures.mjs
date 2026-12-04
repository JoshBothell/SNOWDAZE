// Generates the placeholder PNG textures in public/textures/.
//
// These are meant to be PAINTED OVER by hand. Open any of them in
// Aseprite / Krita / Photoshop, paint, save over the same file, and the
// running dev server picks it up on reload.
//
// WARNING: re-running this script overwrites every texture it knows about.
// Pass --missing-only to only create files that don't exist yet:
//   npm run textures -- --missing-only

import { PNG } from 'pngjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'textures');
const missingOnly = process.argv.includes('--missing-only');
mkdirSync(OUT, { recursive: true });

// ---------- helpers ----------
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tileable value noise in [0,1]. `cells` lattice cells across the period. */
function makeNoise(seed, cells) {
  const r = rng(seed);
  const grid = Array.from({ length: cells * cells }, () => r());
  const at = (x, y) => grid[((y % cells + cells) % cells) * cells + ((x % cells + cells) % cells)];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (u, v) => { // u,v in [0,1)
    const x = u * cells, y = v * cells;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

function fbm(seed, octaves, baseCells) {
  const layers = Array.from({ length: octaves }, (_, i) => makeNoise(seed + i * 101, baseCells << i));
  return (u, v) => {
    let sum = 0, amp = 1, norm = 0;
    for (const n of layers) { sum += n(u, v) * amp; norm += amp; amp *= 0.5; }
    return sum / norm;
  };
}

const clamp = (x) => Math.max(0, Math.min(255, Math.round(x)));

function texture(name, w, h, shade) {
  const file = join(OUT, name);
  if (missingOnly && existsSync(file)) { console.log(`skip   ${name}`); return; }
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = shade(x, y, x / w, y / h);
      const i = (y * w + x) * 4;
      png.data[i] = clamp(r); png.data[i + 1] = clamp(g); png.data[i + 2] = clamp(b); png.data[i + 3] = 255;
    }
  }
  writeFileSync(file, PNG.sync.write(png));
  console.log(`wrote  ${name} (${w}x${h})`);
}

// ---------- textures ----------

// Groomed piste snow. Tiles every 6 m on the slope; image "up" (v) runs downhill.
{
  const n = fbm(1, 3, 4);
  const r = rng(11);
  texture('snow.png', 128, 128, (x, y, u, v) => {
    let k = 232 + (n(u, v) - 0.5) * 22;
    if (x % 4 === 0) k -= 5;                 // corduroy grooming lines
    if (r() < 0.006) k = 255;                 // sparkle
    return [k - 6, k - 1, k + 8];
  });
}

// Packed snow for kickers (a bit bluer and smoother, diagonal shovel marks).
{
  const n = fbm(2, 2, 4);
  texture('kicker.png', 64, 64, (x, y, u, v) => {
    let k = 214 + (n(u, v) - 0.5) * 18;
    if ((x + y) % 8 === 0) k -= 7;
    return [k - 14, k - 4, k + 10];
  });
}

// Pine foliage.
{
  const n = fbm(3, 3, 4);
  const r = rng(33);
  texture('foliage.png', 64, 64, (x, y, u, v) => {
    const k = n(u, v);
    let g = 70 + k * 60;
    if ((x * 7 + y * 3) % 11 === 0) g -= 18;  // needle clumps
    if (r() < 0.03) g += 40;                   // snow flecks
    const snow = r() < 0.015 ? 120 : 0;
    return [20 + k * 25 + snow, g + snow * 0.6, 32 + k * 20 + snow];
  });
}

// Bark.
{
  const n = fbm(4, 2, 2);
  texture('bark.png', 32, 32, (x, y, u, v) => {
    const k = n(u * 4, v * 0.5) * 50;
    const groove = x % 5 === 0 ? -20 : 0;
    return [80 + k + groove, 55 + k * 0.7 + groove, 38 + k * 0.4 + groove];
  });
}

// Granite.
{
  const n = fbm(5, 4, 4);
  const crack = makeNoise(55, 8);
  texture('rock.png', 64, 64, (x, y, u, v) => {
    let k = 95 + (n(u, v) - 0.5) * 70;
    if (Math.abs(crack(u, v) - 0.5) < 0.025) k -= 40;
    return [k, k + 2, k + 8];
  });
}

// Snowboard top sheet (original graphic: red deck, yellow stripe, white diamond).
texture('board.png', 64, 16, (x, y) => {
  let c = [190, 30, 45];
  if (y >= 6 && y <= 9) c = [250, 200, 40];
  const dx = Math.abs(x - 32), dy = Math.abs(y - 7.5);
  if (dx / 6 + dy / 6 < 1) c = [245, 245, 245];
  if (x < 2 || x > 61) c = [30, 30, 35];      // tip/tail edges
  return c;
});

// Jacket + pants fabric (tinted fabric weave so it reads at low res).
{
  const n = fbm(6, 2, 4);
  texture('jacket.png', 32, 32, (x, y, u, v) => {
    const k = (n(u, v) - 0.5) * 20 + ((x + y) % 2 ? 4 : -4);
    if (y === 15 || y === 16) return [240, 240, 235];   // reflective stripe
    return [20 + k, 150 + k, 160 + k];
  });
  texture('pants.png', 32, 32, (x, y, u, v) => {
    const k = (n(u + 0.5, v) - 0.5) * 16 + ((x + y) % 2 ? 3 : -3);
    return [40 + k, 45 + k, 80 + k];
  });
}

// Finish banner with a tiny bitmap font.
{
  const FONT = {
    F: ['11111', '10000', '11110', '10000', '10000', '10000', '10000'],
    I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
    N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
    H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  };
  const word = 'FINISH';
  const scale = 3, cw = 5 * scale, gap = 3;
  const totalW = word.length * cw + (word.length - 1) * gap;
  const x0 = Math.floor((128 - totalW) / 2), y0 = Math.floor((32 - 7 * scale) / 2);
  texture('finish.png', 128, 32, (x, y) => {
    const border = y < 2 || y > 29;
    if (border) return [250, 200, 40];
    const lx = x - x0, ly = y - y0;
    if (ly >= 0 && ly < 7 * scale && lx >= 0 && lx < totalW) {
      const ci = Math.floor(lx / (cw + gap)), cx = lx - ci * (cw + gap);
      if (cx < cw) {
        const glyph = FONT[word[ci]];
        if (glyph[Math.floor(ly / scale)][Math.floor(cx / scale)] === '1') return [255, 255, 255];
      }
    }
    return ((x >> 3) + (y >> 3)) % 2 ? [200, 25, 40] : [185, 20, 35];
  });
}
