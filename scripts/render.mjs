#!/usr/bin/env node
// Renders each model's preview into media/<name>.png, its parts coloured by kind:
// plates grey, posts steel blue, panels tan, a bolt-on part shown fitted tomato and
// what it holds dim grey — the colours the OpenSCAD model draws them in.
//
//   node --import ./scripts/ts-hooks.mjs scripts/render.mjs [model | path/to/x.brep.ts ...]
//
// A model name renders models/<name>.brep.ts into media/<name>.png; a path renders
// that module into a media/ directory beside it (an example's own previews).
//
// The brep viewer draws every body in one grey and ignores colour, so this draws
// the models itself: brepjs tessellates each part's faces and edges, and three.js
// renders them in headless Chrome (puppeteer, installed with brepjs-cad). Every
// preview takes the same camera — from the front right, above, unless the model
// exports `view`, the direction to see it from — fitted to the model's bounds, then
// ImageMagick trims it to the model, so previews read as a set whatever their size.
//
// A model is rendered from its `parts()` where it has them (one material per kind),
// or as one grey body from its default export.

import './kernel.mjs';

import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { getBounds, mesh, meshEdges, toBufferGeometryData } from 'brepjs';
import puppeteer from 'puppeteer';

const MEDIA = resolve('media');
const THREE = resolve('node_modules/three/build');
const VIEWPORT = { width: 1800, height: 1400 };
/** The preview's largest size: it is scaled to fit inside this box. */
const FIT = '1000x800';
const BACKDROP = '#06060c';
// `mount` is a bolt-on part shown fitted, and `cell` what it holds, in the OpenSCAD model's
// Tomato and DimGray.
const COLOURS = { plate: '#d6d6d6', post: '#4682b4', panel: '#deb887', mount: '#ff6347', cell: '#696969', part: '#b8b8b8' };
/** The default view: from the front right, above. */
const VIEW = [0.78, -1.3, 0.95];

const b64 = (typed) => Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength).toString('base64');

/** One part's faces and edges, ready for three.js. */
function tessellate(kind, shape) {
  const faces = toBufferGeometryData(mesh(shape, { tolerance: 0.05, angularTolerance: 0.15 }));
  const edges = meshEdges(shape, { tolerance: 0.05 });
  // Each edge is a polyline; three's LineSegments wants pairs of points.
  const pairs = [];
  for (const g of edges.edgeGroups) {
    for (let i = g.start; i < g.start + g.count - 1; i++) {
      pairs.push(...edges.lines.slice(3 * i, 3 * i + 6));
    }
  }
  return {
    kind,
    colour: COLOURS[kind] ?? COLOURS.part,
    position: b64(faces.position),
    normal: b64(faces.normal),
    index: b64(faces.index),
    lines: b64(new Float32Array(pairs)),
  };
}

/** Where a requested model comes from and where its preview goes. */
function target(arg) {
  if (!arg.endsWith('.brep.ts')) return { name: arg, file: resolve(`models/${arg}.brep.ts`), out: join(MEDIA, `${arg}.png`) };
  const name = basename(arg, '.brep.ts');
  return { name, file: resolve(arg), out: join(dirname(resolve(arg)), 'media', `${name}.png`) };
}

/** The scene a model renders as: its tessellated parts and their bounds. */
async function sceneOf(file) {
  const mod = await import(pathToFileURL(file).href);
  const parts = typeof mod.parts === 'function' ? mod.parts() : [{ kind: 'part', shape: mod.default() }];
  const bounds = parts.map((p) => getBounds(p.shape));
  const min = ['xMin', 'yMin', 'zMin'].map((k) => Math.min(...bounds.map((b) => b[k])));
  const max = ['xMax', 'yMax', 'zMax'].map((k) => Math.max(...bounds.map((b) => b[k])));
  return { view: mod.view ?? VIEW, min, max, parts: parts.map((p) => tessellate(p.kind, p.shape)) };
}

const PAGE = `<!doctype html>
<html><head><meta charset="utf-8"><style>html,body{margin:0;background:${BACKDROP}}</style></head>
<body><script type="module">
import * as THREE from '/three/three.module.js';
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
const scene = await (await fetch('/scene/' + new URLSearchParams(location.search).get('model'))).json();
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor('${BACKDROP}');
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const world = new THREE.Scene();
const edgeMaterial = new THREE.LineBasicMaterial({ color: '#15151b' });
for (const part of scene.parts) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes(part.position)), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bytes(part.normal)), 3));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(bytes(part.index)), 1));
  const material = new THREE.MeshStandardMaterial({
    color: part.colour, roughness: 0.62, metalness: 0.05,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  world.add(new THREE.Mesh(geometry, material));
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes(part.lines)), 3));
  world.add(new THREE.LineSegments(lines, edgeMaterial));
}
const min = new THREE.Vector3(...scene.min), max = new THREE.Vector3(...scene.max);
const centre = min.clone().add(max).multiplyScalar(0.5);
const radius = max.clone().sub(min).length() / 2;
const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, radius / 20, radius * 20);
camera.up.set(0, 0, 1);
const dir = new THREE.Vector3(...scene.view).normalize();
camera.position.copy(centre).addScaledVector(dir, (radius / Math.sin(THREE.MathUtils.degToRad(14))) * 1.04);
camera.lookAt(centre);
world.add(new THREE.HemisphereLight('#ffffff', '#3a3a46', 1.4));
const key = new THREE.DirectionalLight('#ffffff', 2.1);
key.position.copy(camera.position).add(new THREE.Vector3(-radius, -radius * 0.2, radius * 2.5));
world.add(key);
const fill = new THREE.DirectionalLight('#ffffff', 0.55);
fill.position.copy(centre).add(new THREE.Vector3(radius * 2, radius * 1.5, -radius * 0.5));
world.add(fill);
renderer.render(world, camera);
window.__ready = true;
</script></body></html>`;

/** Serves the page, three.js, and each model's scene. */
function serve(scenes) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    } else if (url.pathname.startsWith('/three/')) {
      const file = join(THREE, url.pathname.slice('/three/'.length).replace(/\.\./g, ''));
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(file));
    } else if (url.pathname.startsWith('/scene/')) {
      const scene = scenes.get(decodeURIComponent(url.pathname.slice('/scene/'.length)));
      if (scene) res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(scene));
      else res.writeHead(404).end();
    } else {
      res.writeHead(404).end();
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

const magick = (...args) => execFileSync('magick', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

async function main(targets) {
  const scenes = new Map();
  for (const t of targets) scenes.set(t.file, await sceneOf(t.file));
  const server = await serve(scenes);
  const { port } = server.address();
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    for (const { name, file, out: shot } of targets) {
      mkdirSync(dirname(shot), { recursive: true });
      const page = await browser.newPage();
      page.on('pageerror', (error) => console.error(`${name}: ${error.message}`));
      await page.setViewport(VIEWPORT);
      await page.goto(`http://127.0.0.1:${port}/?model=${encodeURIComponent(file)}`);
      await page.waitForFunction('window.__ready === true', { timeout: 120_000 });
      await page.screenshot({ path: shot });
      await page.close();
      // Trimmed to the model, padded, scaled to fit, and stripped of metadata so an
      // unchanged model gives a byte-identical file.
      magick(
        shot, '-fuzz', '2%', '-trim', '+repage', '-bordercolor', BACKDROP, '-border', '40',
        '-filter', 'Lanczos', '-resize', `${FIT}>`, '-strip', '-define', 'png:exclude-chunks=date,time',
        shot,
      );
      console.log(`preview -> ${relative(process.cwd(), shot)}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

const requested = process.argv.slice(2);
const names =
  requested.length > 0
    ? requested
    : readdirSync('models').filter((f) => f.endsWith('.brep.ts')).map((f) => f.slice(0, -'.brep.ts'.length));
await main(names.map(target));
