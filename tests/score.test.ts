import { describe, expect, it } from 'vitest';
import { AirScore, SCORING } from '../src/game/score';
import { Session } from '../src/game/session';
import { Rider } from '../src/player/rider';
import { DT, flat, input, origin, run } from './helpers';

describe('air scoring', () => {
  function fly(seconds: number, grab: 0 | 1) {
    const s = new AirScore();
    s.takeoff();
    for (let t = 0; t < seconds; t += DT) s.tick(DT, grab);
    return s.land()!.points;
  }

  it('short hops score nothing', () => {
    expect(fly(SCORING.minAirTime - 0.05, 0)).toBe(0);
  });

  it('grabbing doubles points accrued while held', () => {
    const plain = fly(2, 0);
    const grabbed = fly(2, 1);
    expect(plain).toBeGreaterThan(100);
    expect(grabbed).toBeCloseTo(plain * SCORING.grabMultiplier, -1);
  });

  it('bailing throws away pending points', () => {
    const s = new AirScore();
    s.takeoff();
    for (let t = 0; t < 2; t += DT) s.tick(DT, 1);
    expect(s.bail()).toBeGreaterThan(0);
    expect(s.total).toBe(0);
  });
});

describe('session', () => {
  const course = { spawn: { pos: origin(), yaw: 0 }, finishZ: -1e9 };

  function ollie(grab: 0 | 1) {
    const session = new Session(new Rider(flat()), course);
    session.rider.reset(origin(), 0, 10);
    const s = (secs: number, inp: ReturnType<typeof input>) => {
      for (let t = 0; t < secs; t += DT) session.step(DT, inp);
    };
    s(0.5, input({ jump: true }));
    s(0.3, input());
    s(0.5, input({ grab }));
    s(1.5, input());
    return session;
  }

  it('clean landing banks airtime points', () => {
    const session = ollie(0);
    expect(session.score.total).toBeGreaterThan(0);
  });

  it('releasing the grab before landing banks doubled points', () => {
    expect(ollie(1).score.total).toBeGreaterThan(ollie(0).score.total);
  });

  it('landing while grabbing voids the jump', () => {
    const session = new Session(new Rider(flat()), course);
    session.rider.reset(origin(), 0, 10);
    for (let t = 0; t < 0.5; t += DT) session.step(DT, input({ jump: true }));
    for (let t = 0; t < 2; t += DT) session.step(DT, input({ grab: 1 }));
    expect(session.score.total).toBe(0);
    expect(session.rider.state).toBe('bailed');
  });

  it('crossing the finish line ends the run', () => {
    const rider = new Rider(flat());
    const session = new Session(rider, { ...course, finishZ: -20 });
    rider.reset(origin(), 0, 15);
    run(rider, 0, input());
    for (let t = 0; t < 3; t += DT) session.step(DT, input({ tuck: true }));
    expect(session.finished).toBe(true);
    expect(rider.autopilot).toBe(true);
  });
});
