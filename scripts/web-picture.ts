/**
 * Draws the configurator into media/configurator.png, for the docs: the page as it opens on
 * the README's closed box (./frames.ts), its frame built.
 *
 *   node --import ./scripts/ts-hooks.mjs scripts/web-picture.ts
 */
import { execFileSync } from 'node:child_process';

import puppeteer from 'puppeteer';
import { createServer } from 'vite';

import { frames } from './frames.js';

const FILE = 'media/configurator.png';

const site = await createServer({ configFile: 'web/vite.config.ts', logLevel: 'error' });
await site.listen();
const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 1360, height: 900, deviceScaleFactor: 1.25 });
  await tab.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  const link = new URLSearchParams(Object.entries(frames.enclosed).map(([name, value]): [string, string] => [name, String(value)]));
  await tab.goto(`${site.resolvedUrls!.local[0]}#${link}`);
  // Built: every part listed to download, and nothing over the preview.
  await tab.waitForFunction(
    "document.querySelectorAll('#parts-body tr').length > 0 && document.querySelector('#overlay').hidden",
    { timeout: 120_000 },
  );
  // Down to the foot of the preview: the status under it gives the build's time, which varies.
  const preview = await (await tab.$('.preview'))!.boundingBox();
  await tab.screenshot({ path: FILE, clip: { x: 0, y: 0, width: 1360, height: Math.ceil(preview!.y + preview!.height) + 12 } });
} finally {
  await browser.close();
  await site.close();
}
execFileSync('magick', [FILE, '-strip', '-define', 'png:exclude-chunks=date,time', FILE]);
console.log(`picture -> ${FILE}`);
process.exit();
