// The 3D preview: the frame's assembly, each part in its kind's colour with its
// edges drawn, as the README previews draw it. Renders on demand, not in a loop.
//
// Each part rises `lift × gap` in the exploded view, so spreading the parts, or
// changing the gap, moves them without a rebuild.

import {
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Sphere,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { MARGIN, refits, type Ball } from './framing.js';
import type { PartMesh } from './protocol.js';

/** Looking at the frame from the front right, above, Z up: the previews' view. */
const VIEW = new Vector3(0.78, -1.3, 0.95).normalize();

/** How long the parts take to spread or close up. */
const EXPLODE_MS = 450;

/** Edges, as the previews draw them. */
const EDGE = '#15151b';

interface Shown {
  readonly part: PartMesh;
  readonly group: Group;
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  readonly edges: LineSegments<BufferGeometry, LineBasicMaterial>;
  /** Its bounds with the parts together. */
  readonly box: Box3;
}

export class Viewer {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(30, 1, 0.5, 50000);
  readonly #controls: OrbitControls;
  readonly #raycaster = new Raycaster();
  #shown: Shown[] = [];
  #grid: GridHelper | undefined;
  #gridColours: [string, string] = ['#3a3f4b', '#262a33'];
  /** The gap the parts are spread by now, and the one they are heading for. */
  #gap = 0;
  #targetGap = 0;
  #animation: number | undefined;
  /** What the camera was last fitted to. */
  #fitted: Sphere | undefined;
  #highlighted: ReadonlySet<string> | undefined;
  #pending = false;
  readonly container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
    this.#renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.append(this.#renderer.domElement);

    this.#camera.up.set(0, 0, 1);
    const key = new DirectionalLight(0xffffff, 2.1);
    key.position.set(-0.4, 0.2, 1);
    this.#camera.add(key);
    this.#scene.add(this.#camera, new HemisphereLight(0xffffff, 0x3a3a46, 1.3), new AmbientLight(0xffffff, 0.2));

    this.#controls = new OrbitControls(this.#camera, this.#renderer.domElement);
    this.#controls.addEventListener('change', () => this.render());

    new ResizeObserver(() => this.#resize()).observe(container);
    this.theme();
  }

  /** Picks up the page's colours, after a light/dark switch. */
  theme(): void {
    const css = getComputedStyle(this.container);
    const read = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    this.#gridColours = [read('--grid-major', '#3a3f4b'), read('--grid-minor', '#262a33')];
    this.#placeGrid();
    this.render();
  }

  /**
   * Shows an assembly, its parts spread by `gap`. The camera stays where the user
   * left it unless the frame no longer suits it (see `refits`).
   */
  show(parts: readonly PartMesh[], gap: number): void {
    this.#stopAnimation();
    this.#dispose();
    this.#shown = parts.map((part) => this.#add(part));
    this.#gap = this.#targetGap = gap;
    this.#highlighted = undefined; // named parts of the frame shown before
    this.#place();
    this.#placeGrid();
    this.#follow(gap);
    this.render();
  }

  /** Spreads the parts by `gap` (0 puts them together), and fits the view to them if `fit`, or if they no longer suit it. */
  explode(gap: number, fit: boolean): void {
    if (this.#shown.length === 0) {
      this.#gap = this.#targetGap = gap;
      return;
    }
    if (gap === this.#targetGap && !fit) return;
    this.#stopAnimation();
    const from = this.#gap;
    this.#targetGap = gap;
    const pose = fit ? this.#pose(gap, this.#looking()) : undefined;
    const fromTarget = this.#controls.target.clone();
    const fromPosition = this.#camera.position.clone();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced || !fit ? 0 : EXPLODE_MS;
    const started = performance.now();
    const step = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - started) / duration);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; // ease in and out
      this.#gap = from + (gap - from) * e;
      this.#place();
      if (pose) {
        this.#controls.target.lerpVectors(fromTarget, pose.target, e);
        this.#camera.position.lerpVectors(fromPosition, pose.position, e);
        this.#camera.near = pose.near;
        this.#camera.far = pose.far;
        this.#camera.updateProjectionMatrix();
        this.#controls.update();
      }
      this.#draw();
      this.#animation = t < 1 ? requestAnimationFrame(step) : undefined;
      if (t >= 1 && pose) this.#fitted = pose.sphere;
      if (t >= 1 && !pose) this.#follow(gap);
    };
    if (duration === 0) step(started);
    else this.#animation = requestAnimationFrame(step);
  }

  /** Brings these parts forward and fades the rest; none to show every part alike. */
  highlight(names: readonly string[] | undefined): void {
    this.#highlighted = names && names.length > 0 ? new Set(names) : undefined;
    this.#applyHighlight();
    this.render();
  }

  /** The name of the part under a point on the page, if any. */
  pick(clientX: number, clientY: number): string | undefined {
    const rect = this.#renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return undefined;
    const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.#raycaster.setFromCamera(ndc, this.#camera);
    const hit = this.#raycaster.intersectObjects(this.#shown.map((s) => s.mesh), false)[0];
    return hit ? this.#shown.find((s) => s.mesh === hit.object)?.part.name : undefined;
  }

  clear(): void {
    this.#stopAnimation();
    this.#dispose();
    this.#placeGrid();
    this.render();
  }

  /** Back to the starting view of what is shown. */
  resetView(): void {
    if (this.#shown.length > 0) this.#fit(this.#gap, VIEW);
    this.render();
  }

  render(): void {
    if (this.#pending) return;
    this.#pending = true;
    requestAnimationFrame(() => {
      this.#pending = false;
      this.#draw();
    });
  }

  #draw(): void {
    this.#renderer.render(this.#scene, this.#camera);
  }

  #add(part: PartMesh): Shown {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(part.position, 3));
    geometry.setAttribute('normal', new BufferAttribute(part.normal, 3));
    geometry.setIndex(new BufferAttribute(part.index, 1));
    geometry.computeBoundingBox();
    const material = new MeshStandardMaterial({
      color: part.colour,
      roughness: 0.62,
      metalness: 0.05,
      // Pushes the faces back a touch so the edges draw over them cleanly.
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const lines = new BufferGeometry();
    lines.setAttribute('position', new BufferAttribute(part.lines, 3));
    const group = new Group();
    const mesh = new Mesh(geometry, material);
    const edges = new LineSegments(lines, new LineBasicMaterial({ color: EDGE }));
    group.add(mesh, edges);
    this.#scene.add(group);
    return { part, group, mesh, edges, box: geometry.boundingBox?.clone() ?? new Box3() };
  }

  #dispose(): void {
    for (const s of this.#shown) {
      this.#scene.remove(s.group);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
      s.edges.geometry.dispose();
      s.edges.material.dispose();
    }
    this.#shown = [];
  }

  /** Moves each part to its place at the current gap. */
  #place(): void {
    for (const s of this.#shown) s.group.position.z = s.part.lift * this.#gap;
  }

  #applyHighlight(): void {
    const on = this.#highlighted;
    for (const s of this.#shown) {
      const faded = on !== undefined && !on.has(s.part.name);
      for (const material of [s.mesh.material, s.edges.material]) {
        material.transparent = faded;
        material.opacity = faded ? 0.14 : 1;
        material.depthWrite = !faded;
        material.needsUpdate = true;
      }
    }
  }

  /** Every part's bounds, spread by `gap`. */
  #bounds(gap: number): Box3 {
    const all = new Box3();
    for (const s of this.#shown) all.union(s.box.clone().translate(new Vector3(0, 0, s.part.lift * gap)));
    return all;
  }

  /** The way the camera looks now: from its target out to it. */
  #looking(): Vector3 {
    return this.#camera.position.clone().sub(this.#controls.target).normalize();
  }

  /** The sine of half the narrower of the two view angles: a ball's radius over the distance it just fits from. */
  #spread(): number {
    const half = (this.#camera.fov * Math.PI) / 360;
    return Math.sin(Math.min(half, Math.atan(Math.tan(half) * this.#camera.aspect)));
  }

  /** The largest ball in view round the camera's target. */
  #view(): Ball {
    const { target } = this.#controls;
    return { center: target, radius: this.#camera.position.distanceTo(target) * this.#spread() };
  }

  /** Fits the camera to the parts spread by `gap` if they no longer suit it, from the way it looks now. */
  #follow(gap: number): void {
    const fitted = this.#fitted;
    if (!fitted) this.#fit(gap, VIEW);
    else if (refits(this.#view(), fitted, this.#bounds(gap).getBoundingSphere(new Sphere()))) this.#fit(gap, this.#looking());
  }

  /** Where the camera goes to fit the parts spread by `gap`, seen from `direction`. */
  #pose(gap: number, direction: Vector3) {
    const sphere = this.#bounds(gap).getBoundingSphere(new Sphere());
    const distance = (sphere.radius / this.#spread()) * MARGIN;
    return {
      sphere,
      target: sphere.center.clone(),
      position: sphere.center.clone().addScaledVector(direction, distance),
      near: distance / 100,
      far: distance * 100,
    };
  }

  #fit(gap: number, direction: Vector3): void {
    const pose = this.#pose(gap, direction);
    this.#controls.target.copy(pose.target);
    this.#camera.position.copy(pose.position);
    this.#camera.near = pose.near;
    this.#camera.far = pose.far;
    this.#camera.updateProjectionMatrix();
    this.#controls.update();
    this.#fitted = pose.sphere;
  }

  /** A 10 mm grid under the frame, a little bigger than its footprint. */
  #placeGrid(): void {
    if (this.#grid) {
      this.#scene.remove(this.#grid);
      this.#grid.dispose();
      this.#grid = undefined;
    }
    if (this.#shown.length === 0) return;
    const box = this.#bounds(0);
    const centre = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    const span = Math.max(100, Math.ceil((Math.max(size.x, size.y) * 1.5) / 20) * 20);
    const [major, minor] = this.#gridColours;
    const grid = new GridHelper(span, span / 10, new Color(major), new Color(minor));
    grid.rotation.x = Math.PI / 2; // into the XY plane
    grid.position.set(Math.round(centre.x / 10) * 10, Math.round(centre.y / 10) * 10, box.min.z - 0.01);
    this.#scene.add(grid);
    this.#grid = grid;
  }

  /** Stops the parts where they are, part-way or not. */
  #stopAnimation(): void {
    if (this.#animation !== undefined) cancelAnimationFrame(this.#animation);
    this.#animation = undefined;
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (width === 0 || height === 0) return;
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
    this.render();
  }
}
