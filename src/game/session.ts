import { Vector3 } from 'three';
import { Rider, type RiderInput } from '../player/rider';
import { AirScore, type AirResult } from './score';

/** What the session needs to know about a course. */
export interface CourseInfo {
  spawn: { pos: Vector3; yaw: number };
  /** Crossing below this Z finishes the run. */
  finishZ: number;
  /** Keep the rider inside the playable area. */
  clampRider?(rider: Rider): void;
  isOutOfBounds?(rider: Rider): boolean;
  /** Safe spot on the course near the rider (for recovering from falls). */
  nearestSafeSpot?(rider: Rider): { pos: Vector3; yaw: number };
}

export type SessionEvent =
  | { type: 'landed'; result: AirResult }
  | { type: 'bailed'; lost: number }
  | { type: 'pop' }
  | { type: 'finish'; score: number; time: number };

/**
 * One run down the hill: rider + scoring + timer. Independent of rendering,
 * so the whole game loop can be tested headless.
 */
export class Session {
  readonly score = new AirScore();
  time = 0;
  finished = false;
  private listeners: ((e: SessionEvent) => void)[] = [];

  constructor(public rider: Rider, public course: CourseInfo) {
    this.restart();
  }

  on(fn: (e: SessionEvent) => void) { this.listeners.push(fn); }
  private emit(e: SessionEvent) { for (const fn of this.listeners) fn(e); }

  restart() {
    this.rider.reset(this.course.spawn.pos, this.course.spawn.yaw);
    this.score.reset();
    this.time = 0;
    this.finished = false;
  }

  private respawnAtRider() {
    const spot = this.course.nearestSafeSpot?.(this.rider) ?? this.course.spawn;
    this.score.bail();
    this.rider.reset(spot.pos, spot.yaw, 10);
  }

  step(dt: number, input: RiderInput) {
    if (!this.finished) this.time += dt;
    const events = this.rider.step(dt, input);
    for (const e of events) {
      if (e.type === 'takeoff') this.score.takeoff();
      else if (e.type === 'land') {
        const result = this.score.land();
        if (result) this.emit({ type: 'landed', result });
      } else if (e.type === 'bail') {
        this.emit({ type: 'bailed', lost: this.score.bail() });
      } else if (e.type === 'pop') this.emit({ type: 'pop' });
    }
    this.score.tick(dt, this.rider.state === 'airborne' ? this.rider.grab : 0);
    this.course.clampRider?.(this.rider);
    // Safety net: fell out of the world somehow.
    if (this.course.isOutOfBounds?.(this.rider)) this.respawnAtRider();

    if (!this.finished && this.rider.pos.z < this.course.finishZ) {
      this.finished = true;
      this.rider.autopilot = true;
      this.emit({ type: 'finish', score: this.score.total, time: this.time });
    }
  }
}
