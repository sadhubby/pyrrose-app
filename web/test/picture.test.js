import { describe, expect, it } from 'vitest';
import {
  fitTitleSize, framingFactor, inkBox, pictureFileName, pictureLayout, placeBouquet,
} from '../src/share/picture.js';

/** A W×H grid with the listed [col, row] cells drawn. */
function grid(W, H, cells) {
  const invZ = new Float32Array(W * H);
  for (const [c, r] of cells) invZ[r * W + c] = 1;
  return { W, H, invZ };
}

describe('pictureLayout', () => {
  it('lays out the square picture as the approved sample', () => {
    expect(pictureLayout(1080, 1080)).toEqual({
      width: 1080, height: 1080,
      band: { top: 130, bottom: 1000, left: 40, right: 1040 },
      titleY: 56, footerY: 1028, titleSize: 46, footerSize: 22, cellSize: 11,
    });
  });

  it('scales by height for other sizes', () => {
    const l = pictureLayout(1200, 630);
    expect(l.band.top).toBe(Math.round((130 * 630) / 1080));
    expect(l.band.left).toBe(Math.round((40 * 630) / 1080));
    expect(l.band.right).toBe(1200 - Math.round((40 * 630) / 1080));
  });
});

describe('inkBox', () => {
  it('is null when nothing is drawn', () => {
    expect(inkBox(grid(4, 4, []))).toBeNull();
  });

  it('gives the outline and the middle of the ink', () => {
    const cells = [[9, 0]];
    for (let r = 0; r < 4; r++) cells.push([2, r], [3, r]);
    const box = inkBox(grid(10, 4, cells));
    expect(box).toMatchObject({ c0: 2, c1: 9, r0: 0, r1: 3 });
    expect(box.inkCol).toBeCloseTo((2.5 * 4 + 3.5 * 4 + 9.5) / 9);
  });
});

describe('framingFactor', () => {
  it('brings the outline to 90% of the height', () => {
    expect(framingFactor({ c0: 0, c1: 9, r0: 10, r1: 54 }, 100, 100)).toBeCloseTo(0.5);
  });

  it('lets the width limit win when it is tighter', () => {
    expect(framingFactor({ c0: 1, c1: 98, r0: 0, r1: 9 }, 100, 100)).toBeCloseTo(98 / 96);
  });
});

describe('placeBouquet', () => {
  const band = { top: 100, bottom: 900, left: 0, right: 1000 };

  it('centres the ink across and the outline down', () => {
    const box = { c0: 10, c1: 40, r0: 5, r1: 44, inkCol: 22.3 };
    const { ox, oy } = placeBouquet(box, 10, 11, band);
    expect(ox + box.inkCol * 10).toBeCloseTo(500);
    expect(oy + (box.r0 + (box.r1 - box.r0 + 1) / 2) * 11).toBeCloseTo(500);
  });

  it('keeps a one-sided outline inside the band', () => {
    const narrow = { top: 0, bottom: 640, left: 0, right: 640 };
    const box = { c0: 0, c1: 60, r0: 0, r1: 20, inkCol: 1.2 };
    const { ox } = placeBouquet(box, 10, 11, narrow);
    expect(ox + box.c0 * 10).toBeGreaterThanOrEqual(narrow.left);
    expect(ox + (box.c1 + 1) * 10).toBeLessThanOrEqual(narrow.right);
  });
});

describe('fitTitleSize', () => {
  const measure = (t, s) => t.length * s * 0.6;

  it('keeps the full size when the title fits', () => {
    expect(fitTitleSize(measure, 'A bouquet from Sam', 1000)).toBe(46);
  });

  it('shrinks a long name until it fits', () => {
    const title = `A bouquet from ${'x'.repeat(40)}`;
    const size = fitTitleSize(measure, title, 1000);
    expect(size).toBe(30);
    expect(measure(title, size)).toBeLessThanOrEqual(1000);
  });

  it('never goes below the smallest size', () => {
    expect(fitTitleSize(measure, 'x'.repeat(200), 1000)).toBe(20);
  });
});

describe('pictureFileName', () => {
  it('names the file after the sender', () => {
    expect(pictureFileName('Sam')).toBe('bouquet-from-sam.png');
    expect(pictureFileName("Mary Jane O'Neil")).toBe('bouquet-from-mary-jane-o-neil.png');
    expect(pictureFileName('Zoë')).toBe('bouquet-from-zoe.png');
  });

  it('falls back to bouquet.png when the name has no letters or digits', () => {
    expect(pictureFileName('🌸🌸')).toBe('bouquet.png');
    expect(pictureFileName('')).toBe('bouquet.png');
    expect(pictureFileName(undefined)).toBe('bouquet.png');
  });
});
