import { AnchorPhotoApiError } from './api';
import { AnchorPhotoSaveError, saveAnchorPhoto } from './save';

jest.mock('./api', () => {
  class AnchorPhotoApiError extends Error {
    constructor(
      readonly code: string,
      readonly definitive = true,
    ) {
      super(code);
    }
  }
  return { AnchorPhotoApiError };
});

type Reservation = { objectId: string; fullUrl: string; previewUrl: string };

const photo = { uri: 'file:///anchor.jpg', mimeType: 'image/jpeg' };

function makeDeps() {
  let reservations = 0;
  const deps = {
    makeVariants: jest.fn(async () => ({
      full: new Uint8Array(400),
      preview: new Uint8Array(40),
    })),
    api: {
      reserve: jest.fn<Promise<Reservation>, [unknown]>(async () => ({
        objectId: `object-${++reservations}`,
        fullUrl: 'https://r2/full',
        previewUrl: 'https://r2/preview',
      })),
      put: jest.fn(async () => undefined),
      commit: jest.fn(async ({ objectId }: { objectId: string }) => ({
        objectId,
      })),
    },
  };
  return deps;
}

const save = (
  deps: ReturnType<typeof makeDeps>,
  pending: { objectId: string; sourceUri: string } | null = null,
) => saveAnchorPhoto({ setupId: 7, anchor: 'a', photo, pending, deps });

async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as AnchorPhotoSaveError;
  }
  throw new Error('expected the save to fail');
}

it('reserves exactly the compressed sizes and uploads both variants', async () => {
  const deps = makeDeps();

  await expect(save(deps)).resolves.toBe('object-1');

  expect(deps.api.reserve).toHaveBeenCalledWith({
    setupId: 7,
    anchor: 'a',
    fullBytes: 400,
    previewBytes: 40,
  });
  expect(deps.api.put).toHaveBeenCalledTimes(2);
});

it('retries an unanswered publish without uploading again', async () => {
  const deps = makeDeps();
  deps.api.commit.mockRejectedValueOnce(
    new AnchorPhotoApiError('network', false),
  );

  const error = await failure(save(deps));
  expect(error.pending).toEqual({ objectId: 'object-1', sourceUri: photo.uri });

  await expect(save(deps, error.pending)).resolves.toBe('object-1');
  expect(deps.api.reserve).toHaveBeenCalledTimes(1);
  expect(deps.api.put).toHaveBeenCalledTimes(2);
});

it('uploads again when the earlier reservation expired', async () => {
  const deps = makeDeps();
  deps.api.commit.mockRejectedValueOnce(
    new AnchorPhotoApiError('anchor_photo_upload_expired'),
  );

  await expect(
    save(deps, { objectId: 'object-0', sourceUri: photo.uri }),
  ).resolves.toBe('object-1');
  expect(deps.api.reserve).toHaveBeenCalledTimes(1);
});

it('keeps nothing to retry when the server refuses', async () => {
  const deps = makeDeps();
  deps.api.reserve.mockRejectedValueOnce(
    new AnchorPhotoApiError('anchor_photo_quota_exceeded'),
  );

  const error = await failure(save(deps));
  expect(error.pending).toBeNull();
  expect(error.cause).toMatchObject({ code: 'anchor_photo_quota_exceeded' });
  expect(deps.api.put).not.toHaveBeenCalled();
});

it('starts over after a failed upload', async () => {
  const deps = makeDeps();
  deps.api.put.mockRejectedValueOnce(new Error('offline'));

  const error = await failure(save(deps));
  expect(error.pending).toBeNull();
  expect(deps.api.commit).not.toHaveBeenCalled();
});
