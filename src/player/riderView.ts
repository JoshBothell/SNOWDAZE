import {
  BoxGeometry, CircleGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3,
} from 'three';
import { damp, lerp } from '../core/math';
import type { Textures } from '../render/textures';
import type { GroundHit, GroundQuery } from '../world/ground';
import type { Rider } from './rider';
import { TUNING } from './tuning';

const WORLD_UP = new Vector3(0, 1, 0);

/**
 * Low-poly rider built from boxes (placeholder until a modelled character
 * arrives as glTF). Local space: board nose points -Z, the rider faces +X
 * (toeside).
 */
export class RiderView {
  readonly root = new Group();
  private rig = new Group();        // tumbles during bails
  private lower = new Group();      // board + legs, pivots at hips (Method tweak)
  private torso = new Group();
  private armFront = new Group();
  private armBack = new Group();
  private legFront: Mesh;
  private legBack: Mesh;
  private shadow: Mesh;

  // smoothed pose parameters
  private up = new Vector3(0, 1, 0);
  private crouch = 0;
  private indy = 0;
  private method = 0;
  private tumble = 0;
  private hit: GroundHit = { height: 0, normal: new Vector3(), kind: 'snow' };
  private m = new Matrix4();
  private f = new Vector3();
  private r = new Vector3();
  private b = new Vector3();

  constructor(tex: Textures) {
    const jacket = new MeshLambertMaterial({ map: tex.jacket });
    const pants = new MeshLambertMaterial({ map: tex.pants });
    const skin = new MeshLambertMaterial({ color: 0xe0b090 });
    const dark = new MeshLambertMaterial({ color: 0x202028 });
    const hat = new MeshLambertMaterial({ color: 0xf0c020 });

    const HIPS = 0.85;
    this.root.add(this.rig);
    this.rig.add(this.lower, this.torso);

    // Board: long axis along Z; texture's long axis follows it.
    const board = new Mesh(new BoxGeometry(1.6, 0.06, 0.32).rotateY(Math.PI / 2),
      new MeshLambertMaterial({ map: tex.board }));
    board.position.y = 0.04 - HIPS;
    this.lower.position.y = HIPS;
    this.lower.add(board);

    // Legs hang from the hips; scaled in Y for crouching.
    const legGeo = new BoxGeometry(0.17, HIPS, 0.19).translate(0, -HIPS / 2, 0);
    this.legFront = new Mesh(legGeo, pants);
    this.legBack = new Mesh(legGeo, pants);
    this.legFront.position.z = -0.22;
    this.legBack.position.z = 0.22;
    this.lower.add(this.legFront, this.legBack);

    // Torso (shoulders along the board), head, arms.
    this.torso.position.y = HIPS;
    const chest = new Mesh(new BoxGeometry(0.26, 0.6, 0.44).translate(0, 0.3, 0), jacket);
    const head = new Mesh(new BoxGeometry(0.24, 0.26, 0.24).translate(0, 0.78, 0), skin);
    const goggles = new Mesh(new BoxGeometry(0.06, 0.07, 0.22).translate(0.13, 0.8, 0), dark);
    const beanie = new Mesh(new BoxGeometry(0.26, 0.1, 0.26).translate(0, 0.94, 0), hat);
    this.torso.add(chest, head, goggles, beanie);
    const armGeo = new BoxGeometry(0.1, 0.56, 0.1).translate(0, -0.28, 0);
    for (const [arm, z] of [[this.armFront, -0.27], [this.armBack, 0.27]] as const) {
      arm.position.set(0, 0.56, z);
      arm.add(new Mesh(armGeo, jacket));
      this.torso.add(arm);
    }

    // Blob shadow (PS2-era staple), placed on the ground under the rider.
    this.shadow = new Mesh(new CircleGeometry(0.75, 12).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
    this.shadow.renderOrder = 1;
  }

  /** The shadow lives in world space; add it to the scene separately. */
  get shadowMesh() { return this.shadow; }

  update(rider: Rider, ground: GroundQuery, pos: Vector3, yaw: number, frameDt: number, jumpHeld: boolean) {
    const k = (rate: number) => damp(rate, frameDt);
    const airborne = rider.state === 'airborne';

    // Orientation: tilt with the ground when riding, upright in the air.
    const targetUp = airborne ? WORLD_UP : rider.normal;
    this.up.lerp(targetUp, k(airborne ? 3 : 12)).normalize();
    const f = this.f.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    f.addScaledVector(this.up, -f.dot(this.up)).normalize();
    const back = this.b.copy(f).negate();
    const right = this.r.crossVectors(this.up, back).normalize();
    this.m.makeBasis(right, this.up, back);
    this.root.quaternion.setFromRotationMatrix(this.m);
    this.root.position.copy(pos);

    // Pose targets.
    const charging = jumpHeld && rider.state !== 'bailed';
    const tuck = rider.state === 'grounded' && !rider.autopilot && rider.speed > TUNING.pushMaxSpeed;
    const crouchT = charging ? 1 : rider.grab ? 0.9 : tuck ? 0.35 : airborne ? 0.25 : 0.15;
    this.crouch = lerp(this.crouch, crouchT, k(10));
    this.indy = lerp(this.indy, rider.grab === 1 ? 1 : 0, k(14));
    this.method = lerp(this.method, rider.grab === 2 ? 1 : 0, k(14));
    this.tumble = lerp(this.tumble, rider.state === 'bailed' ? 1 : 0, k(rider.state === 'bailed' ? 8 : 4));

    const hips = 0.85 * (1 - 0.38 * this.crouch);
    this.lower.position.y = hips;
    this.legFront.scale.y = this.legBack.scale.y = hips / 0.85;
    this.lower.children[0].position.y = 0.04 - hips;
    this.lower.rotation.set(0.3 * this.method, 0, -0.9 * this.method);
    this.torso.position.y = hips;
    this.torso.rotation.z = -0.45 * this.crouch + 0.35 * this.method;
    // Arms: rest pose out for balance; Indy = back hand to toe edge; Method = front hand to heel edge.
    this.armFront.rotation.set(lerp(0.5, 0.2, this.method), 0, -1.3 * this.method);
    this.armBack.rotation.set(lerp(-0.5, -0.15, this.indy), 0, 1.25 * this.indy);
    this.rig.rotation.z = this.tumble * 1.35;
    this.rig.position.y = -0.3 * this.tumble;

    // Shadow: on the ground below, shrinking with height.
    if (ground.sample(pos.x, pos.z, pos.y + 1.5, this.hit)) {
      const h = Math.max(0, pos.y - this.hit.height);
      this.shadow.visible = h < 25;
      this.shadow.position.set(pos.x, this.hit.height + 0.04, pos.z);
      this.shadow.quaternion.setFromUnitVectors(WORLD_UP, this.hit.normal);
      this.shadow.scale.setScalar(Math.max(0.35, 1 - h / 20));
    } else {
      this.shadow.visible = false;
    }
  }
}
