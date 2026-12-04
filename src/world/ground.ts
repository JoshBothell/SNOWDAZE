import { Vector3 } from 'three';

export type SurfaceKind = 'snow' | 'kicker';

export interface GroundHit {
  /** World-space Y of the surface directly below the probe. */
  height: number;
  /** Unit surface normal (always pointing up-ish). */
  normal: Vector3;
  kind: SurfaceKind;
}

/**
 * Anything the rider can stand on. `sample` casts a ray straight down from
 * (x, fromY, z) and fills `out` with the first surface it hits.
 */
export interface GroundQuery {
  sample(x: number, z: number, fromY: number, out: GroundHit): boolean;
}

/**
 * Analytic ground from a height function. Used by tests (and handy for
 * prototyping); ignores `fromY` and always returns the surface.
 */
export class HeightfieldGround implements GroundQuery {
  constructor(
    private heightAt: (x: number, z: number) => number,
    private kindAt: (x: number, z: number) => SurfaceKind = () => 'snow',
  ) {}

  sample(x: number, z: number, _fromY: number, out: GroundHit): boolean {
    const e = 0.05;
    const h = this.heightAt(x, z);
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    out.height = h;
    out.normal.set(-dx, 1, -dz).normalize();
    out.kind = this.kindAt(x, z);
    return true;
  }
}
