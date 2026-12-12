import { supabase } from '~/lib/supabase';

import { summarize, type Walk } from './summary';

export async function loadPassport(
  username: string,
  year: number,
  signal: AbortSignal,
) {
  const walks: Walk[] = [];
  const size = 500;
  for (;;) {
    const { data, error } = await supabase
      .from('entry')
      .select(
        'created_at,highline_id,distance_walked,full_lines,cadenas,highline(name,cover_image)',
      )
      .eq('instagram', username)
      .eq('is_highliner', true)
      .gte('created_at', new Date(year, 0, 1).toISOString())
      .lt('created_at', new Date(year + 1, 0, 1).toISOString())
      .order('created_at')
      .order('id')
      .range(walks.length, walks.length + size - 1)
      .abortSignal(signal);
    if (error) throw error;
    walks.push(...data);
    if (data.length < size) return summarize(walks, year);
  }
}
