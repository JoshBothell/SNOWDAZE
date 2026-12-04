import { BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { GroundHit, GroundQuery, SurfaceKind } from './ground';

/**
 * Ground made of arbitrary triangle meshes, accelerated with a BVH.
 * This is what makes hand-authored (e.g. Blender/glTF) level geometry work:
 * any mesh registered here becomes rideable.
 *
 * Geometry must already be in WORLD space (identity transform).
 */
export class BVHGround implements GroundQuery {
  private entries: { bvh: MeshBVH; kind: SurfaceKind }[] = [];
  private ray = new Ray(new Vector3(), new Vector3(0, -1, 0));

  add(geometry: BufferGeometry, kind: SurfaceKind) {
    this.entries.push({ bvh: new MeshBVH(geometry), kind });
  }

  sample(x: number, z: number, fromY: number, out: GroundHit): boolean {
    this.ray.origin.set(x, fromY, z);
    let best = Infinity;
    for (const e of this.entries) {
      const hit = e.bvh.raycastFirst(this.ray, DoubleSide);
      if (hit && hit.distance < best && hit.face) {
        best = hit.distance;
        out.height = hit.point.y;
        out.normal.copy(hit.face.normal);
        if (out.normal.y < 0) out.normal.negate();
        out.kind = e.kind;
      }
    }
    return best < Infinity;
  }
}
