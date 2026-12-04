import type { RiderInput } from '../player/rider';

/**
 * Keyboard → game actions. Arrow keys mirror WASD.
 *   W tuck · S brake/powerslide · A/D carve (spin in air)
 *   Space hold = crouch, release = ollie · Q Indy grab · E Method grab · R restart
 */
const BINDINGS: Record<string, string> = {
  KeyW: 'tuck', ArrowUp: 'tuck',
  KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'jump',
  KeyQ: 'grabIndy',
  KeyE: 'grabMethod',
  KeyR: 'restart',
};

export class Input {
  private held = new Set<string>();
  private pressed = new Set<string>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      const action = BINDINGS[e.code];
      if (!action) return;
      e.preventDefault();
      if (!e.repeat) this.pressed.add(action);
      this.held.add(action);
    });
    target.addEventListener('keyup', (e) => {
      const action = BINDINGS[e.code];
      if (action) this.held.delete(action);
    });
    target.addEventListener('blur', () => this.held.clear());
  }

  isHeld(action: string) { return this.held.has(action); }

  /** True once per key press; consumes the press. */
  consumePress(action: string) {
    const had = this.pressed.has(action);
    this.pressed.delete(action);
    return had;
  }

  /** Snapshot for one simulation step. */
  riderInput(): RiderInput {
    return {
      steer: (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0),
      tuck: this.isHeld('tuck'),
      brake: this.isHeld('brake'),
      jump: this.isHeld('jump'),
      grab: this.isHeld('grabIndy') ? 1 : this.isHeld('grabMethod') ? 2 : 0,
    };
  }
}
