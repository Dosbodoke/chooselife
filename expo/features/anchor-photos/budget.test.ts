import { PhotoError } from '~/features/photos/photo-file';

import { encodeWithinBudget, fitWithin } from './budget';

it('fits the long edge without upscaling small photos', () => {
  expect(fitWithin(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
  expect(fitWithin(3024, 4032, 512)).toEqual({ width: 384, height: 512 });
  expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
});

it('lowers quality before resolution, and resolution only when needed', () => {
  const tried: [number, number][] = [];
  // Pretend size is proportional to scale² and quality.
  const encode = (scale: number, quality: number) => {
    tried.push([scale, quality]);
    return new Uint8Array(Math.round(scale * scale * quality * 10));
  };

  const bytes = encodeWithinBudget(encode, 450);

  expect(bytes.byteLength).toBeLessThanOrEqual(450);
  expect(tried.slice(0, 4).map(([scale]) => scale)).toEqual([1, 1, 1, 1]);
  expect(tried.at(-1)?.[0]).toBeLessThan(1);
});

it('gives up instead of sending an oversized photo', () => {
  expect(() =>
    encodeWithinBudget(() => new Uint8Array(1_000_000), 512_000),
  ).toThrow(PhotoError);
});
