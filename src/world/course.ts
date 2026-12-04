import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute,
  Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Object3D, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, smoothstep } from '../core/math';
import type { CourseInfo } from '../game/session';
import type { Collider, Rider } from '../player/rider';
import type { Textures } from '../render/textures';
import { BVHGround } from './bvhGround';
import { COURSE, KICKER_SIZES } from './courseData';
import { downhillYaw, height, toCourse, toWorld } from './courseShape';

export interface Course {
  root: Group;
  ground: BVHGround;
  colliders: Collider[];
  info: CourseInfo;
}

/** Meters of world space covered by one repeat of a tiling texture. */
const SNOW_TILE = 6;

export function buildCourse(tex: Textures): Course {
  const root = new Group();
  const ground = new BVHGround();
  const colliders: Collider[] = [];

  // --- Terrain ---------------------------------------------------------------
  const terrain = buildTerrain();
  root.add(new Mesh(terrain, new MeshLambertMaterial({ map: tex.snow, vertexColors: true })));
  ground.add(terrain, 'snow');

  // --- Kickers -----------------------------------------------------------------
  const kickers = buildKickers();
  root.add(new Mesh(kickers, new MeshLambertMaterial({ map: tex.kicker, vertexColors: true, side: DoubleSide })));
  ground.add(kickers, 'kicker');

  // --- Trees -------------------------------------------------------------------
  const r = rng(1234);
  const trees: { x: number; y: number; z: number; scale: number }[] = [];
  for (const t of COURSE.trees) {
    const p = toWorld(t.along, t.lateral);
    trees.push({ ...p, scale: t.scale });
    colliders.push({ x: p.x, z: p.z, radius: 0.9 * t.scale, bottom: p.y - 1, top: p.y + 7 * t.scale });
  }
  // Tree lines on the banks. The lower ones are reachable, so they collide.
  for (let along = -30; along < COURSE.length + COURSE.runout; along += 7) {
    for (const side of [-1, 1]) {
      const lat = side * (COURSE.halfWidth + 11 + r() * 8);
      const p = toWorld(along + r() * 5, Math.max(-49.5, Math.min(49.5, lat)));
      trees.push({ ...p, scale: 0.9 + r() * 0.7 });
      if (r() < 0.35) {
        const p2 = toWorld(along + r() * 5, side * (COURSE.halfWidth + 5 + r() * 4));
        const scale = 0.7 + r() * 0.5;
        trees.push({ ...p2, scale });
        colliders.push({ x: p2.x, z: p2.z, radius: 0.9 * scale, bottom: p2.y - 1, top: p2.y + 7 * scale });
      }
    }
  }
  root.add(...buildTrees(trees, tex, r));

  // --- Rocks -------------------------------------------------------------------
  const rockGeos: BufferGeometry[] = [];
  for (const rk of COURSE.rocks) {
    const p = toWorld(rk.along, rk.lateral);
    rockGeos.push(rockGeometry(rk.size, p, r));
    colliders.push({ x: p.x, z: p.z, radius: rk.size * 0.85, bottom: p.y - 1, top: p.y + rk.size * 0.5 });
  }
  const rocks = mergeGeometries(rockGeos)!;
  rocks.computeVertexNormals();
  root.add(new Mesh(rocks, new MeshLambertMaterial({ map: tex.rock, flatShading: true })));

  // --- Finish gate -------------------------------------------------------------
  root.add(buildFinishGate(tex));

  // --- Course info for the session ---------------------------------------------
  const spawn = toWorld(COURSE.spawnAlong, 0);
  const limit = COURSE.meshHalfWidth - 2;
  const info: CourseInfo = {
    spawn: { pos: new Vector3(spawn.x, spawn.y, spawn.z), yaw: downhillYaw(COURSE.spawnAlong) },
    finishZ: -COURSE.length,
    clampRider(rider: Rider) {
      const c = toCourse(rider.pos.x, rider.pos.z);
      if (Math.abs(c.lateral) > limit) {
        rider.pos.x -= c.lateral - Math.sign(c.lateral) * limit;
        if (Math.sign(rider.vel.x) === Math.sign(c.lateral)) rider.vel.x = 0;
      }
    },
    isOutOfBounds(rider: Rider) {
      const c = toCourse(rider.pos.x, rider.pos.z);
      return rider.pos.y < height(c.along, c.lateral) - 5;
    },
    nearestSafeSpot(rider: Rider) {
      const along = Math.max(0, toCourse(rider.pos.x, rider.pos.z).along);
      const p = toWorld(along, 0);
      return { pos: new Vector3(p.x, p.y, p.z), yaw: downhillYaw(along) };
    },
  };

  return { root, ground, colliders, info };
}

// -----------------------------------------------------------------------------

function buildTerrain() {
  const step = 3, latStep = 2.5;
  const alongStart = -30, alongEnd = COURSE.length + COURSE.runout;
  const rows = Math.ceil((alongEnd - alongStart) / step) + 1;
  const cols = Math.round((2 * COURSE.meshHalfWidth) / latStep) + 1;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const r = rng(77);
  const hw = COURSE.halfWidth;
  for (let i = 0; i < rows; i++) {
    const along = alongStart + i * step;
    for (let j = 0; j < cols; j++) {
      const lat = -COURSE.meshHalfWidth + j * latStep;
      const p = toWorld(along, lat);
      pos.push(p.x, p.y, p.z);
      uv.push(lat / SNOW_TILE, along / SNOW_TILE);
      const a = Math.abs(lat);
      const bank = smoothstep(hw, hw + 8, a);
      const edge = a > hw - 1.2 && a < hw + 1.2 ? 1 : 0; // piste edge marker
      const v = 1 - r() * 0.05;
      col.push(
        v * (1 - bank * 0.12 - edge * 0.25),
        v * (1 - bank * 0.07 - edge * 0.15),
        v * (1 - edge * 0.02),
      );
    }
  }
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols + 1, d = a + cols;
      idx.push(a, b, c, a, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildKickers() {
  const pos: number[] = [], uv: number[] = [], col: number[] = [];
  const LIP = [1.0, 0.5, 0.12], SIDE = [0.82, 0.88, 0.97], TOP = [1, 1, 1];
  const tri = (p: number[][], t: number[][], c: number[]) => {
    for (let k = 0; k < 3; k++) { pos.push(...p[k]); uv.push(...t[k]); col.push(...c); }
  };
  const quad = (a: number[], b: number[], c: number[], d: number[], ta: number[], tb: number[], tc: number[], td: number[], color: number[]) => {
    tri([a, b, c], [ta, tb, tc], color);
    tri([a, c, d], [ta, tc, td], color);
  };

  const NT = 10, NW = 4, SINK = 0.4;
  for (const k of COURSE.kickers) {
    const { width, length, height: H } = KICKER_SIZES[k.size];
    const top = (ti: number, wj: number) => {
      const t = ti / NT, along = k.along + t * length, lat = k.lateral - width / 2 + (wj / NW) * width;
      const p = toWorld(along, lat);
      return [p.x, p.y + H * t * t - (ti === 0 ? 0.05 : 0), p.z];
    };
    const bottom = (ti: number, wj: number) => {
      const t = ti / NT, along = k.along + t * length, lat = k.lateral - width / 2 + (wj / NW) * width;
      const p = toWorld(along, lat);
      return [p.x, height(along, lat) - SINK, p.z];
    };
    const uvTop = (ti: number, wj: number) => [(wj / NW) * width / 4, (ti / NT) * length / 4];
    // ramp surface
    for (let i = 0; i < NT; i++) {
      for (let j = 0; j < NW; j++) {
        const color = i >= NT - 1 ? LIP : TOP;
        quad(top(i, j), top(i, j + 1), top(i + 1, j + 1), top(i + 1, j),
          uvTop(i, j), uvTop(i, j + 1), uvTop(i + 1, j + 1), uvTop(i + 1, j), color);
      }
    }
    // side walls
    for (const j of [0, NW]) {
      for (let i = 0; i < NT; i++) {
        const u0 = (i / NT) * length / 4, u1 = ((i + 1) / NT) * length / 4;
        quad(bottom(i, j), bottom(i + 1, j), top(i + 1, j), top(i, j),
          [u0, 0], [u1, 0], [u1, H / 4], [u0, H / 4], SIDE);
      }
    }
    // back (drop) wall below the lip
    for (let j = 0; j < NW; j++) {
      const u0 = (j / NW) * width / 4, u1 = ((j + 1) / NW) * width / 4;
      quad(bottom(NT, j), bottom(NT, j + 1), top(NT, j + 1), top(NT, j),
        [u0, 0], [u1, 0], [u1, H / 4], [u0, H / 4], SIDE);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function buildTrees(list: { x: number; y: number; z: number; scale: number }[], tex: Textures, r: () => number) {
  const trunkGeo = new CylinderGeometry(0.22, 0.3, 1.8, 5).translate(0, 0.9, 0);
  const foliageGeo = mergeGeometries([
    new ConeGeometry(2.1, 3.0, 6).translate(0, 2.8, 0),
    new ConeGeometry(1.6, 2.6, 6).translate(0, 4.2, 0),
    new ConeGeometry(1.0, 2.2, 6).translate(0, 5.5, 0),
  ])!;
  const trunk = new InstancedMesh(trunkGeo, new MeshLambertMaterial({ map: tex.bark }), list.length);
  const foliage = new InstancedMesh(foliageGeo, new MeshLambertMaterial({ map: tex.foliage, flatShading: true }), list.length);
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), p = new Vector3(), up = new Vector3(0, 1, 0);
  const tint = new Color();
  list.forEach((t, i) => {
    q.setFromAxisAngle(up, r() * Math.PI * 2);
    s.setScalar(t.scale);
    p.set(t.x, t.y - 0.3, t.z);
    m.compose(p, q, s);
    trunk.setMatrixAt(i, m);
    foliage.setMatrixAt(i, m);
    const v = 0.85 + r() * 0.3;
    foliage.setColorAt(i, tint.setRGB(v, v * (0.95 + r() * 0.1), v));
  });
  return [trunk, foliage];
}

function rockGeometry(size: number, at: { x: number; y: number; z: number }, r: () => number) {
  const g = new IcosahedronGeometry(size, 0);
  const posAttr = g.getAttribute('position');
  const seed = r() * 1000;
  // Jitter by a hash of the vertex position so shared corners move together.
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    const k = 0.8 + (h - Math.floor(h)) * 0.4;
    posAttr.setXYZ(i, x * k, y * k * 0.75, z * k);
  }
  g.rotateY(r() * Math.PI);
  g.translate(at.x, at.y - size * 0.25, at.z);
  return g;
}

function buildFinishGate(tex: Textures) {
  const gate = new Object3D();
  const along = COURSE.length;
  const span = COURSE.halfWidth - 1;
  const center = toWorld(along, 0);
  gate.position.set(center.x, 0, center.z);
  gate.rotation.y = downhillYaw(along);
  const poleMat = new MeshLambertMaterial({ color: 0xd02030 });
  const bannerH = span / 2; // 4:1, matching finish.png (128x32)
  const groundTop = Math.max(height(along, -span), height(along, span), center.y);
  const bannerY = groundTop + 6 + bannerH / 2; // bottom edge 6 m above the snow
  for (const side of [-1, 1]) {
    const base = height(along, side * span) - 0.5;
    const top = bannerY + bannerH / 2;
    const pole = new Mesh(new CylinderGeometry(0.35, 0.35, top - base, 6), poleMat);
    pole.position.set(side * span, (top + base) / 2, 0);
    gate.add(pole);
  }
  const banner = new Mesh(new BoxGeometry(span * 2, bannerH, 0.3), new MeshLambertMaterial({ map: tex.finish }));
  banner.position.set(0, bannerY, 0);
  gate.add(banner);
  return gate;
}
