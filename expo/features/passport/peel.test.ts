import { peelEase, peelGeometry } from './peel';

it('leaves the paper flat and unshaded at both edges', () => {
  for (const grab of [0.04, 0.96]) {
    expect(peelGeometry(0, grab, 326)).toEqual({
      x: 326,
      angle: 0,
      strength: 0,
    });
    expect(peelGeometry(1, grab, 326)).toEqual({ x: 0, angle: 0, strength: 0 });
  }
});

it('mirrors the crease for opposite corners while tracking horizontal travel', () => {
  const top = peelGeometry(0.25, 0.1, 320);
  const bottom = peelGeometry(0.25, 0.9, 320);
  expect(top.x).toBe(240);
  expect(top.angle).toBeLessThan(0);
  expect(bottom.angle).toBeCloseTo(-top.angle);
  expect(bottom.strength).toBeCloseTo(top.strength);
  expect(bottom.angle).toBeGreaterThan(peelGeometry(0.25, 0.6, 320).angle);
});

it('turns automatically without reversing or overshooting', () => {
  expect(peelEase(0)).toBe(0);
  expect(peelEase(1)).toBe(1);
  for (let frame = 1; frame <= 60; frame++) {
    expect(peelEase(frame / 60)).toBeGreaterThan(peelEase((frame - 1) / 60));
  }
});
