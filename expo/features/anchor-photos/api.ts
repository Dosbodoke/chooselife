import type { AnchorSide } from '@chooselife/ui';

import { putWithProgress } from '~/lib/put-with-progress';
import { WEB_URL } from '~/lib/r2';
import { supabase } from '~/lib/supabase';

/** A refusal from the anchor photo routes, keeping the server's code. */
export class AnchorPhotoApiError extends Error {
  constructor(
    readonly code: string,
    /** False when the request may or may not have reached the server. */
    readonly definitive = true,
  ) {
    super(code);
    this.name = 'AnchorPhotoApiError';
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new AnchorPhotoApiError('unauthorized');

  let response: Response;
  try {
    response = await fetch(`${WEB_URL}/api/anchor-photos/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AnchorPhotoApiError('network', false);
  }

  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const code = typeof json?.error === 'string' ? json.error : 'unknown';
    throw new AnchorPhotoApiError(code, response.status < 500);
  }
  return json as T;
}

export const anchorPhotoApi = {
  reserve: (input: {
    setupId: number;
    anchor: AnchorSide;
    fullBytes: number;
    previewBytes: number;
  }) =>
    post<{ objectId: string; fullUrl: string; previewUrl: string }>(
      'upload',
      input,
    ),
  commit: (input: { objectId: string; note: string | null }) =>
    post<{ objectId: string }>('commit', input),
  remove: (input: { setupId: number; anchor: AnchorSide }) =>
    post<{ removed: boolean }>('remove', input),
  put: (url: string, body: Uint8Array, onProgress: (sent: number) => void) =>
    putWithProgress(
      url,
      body.buffer.slice(
        body.byteOffset,
        body.byteOffset + body.byteLength,
      ) as ArrayBuffer,
      'image/jpeg',
      onProgress,
    ),
};
