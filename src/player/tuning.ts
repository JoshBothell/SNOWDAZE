/**
 * EVERY constant that shapes how riding feels lives here.
 * Units: meters, seconds, radians. In the browser this object is exposed as
 * `window.TUNING`, so you can tweak values live from the devtools console.
 */
export const TUNING = {
  /** Arcade gravity: heavier than Earth (9.81) for snappier arcs. */
  gravity: 16,

  // --- Speed on the ground -------------------------------------------------
  /** Quadratic air drag coefficient while riding normally / tucked (W). */
  dragCruise: 0.0048,
  dragTuck: 0.0026,
  /** Coulomb snow friction coefficient (x gravity x normal.y). */
  snowFriction: 0.03,
  /** Tuck also pushes you along when slow (skating off the start). */
  pushAccel: 5,
  pushMaxSpeed: 9,
  /** Extra deceleration while braking (S). */
  brakeDecel: 14,
  maxSpeed: 50,

  // --- Steering / carving ------------------------------------------------------
  /** Max yaw rate (rad/s) when slow, and when at/above turnRateSpeedRef. */
  turnRateLow: 2.6,
  turnRateHigh: 1.35,
  turnRateSpeedRef: 35,
  /** Braking (S) lets you swing the board around harder: a powerslide. */
  brakeTurnBonus: 1.5,
  /** How fast yaw rate approaches its target (1/s). Lower = heavier board. */
  yawResponse: 5,
  /** How fast sideways velocity bleeds away (1/s): edge grip. */
  edgeGrip: 7,
  brakeGrip: 2.5,
  /** Grip fades out between these ground-normal Y values (1 = flat, 0.5 = 60° wall). */
  gripFullNormalY: 0.8,
  gripLossNormalY: 0.45,
  /** Carving below this yaw rate (rad/s) costs no speed... */
  freeCarveRate: 0.6,
  /** ...above it, speed is lost at carveCost * excess^2 * speed per second. */
  carveCost: 0.9,

  // --- Ground contact ----------------------------------------------------------
  /** Ground probe starts this far above the rider. */
  probeUp: 2.5,
  /** If ground falls away by more than this in one step, you're airborne. */
  snapDistance: 0.35,
  /** Velocity away from the surface (m/s) that pops you off crests. */
  launchNormalSpeed: 2.5,

  // --- Jumping -------------------------------------------------------------------
  /** Hold Space this long for a full-strength ollie. */
  chargeTime: 0.5,
  ollieMin: 3.5,
  ollieMax: 7.5,
  /** Release Space within this window after leaving a kicker lip for a pop. */
  lipPopWindow: 0.2,
  /** Pop strength (m/s, scaled by charge, min 40%). */
  lipPopBonus: 4,

  // --- Air ---------------------------------------------------------------------
  airDrag: 0.0015,
  /** A/D in the air spins the rider (rad/s). */
  airSpinRate: 5.5,
  /** Grabs only start after this much airtime. */
  grabMinAir: 0.12,
  /** Fraction of speed lost on a hard landing (scaled by impact). */
  landingSpeedLoss: 0.08,
  /** Board must be within this angle of the travel direction (or fakie) to land. */
  landingTolerance: (55 * Math.PI) / 180,

  // --- Obstacles / bails ---------------------------------------------------------
  riderRadius: 0.45,
  /** Head-on impact speed into an obstacle that causes a bail. */
  bailImpactSpeed: 13,
  /** Speed kept after glancing off an obstacle. */
  bumpSpeedKeep: 0.8,
  bailDuration: 1.4,
  bailFriction: 2.2,
};

export type Tuning = typeof TUNING;
