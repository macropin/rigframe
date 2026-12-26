/**
 * The frames the README shows, by picture (./pictures.ts). The README prints the same
 * parameters beside each, and tests/tooling.test.ts holds the two together.
 */
import type { RigframeParams } from '../src/index.js';

export const frames = {
  open: {},
  shelves: {
    bayHeights: [130, 60],
    postFastening: 'through',
    postRebate: 'bottom',
    showPanels: true,
    panelSeatsInPosts: true,
    panelGrooveDepth: 3,
    grooveLeft: true,
    grooveBack: true,
  },
  enclosed: {
    boxWidth: 320,
    boxDepth: 200,
    boxHeight: 140,
    postsAlongWidth: 1,
    showPanels: true,
    panelSeatsInPosts: true,
    grooveFront: true,
    grooveBack: true,
    grooveLeft: true,
    grooveRight: true,
  },
} satisfies Record<string, Partial<RigframeParams>>;
