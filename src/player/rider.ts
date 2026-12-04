import { Vector3 } from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/math';
import type { GroundHit, GroundQuery, SurfaceKind } from '../world/ground';
import { TUNING as T } from './tuning';

/**
 * Rider physics: a custom kinematic controller (no physics engine).
 * Pure simulation; it imports nothing from the renderer, so it runs headless
 * in tests.
 *
 * Conventions: +Y up, the board's forward direction for yaw θ is
 * (-sin θ, 0, -cos θ), so yaw 0 faces -Z (downhill).
 */

export type RiderState = 'grounded' | 'airborne' | 'bailed';
/** 0 = none, 1 = Indy (Q), 2 = Method (E). */
export type Grab = 0 | 1 | 2;

export interface RiderInput {
  /** -1 = left (A), +1 = right (D). Fractional values are allowed (gamepads later). */
  steer: number;
  tuck: boolean;
  brake: boolean;
  jump: boolean;
  grab: Grab;
}

export const NEUTRAL_INPUT: RiderInput = { steer: 0, tuck: false, brake: false, jump: false, grab: 0 };

/** Vertical cylinder obstacle (trees, rocks). */
export interface Collider {
  x: number;
  z: number;
  radius: number;
  bottom: number;
  top: number;
}

export type RiderEvent =
  | { type: 'takeoff'; fromKicker: boolean }
  | { type: 'land' }
  | { type: 'bail'; reason: 'grab' | 'sketchy' | 'obstacle' }
  | { type: 'pop' }
  | { type: 'recover' };

export class Rider {
  pos = new Vector3();
  vel = new Vector3();
  /** Ground normal under the rider (last contact). */
  normal = new Vector3(0, 1, 0);
  yaw = 0;
  yawRate = 0;
  state: RiderState = 'grounded';
  groundKind: SurfaceKind = 'snow';
  /** Crouch charge (s) built by holding Space. */
  charge = 0;
  airTime = 0;
  grab: Grab = 0;
  /** Total air rotation this jump (rad), for future spin scoring. */
  spin = 0;
  bailTimer = 0;
  /** Set by the session at the finish line: input is ignored and the rider brakes. */
  autopilot = false;

  // Previous-step copies for render interpolation.
  prevPos = new Vector3();
  prevYaw = 0;

  private jumpWasHeld = false;
  private launchedFromKicker = false;
  private popUsed = false;
  private hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), kind: 'snow' };
  // scratch vectors
  private f = new Vector3();
  private l = new Vector3();
  private a = new Vector3();

  constructor(public ground: GroundQuery, public colliders: Collider[] = []) {}

  reset(pos: Vector3, yaw: number, speed = 0) {
    this.pos.copy(pos);
    this.yaw = yaw;
    this.forwardH(this.vel).multiplyScalar(speed);
    this.yawRate = 0;
    this.state = 'grounded';
    this.charge = 0;
    this.airTime = 0;
    this.grab = 0;
    this.spin = 0;
    this.bailTimer = 0;
    this.autopilot = false;
    this.jumpWasHeld = false;
    if (this.ground.sample(pos.x, pos.z, pos.y + T.probeUp, this.hit)) {
      this.pos.y = this.hit.height;
      this.normal.copy(this.hit.normal);
      this.groundKind = this.hit.kind;
    }
    this.prevPos.copy(this.pos);
    this.prevYaw = this.yaw;
  }

  get speed() { return this.vel.length(); }

  /** Horizontal unit vector the board's nose points at. */
  forwardH(out: Vector3) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  step(dt: number, rawInput: RiderInput): RiderEvent[] {
    const input = this.autopilot ? { ...NEUTRAL_INPUT, brake: true } : rawInput;
    const events: RiderEvent[] = [];
    const jumpReleased = this.jumpWasHeld && !input.jump;
    this.jumpWasHeld = input.jump;
    this.prevPos.copy(this.pos);
    this.prevYaw = this.yaw;

    if (this.state === 'grounded') this.stepGrounded(dt, input, jumpReleased, events);
    else if (this.state === 'airborne') this.stepAirborne(dt, input, jumpReleased, events);
    else this.stepBailed(dt, events);

    this.collideObstacles(events);
    return events;
  }

  // ---------------------------------------------------------------------------

  private stepGrounded(dt: number, input: RiderInput, jumpReleased: boolean, events: RiderEvent[]) {
    const n = this.normal;
    const speed = this.vel.length();

    // Steering: target yaw rate shrinks with speed; the board eases toward it.
    const k = clamp(speed / T.turnRateSpeedRef, 0, 1);
    const maxRate = lerp(T.turnRateLow, T.turnRateHigh, k) * (input.brake ? T.brakeTurnBonus : 1);
    const targetRate = -input.steer * maxRate;
    this.yawRate += (targetRate - this.yawRate) * damp(T.yawResponse, dt);
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt);

    // Board basis on the slope plane.
    const f = this.forwardH(this.f);
    f.addScaledVector(n, -f.dot(n)).normalize();
    const l = this.l.crossVectors(n, f).normalize();

    // Gravity projected on the slope, then keep velocity in the plane.
    const g = T.gravity;
    this.a.set(0, -g, 0).addScaledVector(n, g * n.y);
    this.vel.addScaledVector(this.a, dt);
    this.vel.addScaledVector(n, -this.vel.dot(n));

    let vf = this.vel.dot(f);
    let vl = this.vel.dot(l);

    // Edge grip: sideways slip bleeds away, so velocity follows the board.
    // Carving redirects momentum (speed kept); a powerslide scrubs it off.
    // Edges lose their hold on very steep sidehills (e.g. the bank walls).
    const vl0 = vl;
    const hold = clamp((n.y - T.gripLossNormalY) / (T.gripFullNormalY - T.gripLossNormalY), 0, 1);
    vl *= Math.exp(-(input.brake ? T.brakeGrip : T.edgeGrip) * hold * dt);
    if (!input.brake) vf = Math.sign(vf || 1) * Math.sqrt(vf * vf + vl0 * vl0 - vl * vl);

    // Speed loss along the board: drag + friction + carving + braking.
    const absF = Math.abs(vf);
    const drag = (input.tuck ? T.dragTuck : T.dragCruise) * absF * absF;
    const friction = T.snowFriction * g * n.y;
    const excess = Math.max(0, Math.abs(this.yawRate) - T.freeCarveRate);
    const carve = T.carveCost * excess * excess * absF;
    const brake = input.brake ? T.brakeDecel : 0;
    const decel = drag + friction + carve + brake;
    vf = Math.sign(vf) * Math.max(0, absF - decel * dt);

    // Skating push when slow.
    if (input.tuck && vf < T.pushMaxSpeed) vf += T.pushAccel * dt;

    this.vel.copy(f).multiplyScalar(vf).addScaledVector(l, vl);
    if (this.vel.length() > T.maxSpeed) this.vel.setLength(T.maxSpeed);

    // Crouch / ollie.
    if (input.jump) this.charge = Math.min(this.charge + dt, T.chargeTime);
    if (jumpReleased) {
      const c = this.charge / T.chargeTime;
      this.vel.addScaledVector(n, lerp(T.ollieMin, T.ollieMax, c));
      this.pos.addScaledVector(this.vel, dt);
      this.takeoff(false, events);
      // An ollie off a kicker counts as the lip pop.
      if (this.groundKind === 'kicker') this.popUsed = true;
      this.charge = 0;
      return;
    }

    this.pos.addScaledVector(this.vel, dt);
    this.followGround(events);
  }

  /** After moving along the old plane: stick to the new surface or launch. */
  private followGround(events: RiderEvent[]) {
    const hit = this.hit;
    if (!this.ground.sample(this.pos.x, this.pos.z, this.pos.y + T.probeUp, hit)) {
      this.takeoff(false, events);
      return;
    }
    const gap = this.pos.y - hit.height;
    const separating = this.vel.dot(hit.normal);
    if (gap > T.snapDistance || (gap > -0.05 && separating > T.launchNormalSpeed)) {
      this.takeoff(this.groundKind === 'kicker', events);
      return;
    }
    // Snap down/up onto the surface and redirect velocity along it, keeping speed.
    this.pos.y = hit.height;
    const spd = this.vel.length();
    this.vel.addScaledVector(hit.normal, -this.vel.dot(hit.normal));
    if (this.vel.lengthSq() > 1e-8) this.vel.setLength(spd);
    this.normal.copy(hit.normal);
    this.groundKind = hit.kind;
  }

  private takeoff(fromKicker: boolean, events: RiderEvent[]) {
    this.state = 'airborne';
    this.airTime = 0;
    this.spin = 0;
    this.grab = 0;
    this.launchedFromKicker = fromKicker;
    this.popUsed = false;
    this.yawRate = 0;
    events.push({ type: 'takeoff', fromKicker });
  }

  private stepAirborne(dt: number, input: RiderInput, jumpReleased: boolean, events: RiderEvent[]) {
    this.airTime += dt;

    // Lip pop: release Space just after leaving a kicker.
    if (jumpReleased && this.launchedFromKicker && !this.popUsed && this.airTime <= T.lipPopWindow) {
      const c = Math.max(0.4, this.charge / T.chargeTime);
      this.vel.y += T.lipPopBonus * c;
      this.popUsed = true;
      events.push({ type: 'pop' });
    }
    if (input.jump) this.charge = Math.min(this.charge + dt, T.chargeTime);
    else this.charge = 0;

    // Spin.
    const spinStep = -input.steer * T.airSpinRate * dt;
    this.yaw = wrapAngle(this.yaw + spinStep);
    this.spin += spinStep;

    this.grab = this.airTime >= T.grabMinAir ? input.grab : 0;

    // Ballistics.
    this.vel.y -= T.gravity * dt;
    this.vel.addScaledVector(this.vel, -T.airDrag * this.vel.length() * dt);
    this.pos.addScaledVector(this.vel, dt);

    const hit = this.hit;
    if (!this.ground.sample(this.pos.x, this.pos.z, this.pos.y + T.probeUp, hit)) return;
    if (this.pos.y > hit.height || this.vel.dot(hit.normal) >= 0) return;
    this.land(events);
  }

  private land(events: RiderEvent[]) {
    const n = this.hit.normal;
    const vn = this.vel.dot(n);
    const impact = -vn;
    this.vel.addScaledVector(n, -vn);
    this.vel.multiplyScalar(1 - T.landingSpeedLoss * clamp(impact / 25, 0, 1));
    this.pos.y = this.hit.height;
    this.normal.copy(n);
    this.groundKind = this.hit.kind;

    // Is the board lined up with travel (forwards or fakie)?
    let aligned = true;
    const hx = this.vel.x, hz = this.vel.z;
    if (hx * hx + hz * hz > 1) {
      const velYaw = Math.atan2(-hx, -hz);
      const d = Math.abs(wrapAngle(this.yaw - velYaw));
      aligned = Math.min(d, Math.PI - d) <= T.landingTolerance;
      this.yaw = velYaw; // auto-align (fakie rides out forwards for now)
    }
    const grabbing = this.grab !== 0;
    this.grab = 0;
    this.yawRate = 0;
    this.charge = 0;

    if (grabbing || !aligned) {
      this.bail(grabbing ? 'grab' : 'sketchy', events);
    } else {
      this.state = 'grounded';
      events.push({ type: 'land' });
    }
  }

  private bail(reason: 'grab' | 'sketchy' | 'obstacle', events: RiderEvent[]) {
    this.state = 'bailed';
    this.bailTimer = T.bailDuration;
    this.grab = 0;
    this.charge = 0;
    this.yawRate = 0;
    events.push({ type: 'bail', reason });
  }

  private stepBailed(dt: number, events: RiderEvent[]) {
    this.bailTimer -= dt;
    this.vel.multiplyScalar(Math.exp(-T.bailFriction * dt));
    this.vel.y -= T.gravity * dt;
    this.pos.addScaledVector(this.vel, dt);
    let onGround = false;
    const hit = this.hit;
    if (this.ground.sample(this.pos.x, this.pos.z, this.pos.y + T.probeUp, hit) && this.pos.y <= hit.height + 0.05) {
      this.pos.y = hit.height;
      const vn = this.vel.dot(hit.normal);
      if (vn < 0) this.vel.addScaledVector(hit.normal, -vn);
      this.normal.copy(hit.normal);
      this.groundKind = hit.kind;
      onGround = true;
    }
    if (this.bailTimer <= 0 && onGround) {
      const hx = this.vel.x, hz = this.vel.z;
      if (hx * hx + hz * hz > 0.25) this.yaw = Math.atan2(-hx, -hz);
      this.state = 'grounded';
      events.push({ type: 'recover' });
    }
  }

  private collideObstacles(events: RiderEvent[]) {
    const r0 = T.riderRadius;
    for (const c of this.colliders) {
      if (this.pos.y > c.top || this.pos.y < c.bottom - 1) continue;
      const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
      const r = c.radius + r0;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      const d = Math.sqrt(d2) || 1e-4;
      const nx = dx / d, nz = dz / d;
      this.pos.x = c.x + nx * r;
      this.pos.z = c.z + nz * r;
      const vn = this.vel.x * nx + this.vel.z * nz;
      if (vn >= 0) continue;
      if (-vn > T.bailImpactSpeed && this.state !== 'bailed') {
        this.vel.x -= nx * vn * 1.3;
        this.vel.z -= nz * vn * 1.3;
        this.vel.multiplyScalar(0.3);
        this.bail('obstacle', events);
      } else {
        this.vel.x -= nx * vn * 1.2;
        this.vel.z -= nz * vn * 1.2;
        this.vel.multiplyScalar(T.bumpSpeedKeep);
      }
    }
  }

  /** Interpolated render position. */
  renderPos(alpha: number, out: Vector3) { return out.lerpVectors(this.prevPos, this.pos, alpha); }
  renderYaw(alpha: number) { return this.prevYaw + wrapAngle(this.yaw - this.prevYaw) * alpha; }
}
