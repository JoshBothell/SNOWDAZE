/**
 * Fixed-timestep game loop. The simulation always advances in exact `1/hz`
 * steps (deterministic, frame-rate independent feel); rendering happens once
 * per animation frame with `alpha` in [0,1) for interpolating between the last
 * two sim states.
 */
export function startLoop(
  hz: number,
  step: (dt: number) => void,
  render: (alpha: number, frameDt: number) => void,
) {
  const dt = 1 / hz;
  const maxSteps = Math.ceil(hz / 10); // never simulate more than 100 ms per frame
  let acc = 0;
  let last = performance.now();
  function frame(now: number) {
    const frameDt = Math.min((now - last) / 1000, 0.1);
    last = now;
    acc += frameDt;
    let n = 0;
    while (acc >= dt && n < maxSteps) { step(dt); acc -= dt; n++; }
    if (n >= maxSteps) acc = 0;
    render(acc / dt, frameDt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
