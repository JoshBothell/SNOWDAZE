import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, NearestFilter, NearestMipmapNearestFilter,
  RepeatWrapping, SRGBColorSpace, Texture, TextureLoader,
} from 'three';
import { CONFIG } from '../config';

/**
 * Every texture in the game. Each name maps to public/textures/<name>.png.
 * To add one: drop a PNG in that folder and add its name here.
 */
export const TEXTURE_NAMES = [
  'snow', 'kicker', 'foliage', 'bark', 'rock', 'board', 'jacket', 'pants', 'finish',
] as const;
export type TextureName = (typeof TEXTURE_NAMES)[number];
export type Textures = Record<TextureName, Texture>;

function configure(t: Texture) {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  if (CONFIG.textureFilter === 'nearest') {
    t.magFilter = NearestFilter;
    t.minFilter = NearestMipmapNearestFilter;
  } else {
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
  }
  t.anisotropy = 1; // PS2/GC had no anisotropic filtering
  return t;
}

/** Magenta/grey checker so a missing texture is obvious but non-fatal. */
function missing(name: string) {
  console.warn(`[textures] missing public/textures/${name}.png; using checker`);
  const d = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    const on = ((i % 4) + (i >> 2)) % 2 === 0;
    d.set(on ? [255, 0, 255, 255] : [60, 60, 60, 255], i * 4);
  }
  const t = new DataTexture(d, 4, 4);
  t.needsUpdate = true;
  return t;
}

export async function loadTextures(): Promise<Textures> {
  const loader = new TextureLoader();
  const base = import.meta.env.BASE_URL;
  const entries = await Promise.all(
    TEXTURE_NAMES.map(async (name) => {
      try {
        return [name, configure(await loader.loadAsync(`${base}textures/${name}.png`))] as const;
      } catch {
        return [name, configure(missing(name))] as const;
      }
    }),
  );
  return Object.fromEntries(entries) as Textures;
}
