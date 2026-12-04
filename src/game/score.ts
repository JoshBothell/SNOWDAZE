import type { Grab } from '../player/rider';

export const SCORING = {
  /** Air shorter than this is just a bump and scores nothing. */
  minAirTime: 0.25,
  pointsPerSecond: 100,
  /** Multiplier while a grab is held. */
  grabMultiplier: 2,
};

export const GRAB_NAMES: Record<Exclude<Grab, 0>, string> = { 1: 'INDY', 2: 'METHOD' };

export interface AirResult {
  points: number;
  airTime: number;
  grabs: Grab[];
}

/**
 * Airtime scoring. Points build up while airborne ("pending") and are only
 * banked on a clean landing; a bail throws them away.
 */
export class AirScore {
  total = 0;
  pending = 0;
  airTime = 0;
  inAir = false;
  private grabs = new Set<Grab>();

  takeoff() {
    this.inAir = true;
    this.pending = 0;
    this.airTime = 0;
    this.grabs.clear();
  }

  tick(dt: number, grab: Grab) {
    if (!this.inAir) return;
    this.airTime += dt;
    if (this.airTime > SCORING.minAirTime) {
      this.pending += SCORING.pointsPerSecond * dt * (grab ? SCORING.grabMultiplier : 1);
    }
    if (grab) this.grabs.add(grab);
  }

  /** Clean landing: bank pending points. */
  land(): AirResult | null {
    if (!this.inAir) return null;
    this.inAir = false;
    const points = Math.round(this.pending);
    this.total += points;
    this.pending = 0;
    return { points, airTime: this.airTime, grabs: [...this.grabs] };
  }

  /** Bail: pending points are lost. Returns how many. */
  bail(): number {
    const lost = Math.round(this.pending);
    this.inAir = false;
    this.pending = 0;
    return lost;
  }

  reset() {
    this.total = 0;
    this.pending = 0;
    this.airTime = 0;
    this.inAir = false;
    this.grabs.clear();
  }
}
