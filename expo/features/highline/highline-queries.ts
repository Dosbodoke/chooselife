import type { QueryClient } from '@tanstack/react-query';

import { supabase } from '~/lib/supabase';
import type { Functions } from '~/utils/database.types';

export type Highline = Functions['get_highline']['Returns'][number];

export const highlineKeyFactory = {
  detail: (id: string, userId?: string) =>
    userId
      ? (['highline', id, 'detail', userId] as const)
      : (['highline', id, 'detail'] as const),
  favorite: (id: string, userId?: string) =>
    userId
      ? (['highline', id, 'favorite', userId] as const)
      : (['highline', id, 'favorite'] as const),
  list: (userId?: string) =>
    userId ? (['highlines', userId] as const) : (['highlines'] as const),
};

// supabase-js reports failures, including lost connections, as `error` rather
// than throwing. They must be rethrown: a returned empty result would replace
// the list saved for offline use and count as fresh for an hour.
export async function fetchHighlines(userId?: string): Promise<Highline[]> {
  const { data, error } = await supabase.rpc('get_highline', {
    ...(userId ? { userid: userId } : {}),
  });
  if (error) throw error;
  return data;
}

export async function fetchHighline(
  id: string,
  userId?: string,
): Promise<Highline | null> {
  const { data, error } = await supabase.rpc('get_highline', {
    searchid: [id],
    userid: userId,
  });
  if (error) throw error;
  return data[0] ?? null;
}

// Must be undefined on a miss: React Query treats null as fetched data and
// would not request the highline until it went stale.
export function findCachedHighline(
  queryClient: QueryClient,
  id: string,
  userId?: string,
): Highline | undefined {
  return (
    queryClient.getQueryData<Highline>(
      highlineKeyFactory.favorite(id, userId),
    ) ??
    queryClient
      .getQueryData<Highline[]>(highlineKeyFactory.list(userId))
      ?.find((highline) => highline.id === id)
  );
}
