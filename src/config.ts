// Global render/debug settings. Several can be overridden from the URL:
//   ?res=360      internal render height in lines (default 480, like PS2/GC)
//   ?pixel        nearest-neighbour upscale (chunky pixels) instead of smooth
//   ?nearest      nearest-filtered textures (crunchier than real PS2/GC)
//   ?debug        show the stats overlay

const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');

export const CONFIG = {
  /** Internal framebuffer height; the canvas is upscaled to fill the window. */
  internalHeight: Number(params.get('res')) || 480,
  /** CSS upscale mode for the low-res canvas. */
  pixelatedUpscale: params.has('pixel'),
  /** PS2/GC hardware did bilinear + mipmaps; 'nearest' is a stylistic option. */
  textureFilter: (params.has('nearest') ? 'nearest' : 'linear') as 'linear' | 'nearest',
  debug: params.has('debug'),
  /** Simulation rate. Physics always steps at this fixed rate. */
  simHz: 120,
  skyTop: 0x4f86c6,
  skyHorizon: 0xd8e6f5,
  fogNear: 90,
  fogFar: 430,
};
