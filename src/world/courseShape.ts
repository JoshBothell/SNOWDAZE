import { COURSE } from './courseData';

/**
 * Pure math describing the hill. Course coordinates (along, lateral) map to
 * world as: x = centerX(along) + lateral, z = -along, y = height(along, lateral).
 */

export function centerX(along: number) {
  let x = 0;
  for (const c of COURSE.curves) x += c.amp * Math.sin((2 * Math.PI * along) / c.wavelength);
  return x;
}

/** Direction of the centerline in the XZ plane (dx per meter along). */
export function centerSlopeX(along: number) {
  let d = 0;
  for (const c of COURSE.curves) d += c.amp * ((2 * Math.PI) / c.wavelength) * Math.cos((2 * Math.PI * along) / c.wavelength);
  return d;
}

function pitchDeg(along: number) {
  const p = COURSE.pitch;
  if (along <= p[0].along) return p[0].deg;
  for (let i = 1; i < p.length; i++) {
    if (along <= p[i].along) {
      const t = (along - p[i - 1].along) / (p[i].along - p[i - 1].along);
      return p[i - 1].deg + (p[i].deg - p[i - 1].deg) * t;
    }
  }
  return p[p.length - 1].deg;
}

// Integrate pitch into a height profile, 1 m resolution.
const PROFILE_START = -40;
const profile: number[] = (() => {
  const n = COURSE.length + COURSE.runout - PROFILE_START + 2;
  const out = new Array<number>(n);
  let h = 0;
  out[-PROFILE_START] = 0;
  for (let i = -PROFILE_START + 1; i < n; i++) {
    h -= Math.tan((pitchDeg(i + PROFILE_START - 0.5) * Math.PI) / 180);
    out[i] = h;
  }
  h = 0;
  for (let i = -PROFILE_START - 1; i >= 0; i--) {
    h += Math.tan((pitchDeg(0) * Math.PI) / 180);
    out[i] = h;
  }
  return out;
})();

export function baseHeight(along: number) {
  const f = Math.max(0, Math.min(profile.length - 1.001, along - PROFILE_START));
  const i = Math.floor(f);
  return profile[i] + (profile[i + 1] - profile[i]) * (f - i);
}

function rollers(along: number) {
  let h = 0;
  for (const r of COURSE.rollers) {
    const d = along - r.along;
    if (Math.abs(d) < r.length / 2) h += r.height * 0.5 * (1 + Math.cos((2 * Math.PI * d) / r.length));
  }
  return h;
}

/** Surface height in course coordinates. */
export function height(along: number, lateral: number) {
  let h = baseHeight(along) + rollers(along);
  // gentle natural undulation
  h += 0.35 * Math.sin(along * 0.071 + 1.3) * Math.sin(lateral * 0.19);
  // side banks
  const past = Math.abs(lateral) - COURSE.halfWidth;
  if (past > 0) h += COURSE.bankSteepness * past * past;
  // back wall behind the start, end wall after the run-out
  if (along < 0) h += 0.25 * along * along;
  const endWall = along - (COURSE.length + COURSE.runout - 25);
  if (endWall > 0) h += 0.2 * endWall * endWall;
  return h;
}

export function toWorld(along: number, lateral: number) {
  return { x: centerX(along) + lateral, y: height(along, lateral), z: -along };
}

export function toCourse(x: number, z: number) {
  const along = -z;
  return { along, lateral: x - centerX(along) };
}

/** Yaw that points straight down the course at `along`. */
export function downhillYaw(along: number) {
  // forward = (-sin yaw, 0, -cos yaw) must equal normalize(dx, 0, -1)
  return Math.atan2(-centerSlopeX(along), 1);
}
