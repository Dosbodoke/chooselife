import { useQuery } from '@tanstack/react-query';

import { useAuth } from '~/context/auth';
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

/**
 * The signed-in user's passport for the current year. `data` is null when
 * they logged no walks, so callers can hide every way into the passport.
 */
export function usePassport({ enabled = true } = {}) {
  const { profile } = useAuth();
  const username = profile?.username;
  const year = new Date().getFullYear();
  return useQuery({
    queryKey: ['passport', profile?.id, username, year],
    enabled: !!username && enabled,
    queryFn: ({ signal }) => loadPassport(username!, year, signal),
    staleTime: 5 * 60 * 1000,
    retry: 1,
    meta: { authScope: profile?.id },
  });
}
