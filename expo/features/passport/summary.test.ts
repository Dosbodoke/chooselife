import { landingPage, summarize, type Walk } from './summary';

function walk(id: string, month: number): Walk {
  return {
    highline_id: id,
    created_at: new Date(2026, month, 1).toISOString(),
    highline: { name: 'Same name', cover_image: null },
    distance_walked: 120,
    full_lines: 1,
    cadenas: null,
  };
}

it('counts repeated visits once per line ID, keeping first dates and summing recorded activity', () => {
  const result = summarize(
    [walk('a', 0), walk('b', 2), walk('b', 4), walk('b', 4)],
    2026,
  )!;
  expect(result.stamps).toHaveLength(2);
  expect(result.most.date.getMonth()).toBe(2);
  expect(result).toMatchObject({
    count: 4,
    meters: 480,
    full: 4,
    cadenas: 0,
    peakMonth: 4,
    peak: 2,
    tiedMonth: false,
    tiedLine: false,
  });
});
it('distinguishes empty, missing and tied records', () => {
  expect(summarize([], 2026)).toBeNull();
  const summary = summarize(
    [{ ...walk('a', 0), highline: null, distance_walked: null }, walk('b', 11)],
    2026,
  );
  expect(summary).toMatchObject({
    meters: 120,
    tiedLine: true,
    tiedMonth: true,
    peakMonth: 0,
  });
});
it('snaps short drags back, carries velocity and stays inside the book', () => {
  expect(landingPage(1, 1.12, 0, 7)).toBe(1);
  expect(landingPage(1, 1.12, 2, 7)).toBe(2);
  expect(landingPage(2, 1.45, 0, 7)).toBe(1);
  expect(landingPage(0, 0, -4, 7)).toBe(0);
  expect(landingPage(7, 7, 4, 7)).toBe(7);
});
