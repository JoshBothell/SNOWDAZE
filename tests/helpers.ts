import { Vector3 } from 'three';
import { NEUTRAL_INPUT, Rider, type RiderEvent, type RiderInput } from '../src/player/rider';
import { HeightfieldGround } from '../src/world/ground';

export const DT = 1 / 120;
export const deg = (d: number) => (d * Math.PI) / 180;

/** Infinite plane descending toward -Z at `pitchDeg`. */
export function slope(pitchDeg: number) {
  const t = Math.tan(deg(pitchDeg));
  return new HeightfieldGround((_x, z) => z * t);
}

export const flat = () => new HeightfieldGround(() => 0);

export function input(overrides: Partial<RiderInput> = {}): RiderInput {
  return { ...NEUTRAL_INPUT, ...overrides };
}

export function run(rider: Rider, seconds: number, inp: RiderInput | ((t: number) => RiderInput)) {
  const events: RiderEvent[] = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    events.push(...rider.step(DT, typeof inp === 'function' ? inp(i * DT) : inp));
  }
  return events;
}

export const origin = () => new Vector3(0, 0, 0);
