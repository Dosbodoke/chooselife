/**
 * Request parsing, object checks and error mapping for the anchor photo
 * routes. The database enforces every rule again; this layer only refuses
 * malformed requests early and turns database refusals into HTTP statuses.
 */

export type ApiResult = { status: number; body: { error: string } };

export type AnchorPhotoLimits = {
  maxFullBytes: number;
  maxPreviewBytes: number;
  maxNoteLength: number;
};

type Anchor = "a" | "b";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const invalid = (error = "invalid_request"): ApiResult => ({
  status: 400,
  body: { error },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const isAnchor = (value: unknown): value is Anchor =>
  value === "a" || value === "b";

export function parseUploadRequest(
  body: unknown,
  limits: AnchorPhotoLimits
):
  | { setupId: number; anchor: Anchor; fullBytes: number; previewBytes: number }
  | ApiResult {
  if (!isRecord(body)) return invalid();
  const { setupId, anchor, fullBytes, previewBytes } = body;
  if (
    !isPositiveInteger(setupId) ||
    !isAnchor(anchor) ||
    !isPositiveInteger(fullBytes) ||
    !isPositiveInteger(previewBytes)
  ) {
    return invalid();
  }
  if (
    fullBytes > limits.maxFullBytes ||
    previewBytes > limits.maxPreviewBytes
  ) {
    return invalid("anchor_photo_too_large");
  }
  return { setupId, anchor, fullBytes, previewBytes };
}

export function parseCommitRequest(
  body: unknown,
  limits: AnchorPhotoLimits
): { objectId: string; note: string | null } | ApiResult {
  if (!isRecord(body)) return invalid();
  const { objectId, note } = body;
  if (typeof objectId !== "string" || !UUID.test(objectId)) return invalid();
  if (note !== undefined && note !== null && typeof note !== "string") {
    return invalid();
  }
  const trimmed = note?.trim() || null;
  if (trimmed && trimmed.length > limits.maxNoteLength) {
    return invalid("anchor_photo_note_too_long");
  }
  return { objectId: objectId.toLowerCase(), note: trimmed };
}

export function parseRemoveRequest(
  body: unknown
): { setupId: number; anchor: Anchor } | ApiResult {
  if (!isRecord(body)) return invalid();
  const { setupId, anchor } = body;
  if (!isPositiveInteger(setupId) || !isAnchor(anchor)) return invalid();
  return { setupId, anchor };
}

/** What a HEAD and the first bytes of an uploaded object reported. */
export type UploadedObject = {
  contentLength: number | undefined;
  contentType: string | undefined;
  firstBytes: Uint8Array;
};

/** A published object must be a JPEG within its size limit. */
export function isAcceptableJpeg(object: UploadedObject, maxBytes: number) {
  const { contentLength, contentType, firstBytes } = object;
  return (
    contentLength !== undefined &&
    contentLength > 0 &&
    contentLength <= maxBytes &&
    contentType === "image/jpeg" &&
    firstBytes.length >= 3 &&
    firstBytes[0] === 0xff &&
    firstBytes[1] === 0xd8 &&
    firstBytes[2] === 0xff
  );
}

const DATABASE_REFUSALS: Record<string, number> = {
  anchor_photo_invalid_anchor: 400,
  anchor_photo_too_large: 400,
  anchor_photo_note_too_long: 400,
  anchor_photo_not_a_rigger: 403,
  anchor_photo_event_not_found: 404,
  anchor_photo_upload_not_found: 404,
  anchor_photo_not_found: 404,
  anchor_photo_event_planned: 409,
  anchor_photo_upload_expired: 410,
  anchor_photo_quota_exceeded: 429,
  anchor_photos_paused: 503,
};

/** Known refusals keep their code for the client; anything else is a 500. */
export function databaseErrorResult(error: { message?: string }): ApiResult {
  const code = error.message ?? "";
  const status = DATABASE_REFUSALS[code];
  if (status) return { status, body: { error: code } };
  return { status: 500, body: { error: "internal_error" } };
}
