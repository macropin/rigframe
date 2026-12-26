/**
 * What the previews (render.mjs) and the pictures (hero.ts) share: a shape tessellated for
 * three.js, and headless Chrome to draw it in, software-rendered (SwiftShader) as the brep
 * CLI's snapshots are.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, normalize, resolve, sep } from 'node:path';

import { mesh, meshEdges, toBufferGeometryData, type Shape3D } from 'brepjs';
import puppeteer, { type Page } from 'puppeteer';

const THREE = resolve('node_modules/three');

const b64 = (typed: Float32Array | Uint32Array) => Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength).toString('base64');

/** A shape's faces, for a three.js BufferGeometry: its positions, normals and indices, base64. */
export function faces(shape: Shape3D, tolerance = 0.05, angularTolerance = 0.15) {
  const data = toBufferGeometryData(mesh(shape, { tolerance, angularTolerance }));
  return { position: b64(data.position), normal: b64(data.normal), index: b64(data.index) };
}

/** A shape's edges, as the pairs of points three.js's LineSegments draws, base64. */
export function edges(shape: Shape3D) {
  const { lines, edgeGroups } = meshEdges(shape, { tolerance: 0.05 });
  // Each edge is a polyline: a point to each next.
  const pairs: number[] = [];
  for (const g of edgeGroups) {
    for (let i = g.start; i < g.start + g.count - 1; i++) pairs.push(...lines.slice(3 * i, 3 * i + 6));
  }
  return b64(new Float32Array(pairs));
}

/**
 * Serves `page` at `/`, three.js under `/three/` (its `build/` and its addons under
 * `examples/jsm/`), and each of `json`'s values at its key; opens headless Chrome, and hands
 * `draw` a new tab with the address to load in it.
 */
export async function inChrome(page: string, json: ReadonlyMap<string, unknown>, draw: (tab: Page, origin: string) => Promise<void>) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    if (path === '/') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(page);
    } else if (path.startsWith('/three/')) {
      const file = join(THREE, normalize(path.slice('/three/'.length)));
      if (!file.startsWith(THREE + sep)) res.writeHead(404).end();
      else res.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(file));
    } else if (json.has(path)) {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(json.get(path)));
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  const origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const tab = await browser.newPage();
    await draw(tab, origin);
  } finally {
    await browser.close();
    server.close();
  }
}
