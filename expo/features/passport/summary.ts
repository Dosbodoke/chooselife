export type Walk = {
  created_at: string;
  highline_id: string;
  highline: { name: string; cover_image: string | null } | null;
  distance_walked: number | null;
  full_lines: number | null;
  cadenas: number | null;
};

type Stamp = { name: string; image: string | null; date: Date; count: number };

// The query is ordered by registration time, with id as a stable tiebreaker.
// Use the same local calendar for the query bounds, stamps and monthly totals.
export function summarize(walks: Walk[], year: number) {
  const lines = new Map<string, Stamp>();
  const months = Array<number>(12).fill(0);
  let meters = 0,
    full = 0,
    cadenas = 0;
  for (const walk of walks) {
    const date = new Date(walk.created_at);
    months[date.getMonth()]++;
    meters += walk.distance_walked ?? 0;
    full += walk.full_lines ?? 0;
    cadenas += walk.cadenas ?? 0;
    const line = lines.get(walk.highline_id);
    if (line) line.count++;
    else
      lines.set(walk.highline_id, {
        date,
        count: 1,
        name: walk.highline?.name ?? 'Highline',
        image: walk.highline?.cover_image ?? null,
      });
  }
  const stamps = [...lines.values()];
  if (!stamps.length) return null;
  const most = stamps.reduce((a, b) => (b.count > a.count ? b : a));
  const peak = Math.max(...months);
  return {
    year,
    stamps,
    most,
    months,
    meters,
    full,
    cadenas,
    count: walks.length,
    peak,
    peakMonth: months.indexOf(peak),
    tiedMonth: months.filter((n) => n === peak).length > 1,
    tiedLine: stamps.filter((s) => s.count === most.count).length > 1,
  };
}

export type Summary = NonNullable<ReturnType<typeof summarize>>;

export function landingPage(
  start: number,
  position: number,
  velocity: number,
  last: number,
) {
  'worklet';
  const projected = position - start + velocity * 0.16;
  const step = Math.abs(projected) >= 0.32 ? Math.sign(projected) : 0;
  return Math.max(0, Math.min(last, start + step));
}
