/**
 * THE COURSE LAYOUT, as plain data. Edit this file to move things around.
 *
 * Positions are given in course coordinates:
 *   along   = meters downhill from the start (0 .. length)
 *   lateral = meters right (+) / left (-) of the course centerline
 * The playable piste is `halfWidth` meters each side; beyond that the snow
 * banks up into walls.
 */

export type KickerSize = 'small' | 'medium' | 'big';

export const KICKER_SIZES: Record<KickerSize, { width: number; length: number; height: number }> = {
  small: { width: 6, length: 6, height: 1.4 },
  medium: { width: 8, length: 9, height: 2.5 },
  big: { width: 12, length: 14, height: 4 },
};

export const COURSE = {
  length: 1200,
  /** Flat-ish area after the finish line. */
  runout: 110,
  halfWidth: 30,
  /** How steeply the side walls rise: height = k * (meters past the edge)^2. */
  bankSteepness: 0.12,
  /** The terrain mesh extends this far either side of the centerline. */
  meshHalfWidth: 50,
  spawnAlong: 6,

  /** Course centerline wiggle: x = Σ amp * sin(2π along / wavelength). */
  curves: [
    { amp: 12, wavelength: 420 },
    { amp: 4, wavelength: 170 },
  ],

  /** Downhill pitch in degrees at control points (linearly blended between). */
  pitch: [
    { along: 0, deg: 8 },
    { along: 60, deg: 18 },
    { along: 460, deg: 18 },
    { along: 520, deg: 25 },
    { along: 640, deg: 25 },
    { along: 700, deg: 16 },
    { along: 980, deg: 17 },
    { along: 1040, deg: 21 },
    { along: 1170, deg: 18 },
    { along: 1220, deg: 3 },
  ],

  /** Snow rollers: smooth humps across the whole piste. */
  rollers: [
    { along: 380, height: 1.6, length: 14 },
    { along: 398, height: 1.6, length: 14 },
    { along: 416, height: 1.6, length: 14 },
    { along: 900, height: 2.2, length: 18 },
  ],

  kickers: [
    { along: 110, lateral: 0, size: 'small' },
    { along: 210, lateral: -12, size: 'medium' },
    { along: 290, lateral: 10, size: 'medium' },
    { along: 470, lateral: 0, size: 'big' },
    { along: 600, lateral: -10, size: 'small' },
    { along: 600, lateral: 10, size: 'small' },
    { along: 760, lateral: 8, size: 'medium' },
    { along: 840, lateral: -6, size: 'big' },
    { along: 1000, lateral: -12, size: 'medium' },
    { along: 1090, lateral: 4, size: 'medium' },
  ] as { along: number; lateral: number; size: KickerSize }[],

  /** On-piste trees (obstacles). */
  trees: [
    { along: 150, lateral: -20, scale: 1.0 },
    { along: 165, lateral: 18, scale: 1.2 },
    { along: 245, lateral: 22, scale: 1.0 },
    { along: 255, lateral: 2, scale: 0.8 },
    { along: 340, lateral: -22, scale: 1.1 },
    { along: 355, lateral: -6, scale: 0.9 },
    { along: 545, lateral: 16, scale: 1.0 },
    { along: 560, lateral: -18, scale: 1.2 },
    { along: 660, lateral: 0, scale: 1.0 },
    { along: 700, lateral: -20, scale: 1.1 },
    { along: 720, lateral: 20, scale: 0.9 },
    { along: 800, lateral: -16, scale: 1.0 },
    { along: 940, lateral: 14, scale: 1.2 },
    { along: 960, lateral: -4, scale: 0.9 },
    { along: 1130, lateral: -18, scale: 1.0 },
    { along: 1140, lateral: 20, scale: 1.1 },
  ],

  /** On-piste rocks (obstacles; small ones can be jumped). */
  rocks: [
    { along: 180, lateral: 8, size: 1.2 },
    { along: 320, lateral: -2, size: 1.0 },
    { along: 440, lateral: -16, size: 1.8 },
    { along: 520, lateral: 12, size: 1.0 },
    { along: 640, lateral: -12, size: 1.4 },
    { along: 780, lateral: -14, size: 1.0 },
    { along: 870, lateral: 16, size: 1.6 },
    { along: 1020, lateral: 10, size: 1.2 },
    { along: 1060, lateral: -10, size: 1.0 },
    { along: 1110, lateral: -2, size: 1.3 },
  ],
};
