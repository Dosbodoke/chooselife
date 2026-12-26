import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  ANCHOR_PHOTO_BUCKET,
  ANCHOR_PHOTO_LIMITS,
  anchorPhotoPaths,
} from "@chooselife/ui/feature/anchor-photos/limits";

import {
  R2_BUCKET,
  r2Client,
  r2UploadSigningClient,
} from "@/lib/storage/r2.server";
import { createSupabaseServiceRoleClient } from "@/utils/supabase/service-role";

import { isAcceptableJpeg } from "./requests";

const PRESIGN_SECONDS = 600;

/**
 * A PUT URL for exactly `bytes` bytes of JPEG. Content type and length are
 * signed, so R2 refuses any other body.
 */
export function presignAnchorPhotoPut(key: string, bytes: number) {
  return getSignedUrl(
    r2UploadSigningClient,
    new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      ContentType: "image/jpeg",
      ContentLength: bytes,
    }),
    {
      expiresIn: PRESIGN_SECONDS,
      signableHeaders: new Set(["content-type", "content-length"]),
    }
  );
}

async function readUploadedObject(key: string) {
  try {
    const [head, start] = await Promise.all([
      r2Client.send(new HeadObjectCommand({ Bucket: R2_BUCKET, Key: key })),
      r2Client.send(
        new GetObjectCommand({
          Bucket: R2_BUCKET,
          Key: key,
          Range: "bytes=0-2",
        })
      ),
    ]);
    return {
      contentLength: head.ContentLength,
      contentType: head.ContentType,
      firstBytes:
        (await start.Body?.transformToByteArray()) ?? new Uint8Array(),
    };
  } catch {
    // Missing objects land here: the upload never finished.
    return null;
  }
}

/** Both objects of an upload exist and are JPEGs within their limits. */
export async function verifyAnchorPhotoObjects(objectId: string) {
  const paths = anchorPhotoPaths(objectId);
  const [full, preview] = await Promise.all([
    readUploadedObject(`${ANCHOR_PHOTO_BUCKET}/${paths.full}`),
    readUploadedObject(`${ANCHOR_PHOTO_BUCKET}/${paths.preview}`),
  ]);
  return (
    !!full &&
    !!preview &&
    isAcceptableJpeg(full, ANCHOR_PHOTO_LIMITS.maxFullBytes) &&
    isAcceptableJpeg(preview, ANCHOR_PHOTO_LIMITS.maxPreviewBytes)
  );
}

/**
 * Deletes replaced, removed, orphaned and abandoned objects from R2. Rows are
 * only marked deleted once R2 confirms both keys, so any failure is retried
 * by the next sweep.
 */
export async function sweepAnchorPhotoObjects(limit = 100) {
  const supabase = createSupabaseServiceRoleClient();
  const { data: claimed, error } = await supabase.rpc(
    "claim_anchor_photo_cleanup",
    { p_limit: limit }
  );
  if (error) throw error;
  if (!claimed?.length) return { claimed: 0, deleted: 0 };

  const result = await r2Client.send(
    new DeleteObjectsCommand({
      Bucket: R2_BUCKET,
      Delete: {
        Objects: claimed.flatMap((row) => [
          { Key: row.full_key },
          { Key: row.preview_key },
        ]),
        Quiet: true,
      },
    })
  );
  const failed = new Set((result.Errors ?? []).map((e) => e.Key));
  const deletedIds = claimed
    .filter((row) => !failed.has(row.full_key) && !failed.has(row.preview_key))
    .map((row) => row.object_id);

  const { data: deleted, error: finishError } = await supabase.rpc(
    "finish_anchor_photo_cleanup",
    { p_object_ids: deletedIds }
  );
  if (finishError) throw finishError;
  return { claimed: claimed.length, deleted: deleted ?? 0 };
}

/** Best-effort sweep after a write; the scheduled sweep catches failures. */
export async function sweepAnchorPhotoObjectsQuietly() {
  try {
    await sweepAnchorPhotoObjects(25);
  } catch (error) {
    console.error("Anchor photo cleanup failed:", error);
  }
}
