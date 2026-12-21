import assert from "node:assert/strict";
import test from "node:test";

// Node's native TypeScript runner requires an explicit extension.
// prettier-ignore
// @ts-expect-error TypeScript resolves the same source file for the web build.
import { databaseErrorResult, isAcceptableJpeg, parseCommitRequest, parseUploadRequest } from "./requests.ts";

const limits = {
  maxFullBytes: 512_000,
  maxPreviewBytes: 51_200,
  maxNoteLength: 280,
};
const JPEG = new Uint8Array([0xff, 0xd8, 0xff]);

test("an upload declares its event, anchor and both sizes", () => {
  assert.deepEqual(
    parseUploadRequest(
      { setupId: 12, anchor: "b", fullBytes: 400_000, previewBytes: 40_000 },
      limits
    ),
    { setupId: 12, anchor: "b", fullBytes: 400_000, previewBytes: 40_000 }
  );
});

test("oversized uploads are refused before anything is signed", () => {
  assert.deepEqual(
    parseUploadRequest(
      { setupId: 12, anchor: "a", fullBytes: 512_001, previewBytes: 40_000 },
      limits
    ),
    { status: 400, body: { error: "anchor_photo_too_large" } }
  );
  assert.deepEqual(
    parseUploadRequest(
      { setupId: 12, anchor: "a", fullBytes: 400_000, previewBytes: 51_201 },
      limits
    ),
    { status: 400, body: { error: "anchor_photo_too_large" } }
  );
});

test("malformed uploads are refused", () => {
  for (const body of [
    null,
    [],
    { setupId: "12", anchor: "a", fullBytes: 1, previewBytes: 1 },
    { setupId: 12, anchor: "c", fullBytes: 1, previewBytes: 1 },
    { setupId: 12, anchor: "a", fullBytes: 0, previewBytes: 1 },
    { setupId: 12, anchor: "a", fullBytes: 1.5, previewBytes: 1 },
  ]) {
    assert.equal(
      (parseUploadRequest(body, limits) as { status: number }).status,
      400
    );
  }
});

test("a commit names one reservation and an optional trimmed note", () => {
  const objectId = "3F2504E0-4F89-41D3-9A0C-0305E82C3301";
  assert.deepEqual(
    parseCommitRequest({ objectId, note: "  bolts  " }, limits),
    {
      objectId: objectId.toLowerCase(),
      note: "bolts",
    }
  );
  assert.deepEqual(parseCommitRequest({ objectId, note: "   " }, limits), {
    objectId: objectId.toLowerCase(),
    note: null,
  });
  assert.deepEqual(
    parseCommitRequest({ objectId: "../images/cover.jpg" }, limits),
    { status: 400, body: { error: "invalid_request" } }
  );
  assert.deepEqual(
    parseCommitRequest({ objectId, note: "x".repeat(281) }, limits),
    { status: 400, body: { error: "anchor_photo_note_too_long" } }
  );
});

test("only a JPEG within its limit can be published", () => {
  const object = {
    contentLength: 1000,
    contentType: "image/jpeg",
    firstBytes: JPEG,
  };
  assert.equal(isAcceptableJpeg(object, 51_200), true);
  assert.equal(
    isAcceptableJpeg({ ...object, contentLength: 51_201 }, 51_200),
    false
  );
  assert.equal(
    isAcceptableJpeg({ ...object, contentLength: undefined }, 51_200),
    false
  );
  assert.equal(
    isAcceptableJpeg({ ...object, contentType: "text/html" }, 51_200),
    false
  );
  assert.equal(
    isAcceptableJpeg(
      { ...object, firstBytes: new TextEncoder().encode("<ht") },
      51_200
    ),
    false
  );
});

test("database refusals keep their code; anything else stays opaque", () => {
  assert.deepEqual(
    databaseErrorResult({ message: "anchor_photo_not_a_rigger" }),
    {
      status: 403,
      body: { error: "anchor_photo_not_a_rigger" },
    }
  );
  assert.deepEqual(databaseErrorResult({ message: "anchor_photos_paused" }), {
    status: 503,
    body: { error: "anchor_photos_paused" },
  });
  assert.deepEqual(
    databaseErrorResult({ message: "anchor_photo_quota_exceeded" }),
    {
      status: 429,
      body: { error: "anchor_photo_quota_exceeded" },
    }
  );
  assert.deepEqual(
    databaseErrorResult({ message: 'relation "x" does not exist' }),
    { status: 500, body: { error: "internal_error" } }
  );
});
