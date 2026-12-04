import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { Session } from '../src/game/session';
import { Rider } from '../src/player/rider';
import { TEXTURE_NAMES, type Textures } from '../src/render/textures';
import { buildCourse } from '../src/world/course';
import { COURSE } from '../src/world/courseData';
import { toCourse, toWorld } from '../src/world/courseShape';
import { DT, input } from './helpers';

const textures = Object.fromEntries(TEXTURE_NAMES.map((n) => [n, new Texture()])) as Textures;

/** Dumb bot: aims at the next kicker ahead (or the centerline). */
function botSteer(rider: Rider) {
  const { along, lateral } = toCourse(rider.pos.x, rider.pos.z);
  const next = COURSE.kickers.find((k) => k.along > along + 2 && k.along < along + 90);
  const targetLat = next ? next.lateral : 0;
  const aim = toWorld(along + 35, targetLat);
  const desired = Math.atan2(-(aim.x - rider.pos.x), -(aim.z - rider.pos.z));
  let err = desired - rider.yaw;
  err = Math.atan2(Math.sin(err), Math.cos(err));
  void lateral;
  return Math.max(-1, Math.min(1, -err * 4));
}

describe('the real course', () => {
  const course = buildCourse(textures);

  it('a bot riding down the course gets air off kickers and finishes', () => {
    const rider = new Rider(course.ground, course.colliders);
    const session = new Session(rider, course.info);
    const log: string[] = [];
    session.on((e) => log.push(e.type === 'landed' ? `landed+${e.result.points}` : e.type));
    let kickerLaunches = 0;
    let maxSpeed = 0;
    for (let t = 0; t < 180 && !session.finished; t += DT) {
      const events = rider.step === undefined ? [] : [];
      void events;
      const wasAir = rider.state === 'airborne';
      session.step(DT, input({ tuck: true, steer: rider.state === 'grounded' ? botSteer(rider) : 0 }));
      if (!wasAir && rider.state === 'airborne' && rider.groundKind === 'kicker') kickerLaunches++;
      maxSpeed = Math.max(maxSpeed, rider.speed);
    }
    console.log({ time: session.time.toFixed(1), score: session.score.total, kickerLaunches, maxSpeed: maxSpeed.toFixed(1), events: log.join(' ') });
    expect(session.finished).toBe(true);
    expect(kickerLaunches).toBeGreaterThanOrEqual(5);
    expect(session.score.total).toBeGreaterThan(500);
    expect(maxSpeed).toBeLessThan(55);
  });
});
