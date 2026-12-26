import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { supabase } from '~/lib/supabase';

import {
  fetchHighline,
  fetchHighlines,
  findCachedHighline,
  highlineKeyFactory,
  type Highline,
} from './highline-queries';

jest.mock('~/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));

const rpc = supabase.rpc as unknown as jest.Mock;
const highline = { id: 'a', name: 'Aurora' } as Highline;
// What supabase-js resolves to when the request never reaches the server.
const networkFailure = {
  data: null,
  error: { message: 'TypeError: Network request failed' },
};

describe('highline queries', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    rpc.mockReset();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
  });

  afterEach(() => queryClient.clear());

  it('keeps the saved list when a refetch fails', async () => {
    const queryKey = highlineKeyFactory.list();
    queryClient.setQueryData(queryKey, [highline]);
    rpc.mockResolvedValue(networkFailure);

    await queryClient
      .fetchQuery({ queryKey, queryFn: () => fetchHighlines() })
      .catch(() => undefined);

    expect(queryClient.getQueryData(queryKey)).toEqual([highline]);
  });

  it('reports a failed detail request instead of a missing highline', async () => {
    rpc.mockResolvedValue(networkFailure);

    await expect(fetchHighline('a')).rejects.toEqual(networkFailure.error);
  });

  it('resolves to null when the highline does not exist', async () => {
    rpc.mockResolvedValue({ data: [], error: null });

    await expect(fetchHighline('a')).resolves.toBeNull();
  });

  it('fetches a highline that is not cached yet', async () => {
    rpc.mockResolvedValue({ data: [highline], error: null });
    const observer = new QueryObserver<Highline | null>(queryClient, {
      queryKey: highlineKeyFactory.detail('a'),
      queryFn: () => fetchHighline('a'),
      initialData: () => findCachedHighline(queryClient, 'a'),
      staleTime: 1000 * 60 * 60,
    });

    const unsubscribe = observer.subscribe(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 10));
    unsubscribe();

    expect(observer.getCurrentResult().data).toEqual(highline);
  });

  it('starts from the favorite or list entry when there is one', () => {
    queryClient.setQueryData(highlineKeyFactory.list('user'), [highline]);
    expect(findCachedHighline(queryClient, 'a', 'user')).toEqual(highline);

    const favorite = { ...highline, is_favorite: true };
    queryClient.setQueryData(
      highlineKeyFactory.favorite('a', 'user'),
      favorite,
    );
    expect(findCachedHighline(queryClient, 'a', 'user')).toEqual(favorite);
  });
});
