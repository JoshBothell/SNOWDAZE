import {
  BackSide, Color, DirectionalLight, Float32BufferAttribute, Fog, HemisphereLight, Mesh, MeshBasicMaterial,
  PerspectiveCamera, Scene, SphereGeometry, WebGLRenderer,
} from 'three';
import { CONFIG } from '../config';

/**
 * Renderer with a PS2/GameCube-era look: fixed low internal resolution
 * upscaled by the browser, no MSAA, distance fog, gradient sky dome,
 * simple hemisphere + sun lighting (no shadow maps; the rider gets a blob).
 */
export function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  if (CONFIG.pixelatedUpscale) canvas.classList.add('pixelated');

  const scene = new Scene();
  const horizon = new Color(CONFIG.skyHorizon);
  scene.background = horizon;
  scene.fog = new Fog(horizon, CONFIG.fogNear, CONFIG.fogFar);

  const camera = new PerspectiveCamera(70, 4 / 3, 0.1, 1500);

  scene.add(new HemisphereLight(0xe8f0ff, 0x7d8fb0, 2.2));
  const sun = new DirectionalLight(0xfff1dc, 2.0);
  sun.position.set(0.5, 1, 0.35);
  scene.add(sun);

  // Gradient sky dome (vertex colors), follows the camera.
  const skyGeo = new SphereGeometry(1000, 16, 10);
  const top = new Color(CONFIG.skyTop);
  const colors: number[] = [];
  const pos = skyGeo.getAttribute('position');
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, pos.getY(i) / 1000);
    c.copy(horizon).lerp(top, Math.pow(t, 0.6));
    colors.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const sky = new Mesh(skyGeo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  scene.add(sky);

  function resize() {
    const aspect = window.innerWidth / window.innerHeight;
    const h = CONFIG.internalHeight;
    renderer.setSize(Math.round(h * aspect), h, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    renderer, scene, camera,
    render() {
      sky.position.copy(camera.position);
      renderer.render(scene, camera);
    },
  };
}
