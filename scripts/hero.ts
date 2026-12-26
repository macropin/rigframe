/**
 * Draws the README's pictures (./pictures.ts): frames as built, standing on a bench.
 *
 *   node --import ./scripts/ts-hooks.mjs scripts/hero.ts [frames] [picture ...]
 *
 * The parts are tessellated by brepjs and drawn by three.js in headless Chrome, as the
 * previews are (./headless.ts), but lit to look made rather than drawn: each kind of part in
 * a finish of its own, no edges, a key light, a sky and the bench filling the frame. A
 * picture is the average of `frames` frames. Each moves the key light within its disc, takes
 * the sky's light from another direction and shifts the camera by under a pixel, so together
 * they give soft shadows, the shade the sky casts into every groove and corner, and smooth
 * edges. The directions are a fixed sequence, so an unchanged frame gives a byte-identical
 * picture.
 *
 * The finishes are only for the pictures.
 */
import './kernel.mjs';

import { execFileSync } from 'node:child_process';
import { getBounds } from 'brepjs';

import { faces, inChrome } from './headless.js';
import { pictures, type Drawn, type Picture } from './pictures.js';

const frames = Number(process.argv[2] ?? 64);
if (!Number.isInteger(frames) || frames < 1) throw new Error(`frames: a whole number, 1 or more, not ${process.argv[2]}`);
const names = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(pictures);
for (const name of names) if (!pictures[name]) throw new Error(`no picture ${name}: one of ${Object.keys(pictures).join(', ')}`);
/** Finer than the previews' tessellation, so the rounded corners stay round this close. */
const TOLERANCE = { linear: 0.03, angular: 0.08 };

/** How a part looks: its colour, and how rough and how metallic its surface is. */
interface Finish {
  readonly colour: string;
  readonly roughness: number;
  readonly metalness: number;
  /** How much of the room it reflects; the scene's `environment` where not given. */
  readonly env?: number;
}

/** One per kind of part: plates printed in charcoal, posts in an accent colour, panels lighter, the hardware steel. */
const FINISHES: Record<Drawn['kind'], Finish> = {
  plate: { colour: '#4b4c4e', roughness: 0.46, metalness: 0 },
  post: { colour: '#4682b4', roughness: 0.46, metalness: 0 },
  panel: { colour: '#a4a9ae', roughness: 0.58, metalness: 0 },
  steel: { colour: '#c4c8cd', roughness: 0.3, metalness: 1, env: 1.1 },
};

/** How the pictures are lit. */
const SCENE = {
  /** The camera's vertical field of view, degrees: long, so a box keeps its shape. */
  fov: 20,
  bench: { colour: '#d9d5cd', roughness: 0.92 },
  /** The key light, warm: from the front left, high; `spread` is the angular radius of its disc, degrees. */
  key: { from: [-0.5, -0.85, 1.25], colour: '#fff1e2', intensity: 2.2, spread: 4 },
  /** The sky, cool: a light from each direction above `minElevation` (degrees), one per frame. */
  sky: { colour: '#e8eefa', intensity: 2.4, minElevation: 12 },
  /** How much of the room's light every part takes, unshaded. */
  environment: 0.25,
  exposure: 1.2,
  /** How much the corners are darkened. */
  vignette: 0.22,
};

/** What the page draws: a picture's parts, tessellated, and their bounds, the lowest standing on the bench. */
function sceneOf({ parts, view, fill }: Picture) {
  const kinds = Object.keys(FINISHES);
  const drawn = parts();
  const bounds = drawn.map((p) => getBounds(p.shape));
  const least = (k: 'xMin' | 'yMin' | 'zMin') => Math.min(...bounds.map((b) => b[k]));
  const most = (k: 'xMax' | 'yMax' | 'zMax') => Math.max(...bounds.map((b) => b[k]));
  return {
    ...SCENE,
    view,
    fill,
    frames,
    finishes: Object.values(FINISHES),
    min: [least('xMin'), least('yMin'), least('zMin')],
    max: [most('xMax'), most('yMax'), most('zMax')],
    parts: drawn.map((p) => ({ finish: kinds.indexOf(p.kind), ...faces(p.shape, TOLERANCE.linear, TOLERANCE.angular) })),
  };
}

// The page draws the scene: each frame into a float target, averaged into another, and the
// average tone-mapped to the canvas.
const PAGE = /* html */ `<!doctype html>
<html><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js"}}</script>
</head><body><script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from '/three/examples/jsm/environments/RoomEnvironment.js';

const S = await (await fetch('/scene')).json();
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const [W, H] = [innerWidth, innerHeight];
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = S.exposure;
document.body.appendChild(renderer.domElement);

const world = new THREE.Scene();
const room = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const materials = S.finishes.map((f) => new THREE.MeshStandardMaterial({
  color: f.colour, roughness: f.roughness, metalness: f.metalness, envMap: room, envMapIntensity: f.env ?? S.environment,
}));
for (const part of S.parts) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes(part.position)), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bytes(part.normal)), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(bytes(part.index)), 1));
  const m = new THREE.Mesh(g, materials[part.finish]);
  m.castShadow = m.receiveShadow = true;
  world.add(m);
}
const bench = new THREE.Mesh(
  new THREE.PlaneGeometry(40000, 40000),
  new THREE.MeshStandardMaterial({ color: S.bench.colour, roughness: S.bench.roughness, envMap: room, envMapIntensity: S.environment }),
);
bench.position.z = S.min[2] - 0.05;
bench.receiveShadow = true;
world.add(bench);

const box = new THREE.Box3(new THREE.Vector3(...S.min), new THREE.Vector3(...S.max));
const centre = box.getCenter(new THREE.Vector3());
const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
const lowest = Math.sin(THREE.MathUtils.degToRad(S.sky.minElevation));

/** A light that casts shadows, its shadow camera round the parts and deep enough to reach the bench. */
function shadowLight({ colour, intensity }, size, normalBias) {
  const light = new THREE.DirectionalLight(colour, intensity);
  light.castShadow = true;
  light.shadow.mapSize.set(size, size);
  const r = radius * 1.02;
  Object.assign(light.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 2 * radius + 10 + (box.max.z - box.min.z) / lowest });
  light.shadow.bias = -0.0001;
  light.shadow.normalBias = normalBias;
  light.target.position.copy(centre);
  world.add(light, light.target);
  return light;
}
const key = shadowLight(S.key, 4096, 0.35);
const sky = shadowLight(S.sky, 2048, 0.6);
const aim = (light, dir) => light.position.copy(centre).addScaledVector(dir, radius + 10);

// Frame i's directions: the key's within its disc, the sky's spread evenly over the dome
// above the lowest elevation, and the camera's offset within its pixel.
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const halton = (i, base) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; };
const keyAxis = new THREE.Vector3(...S.key.from).normalize();
const keyU = new THREE.Vector3().crossVectors(keyAxis, new THREE.Vector3(0, 0, 1)).normalize();
const keyV = new THREE.Vector3().crossVectors(keyU, keyAxis);
function keyDir(i) {
  const r = Math.tan(THREE.MathUtils.degToRad(S.key.spread)) * Math.sqrt((i + 0.5) / S.frames);
  const a = i * GOLDEN;
  return keyAxis.clone().addScaledVector(keyU, r * Math.cos(a)).addScaledVector(keyV, r * Math.sin(a)).normalize();
}
function skyDir(i) {
  // Uniform over the dome's area; the light's own cosine does the rest.
  const k = (i * 37) % S.frames;
  const z = lowest + (1 - lowest) * (k + 0.5) / S.frames;
  const s = Math.sqrt(1 - z * z), a = k * GOLDEN + 0.9;
  return new THREE.Vector3(s * Math.cos(a), s * Math.sin(a), z);
}

// The camera: fitted so the parts' bounds fill the frame by \`fill\`, centred.
const camera = new THREE.PerspectiveCamera(S.fov, W / H, 10, 60000);
const dir = new THREE.Vector3(...S.view).normalize();
const target = centre.clone();
const corners = [];
for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
let dist = radius * 4;
for (let n = 0; n < 12; n++) {
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const ndc = corners.map((v) => v.clone().project(camera));
  const xs = ndc.map((v) => v.x), ys = ndc.map((v) => v.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const half = Math.tan(THREE.MathUtils.degToRad(S.fov / 2)) * dist;
  target.addScaledVector(right, ((x0 + x1) / 2) * half * camera.aspect).addScaledVector(up, ((y0 + y1) / 2) * half);
  dist *= Math.max((x1 - x0) / 2, (y1 - y0) / 2) / S.fill;
}
camera.position.copy(target).addScaledVector(dir, dist);
camera.lookAt(target);

// Averaging: each frame drawn into \`frame\`, then folded into the running mean.
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const frame = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const sum = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false });
let [mean, next] = [sum(), sum()];
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = (material) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)); return s; };
const fold = new THREE.ShaderMaterial({
  uniforms: { mean: { value: null }, frame: { value: null }, weight: { value: 1 } },
  vertexShader: VS,
  fragmentShader: 'uniform sampler2D mean, frame; uniform float weight; varying vec2 vUv; void main() { gl_FragColor = mix(texture2D(mean, vUv), texture2D(frame, vUv), weight); }',
  depthTest: false, depthWrite: false,
});
const folding = quad(fold);

for (let i = 0; i < S.frames; i++) {
  camera.setViewOffset(W, H, halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5, W, H);
  aim(key, keyDir(i));
  aim(sky, skyDir(i));
  renderer.setRenderTarget(frame);
  renderer.render(world, camera);
  fold.uniforms.mean.value = mean.texture;
  fold.uniforms.frame.value = frame.texture;
  fold.uniforms.weight.value = 1 / (i + 1);
  renderer.setRenderTarget(next);
  renderer.render(folding, flat);
  [mean, next] = [next, mean];
  // Let the page answer between frames.
  if ((i + 1) % 16 === 0) await new Promise((done) => setTimeout(done));
}

// The mean, its corners darkened, tone-mapped to the canvas, dithered against banding.
const show = new THREE.ShaderMaterial({
  uniforms: { mean: { value: mean.texture }, vignette: { value: S.vignette }, aspect: { value: W / H } },
  vertexShader: VS,
  fragmentShader: \`
    uniform sampler2D mean; uniform float vignette, aspect; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(mean, vUv).rgb;
      c *= 1.0 - vignette * smoothstep(0.25, 0.95, length((vUv - 0.5) * vec2(aspect, 1.0)));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    }\`,
  depthTest: false, depthWrite: false,
});
renderer.setRenderTarget(null);
renderer.render(quad(show), flat);
window.__ready = true;
</script></body></html>`;

for (const name of names) {
  const picture = pictures[name]!;
  const file = `media/${name}.png` as const;
  await inChrome(PAGE, new Map([['/scene', sceneOf(picture)]]), async (tab, origin) => {
    // A frame can take seconds in software, so there is no time limit: a page error ends it instead.
    const failed = new Promise<never>((_, reject) =>
      tab.on('pageerror', (error) => reject(new Error(`render failed: ${error instanceof Error ? error.message : String(error)}`))),
    );
    await tab.setViewport(picture.size);
    await tab.goto(`${origin}/`);
    await Promise.race([tab.waitForFunction('window.__ready === true', { timeout: 0, polling: 250 }), failed]);
    await tab.screenshot({ path: file });
  });
  // Stripped of metadata, as the previews are, so an unchanged frame gives a byte-identical file.
  execFileSync('magick', [file, '-strip', '-define', 'png:exclude-chunks=date,time', file]);
  console.log(`picture -> ${file}`);
}
