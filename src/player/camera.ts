import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, lerp } from '../core/math';
import type { GroundHit, GroundQuery } from '../world/ground';
import type { Rider } from './rider';

/** Chase camera: trails the direction of travel, widens FOV with speed. */
export class ChaseCamera {
  distance = 6.5;
  height = 2.5;
  lookAhead = 5;
  private dir = new Vector3(0, 0, -1);
  private anchorY = 0;
  private fov = 70;
  private hit: GroundHit = { height: 0, normal: new Vector3(), kind: 'snow' };
  private tmp = new Vector3();
  private look = new Vector3();

  constructor(public camera: PerspectiveCamera) {}

  snap(pos: Vector3, yaw: number) {
    this.dir.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.anchorY = pos.y;
  }

  update(rider: Rider, ground: GroundQuery, pos: Vector3, yaw: number, frameDt: number) {
    const hv = this.tmp.set(rider.vel.x, 0, rider.vel.z);
    const hs = hv.length();
    const target = hs > 4 && rider.state !== 'bailed'
      ? hv.divideScalar(hs)
      : this.tmp.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.dir.lerp(target, damp(rider.state === 'airborne' ? 1.5 : 3.5, frameDt)).normalize();

    this.anchorY = lerp(this.anchorY, pos.y, damp(rider.state === 'airborne' ? 4 : 9, frameDt));
    // keep the anchor from lagging too far behind on steep fast descents
    this.anchorY = clamp(this.anchorY, pos.y - 1.5, pos.y + 4);

    const cam = this.camera.position;
    cam.set(pos.x - this.dir.x * this.distance, this.anchorY + this.height, pos.z - this.dir.z * this.distance);
    if (ground.sample(cam.x, cam.z, cam.y + 50, this.hit)) cam.y = Math.max(cam.y, this.hit.height + 1.2);

    this.look.set(pos.x + this.dir.x * this.lookAhead, pos.y + 1.0, pos.z + this.dir.z * this.lookAhead);
    this.camera.lookAt(this.look);

    const speed = rider.speed;
    this.fov = lerp(this.fov, 70 + 16 * clamp((speed - 10) / 30, 0, 1), damp(3, frameDt));
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }
}
