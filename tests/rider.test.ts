import { afterEach, describe, expect, it } from 'vitest';
import { Rider } from '../src/player/rider';
import { TUNING } from '../src/player/tuning';
import { HeightfieldGround } from '../src/world/ground';
import { DT, flat, input, origin, run, slope } from './helpers';

const saved = { ...TUNING };
afterEach(() => Object.assign(TUNING, saved));

describe('riding a straight slope', () => {
  it('accelerates toward a terminal speed below the cap', () => {
    const rider = new Rider(slope(18));
    rider.reset(origin(), 0);
    run(rider, 5, input());
    const at5 = rider.speed;
    run(rider, 25, input());
    const at30 = rider.speed;
    run(rider, 5, input());
    const at35 = rider.speed;
    expect(at5).toBeGreaterThan(10);
    expect(at30).toBeGreaterThan(at5);
    expect(Math.abs(at35 - at30)).toBeLessThan(1); // ~terminal
    expect(at35).toBeLessThan(TUNING.maxSpeed);
    expect(rider.state).toBe('grounded');
  });

  it('tucking reaches a higher top speed than cruising', () => {
    const cruise = new Rider(slope(18));
    const tuck = new Rider(slope(18));
    cruise.reset(origin(), 0);
    tuck.reset(origin(), 0);
    run(cruise, 30, input());
    run(tuck, 30, input({ tuck: true }));
    expect(tuck.speed).toBeGreaterThan(cruise.speed + 3);
  });

  it('braking slows the rider down', () => {
    const rider = new Rider(slope(18));
    rider.reset(origin(), 0, 25);
    run(rider, 1.5, input({ brake: true }));
    expect(rider.speed).toBeLessThan(15);
  });
});

describe('carving', () => {
  /** Turn the same total angle with a given steer strength, then ride straight. */
  function turn(steer: number) {
    TUNING.dragCruise = 0;
    TUNING.snowFriction = 0;
    const rider = new Rider(flat());
    rider.reset(origin(), 0, 25);
    const target = 1.2; // radians, ~70°
    let guard = 0;
    while (Math.abs(rider.yaw) < target && guard++ < 10000) rider.step(DT, input({ steer }));
    run(rider, 1.0, input()); // let velocity line up with the board
    return rider.speed;
  }

  it('sharp turns bleed much more speed than gentle carves', () => {
    const sharp = turn(1);
    const gentle = turn(0.25);
    expect(sharp).toBeLessThan(gentle - 3);
    expect(gentle).toBeGreaterThan(25 * 0.95); // gentle carves are nearly free
  });

  it('velocity follows the board heading after a carve', () => {
    const rider = new Rider(flat());
    rider.reset(origin(), 0, 20);
    run(rider, 0.5, input({ steer: 0.4 }));
    run(rider, 1.0, input());
    const velYaw = Math.atan2(-rider.vel.x, -rider.vel.z);
    expect(Math.abs(velYaw - rider.yaw)).toBeLessThan(0.05);
  });
});

describe('jumping', () => {
  // 10° slope with a kicker: 9 m ramp rising to 2.5 m (t^2 profile), then a drop.
  const pitch = Math.tan((10 * Math.PI) / 180);
  const start = -40, len = 9, height = 2.5;
  const ramp = (z: number) => {
    const t = (start - z) / len; // 0 at ramp start, 1 at lip (going -Z)
    return t > 0 && t <= 1 ? height * t * t : 0;
  };
  const ground = new HeightfieldGround(
    (_x, z) => z * pitch + ramp(z),
    (_x, z) => (ramp(z) > 0 ? 'kicker' : 'snow'),
  );

  it('a kicker launches the rider into the air', () => {
    const rider = new Rider(ground);
    rider.reset(origin(), 0, 20);
    const events = run(rider, 6, input());
    const takeoff = events.find((e) => e.type === 'takeoff');
    expect(takeoff).toEqual({ type: 'takeoff', fromKicker: true });
    expect(events.some((e) => e.type === 'land')).toBe(true);
  });

  it('a charged ollie jumps higher than a tap', () => {
    function apex(chargeSeconds: number) {
      const rider = new Rider(flat());
      rider.reset(origin(), 0, 10);
      run(rider, chargeSeconds, input({ jump: true }));
      rider.step(DT, input());
      let maxY = 0;
      for (let i = 0; i < 240; i++) { rider.step(DT, input()); maxY = Math.max(maxY, rider.pos.y); }
      return maxY;
    }
    expect(apex(0.5)).toBeGreaterThan(apex(0.02) + 0.5);
  });

  it('landing with a grab held is a bail', () => {
    const rider = new Rider(flat());
    rider.reset(origin(), 0, 10);
    run(rider, 0.5, input({ jump: true }));
    const events = run(rider, 2, input({ grab: 1 }));
    expect(events).toContainEqual({ type: 'bail', reason: 'grab' });
    expect(rider.state).toBe('bailed');
  });
});

describe('obstacles', () => {
  it('a head-on hit causes a bail, a glancing one just costs speed', () => {
    const headOn = new Rider(flat(), [{ x: 0, z: -10, radius: 0.6, bottom: -1, top: 6 }]);
    headOn.reset(origin(), 0, 25);
    expect(run(headOn, 1, input())).toContainEqual({ type: 'bail', reason: 'obstacle' });

    const glance = new Rider(flat(), [{ x: 0.9, z: -10, radius: 0.6, bottom: -1, top: 6 }]);
    glance.reset(origin(), 0, 25);
    const events = run(glance, 1, input());
    expect(events.some((e) => e.type === 'bail')).toBe(false);
    expect(glance.speed).toBeLessThan(24);
  });
});
