import { Vector3 } from 'three';
import { CONFIG } from './config';
import { Input } from './core/input';
import { startLoop } from './core/loop';
import { Session } from './game/session';
import { ChaseCamera } from './player/camera';
import { Rider } from './player/rider';
import { RiderView } from './player/riderView';
import { TUNING } from './player/tuning';
import { createRenderer } from './render/renderer';
import { loadTextures } from './render/textures';
import { Hud } from './ui/hud';
import { buildCourse } from './world/course';

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const gfx = createRenderer(canvas);
  const textures = await loadTextures();

  const course = buildCourse(textures);
  gfx.scene.add(course.root);

  const rider = new Rider(course.ground, course.colliders);
  const session = new Session(rider, course.info);
  const view = new RiderView(textures);
  gfx.scene.add(view.root, view.shadowMesh);

  const chase = new ChaseCamera(gfx.camera);
  chase.snap(rider.pos, rider.yaw);
  const hud = new Hud(document.getElementById('hud')!);
  session.on((e) => hud.handle(e));

  const input = new Input();
  const renderPos = new Vector3();

  startLoop(
    CONFIG.simHz,
    (dt) => {
      if (input.consumePress('restart')) {
        session.restart();
        hud.reset();
        chase.snap(rider.pos, rider.yaw);
      }
      session.step(dt, input.riderInput());
    },
    (alpha, frameDt) => {
      rider.renderPos(alpha, renderPos);
      const yaw = rider.renderYaw(alpha);
      view.update(rider, course.ground, renderPos, yaw, frameDt, input.isHeld('jump'));
      chase.update(rider, course.ground, renderPos, yaw, frameDt);
      hud.update(session, frameDt);
      gfx.render();
    },
  );

  // Handy for tuning from the devtools console, e.g. TUNING.carveCost = 1.2
  Object.assign(window, { TUNING, __game: { session, rider, course, gfx } });
}

boot();
