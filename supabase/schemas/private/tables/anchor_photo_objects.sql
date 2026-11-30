-- Every R2 object pair (full image + preview) an anchor photo upload has
-- reserved. It is the cleanup record: rows are never deleted, and nothing
-- references the rig event or highline by foreign key, so cascades that
-- delete the photo metadata cannot erase the knowledge that an object exists.
--
-- reserved: presigned, not committed yet (abandoned once expires_at passes)
-- live:     referenced by public.rig_setup_anchor_photo
-- garbage:  replaced, removed or orphaned by a cascade; awaiting deletion
-- deleted:  both objects are gone from R2
CREATE TABLE "private"."anchor_photo_objects" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "highline_id"      uuid                     NOT NULL,
  "setup_id"         bigint                   NOT NULL,
  "anchor"           text                     NOT NULL,
  "uploaded_by"      uuid,
  "full_key"         text                     NOT NULL,
  "preview_key"      text                     NOT NULL,
  "full_bytes"       integer                  NOT NULL,
  "preview_bytes"    integer                  NOT NULL,
  "state"            text                     NOT NULL DEFAULT 'reserved'::text,
  "created_at"       timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at"       timestamp with time zone NOT NULL,
  "updated_at"       timestamp with time zone NOT NULL DEFAULT now(),
  "cleanup_attempts" integer                  NOT NULL DEFAULT 0,
  CONSTRAINT "anchor_photo_objects_pkey" PRIMARY KEY (id),
  CONSTRAINT "anchor_photo_objects_anchor_check" CHECK ((anchor = ANY (ARRAY['a'::text, 'b'::text]))),
  CONSTRAINT "anchor_photo_objects_state_check" CHECK ((state = ANY (ARRAY['reserved'::text, 'live'::text, 'garbage'::text, 'deleted'::text]))),
  CONSTRAINT "anchor_photo_objects_full_bytes_check" CHECK (((full_bytes > 0) AND (full_bytes <= 512000))),
  CONSTRAINT "anchor_photo_objects_preview_bytes_check" CHECK (((preview_bytes > 0) AND (preview_bytes <= 51200))),
  CONSTRAINT "anchor_photo_objects_full_key_key" UNIQUE (full_key),
  CONSTRAINT "anchor_photo_objects_preview_key_key" UNIQUE (preview_key),
  CONSTRAINT "anchor_photo_objects_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE "private"."anchor_photo_objects"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX anchor_photo_objects_uploaded_by_created_at_idx ON private.anchor_photo_objects USING btree (uploaded_by, created_at);

CREATE INDEX anchor_photo_objects_pending_cleanup_idx ON private.anchor_photo_objects USING btree (state, expires_at)
  WHERE (state = ANY (ARRAY['reserved'::text, 'garbage'::text]));

COMMENT ON TABLE "private"."anchor_photo_objects" IS 'Cleanup and capacity ledger for anchor reference photo objects in R2. Rows are never deleted.';
