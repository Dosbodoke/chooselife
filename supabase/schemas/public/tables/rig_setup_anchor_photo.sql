-- One optional reference photo per anchor of a confirmed rig event. A row
-- with no object_id records that the event's riggers removed the photo: that
-- event shows the slot empty instead of falling back to an older photo.
--
-- Clients only read. Writes go through the anchor photo functions, called by
-- the web server once it has checked the uploaded objects.
CREATE TABLE "public"."rig_setup_anchor_photo" (
  "id"             bigint                   GENERATED ALWAYS AS IDENTITY NOT NULL,
  "setup_id"       bigint                   NOT NULL,
  "highline_id"    uuid                     NOT NULL,
  "anchor"         text                     NOT NULL,
  "object_id"      uuid,
  "note"           text,
  "contributed_by" uuid,
  "updated_at"     timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "rig_setup_anchor_photo_pkey" PRIMARY KEY (id),
  CONSTRAINT "rig_setup_anchor_photo_setup_id_anchor_key" UNIQUE (setup_id, anchor),
  CONSTRAINT "rig_setup_anchor_photo_anchor_check" CHECK ((anchor = ANY (ARRAY['a'::text, 'b'::text]))),
  CONSTRAINT "rig_setup_anchor_photo_note_check" CHECK (((note IS NULL) OR ((object_id IS NOT NULL) AND (char_length(note) >= 1) AND (char_length(note) <= 280)))),
  CONSTRAINT "rig_setup_anchor_photo_setup_id_fkey" FOREIGN KEY (setup_id) REFERENCES public.rig_setup(id) ON DELETE CASCADE,
  CONSTRAINT "rig_setup_anchor_photo_highline_id_fkey" FOREIGN KEY (highline_id) REFERENCES public.highline(id) ON DELETE CASCADE,
  CONSTRAINT "rig_setup_anchor_photo_object_id_fkey" FOREIGN KEY (object_id) REFERENCES private.anchor_photo_objects(id),
  CONSTRAINT "rig_setup_anchor_photo_contributed_by_fkey" FOREIGN KEY (contributed_by) REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE "public"."rig_setup_anchor_photo"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX rig_setup_anchor_photo_highline_id_idx ON public.rig_setup_anchor_photo USING btree (highline_id);

CREATE INDEX rig_setup_anchor_photo_object_id_idx ON public.rig_setup_anchor_photo USING btree (object_id);

CREATE INDEX rig_setup_anchor_photo_contributed_by_idx ON public.rig_setup_anchor_photo USING btree (contributed_by);

CREATE TRIGGER retire_anchor_photo_object
  AFTER UPDATE OF object_id OR DELETE ON public.rig_setup_anchor_photo
  FOR EACH ROW
  EXECUTE FUNCTION public.retire_anchor_photo_object();

CREATE POLICY "Anyone can read rig_setup_anchor_photo" ON "public"."rig_setup_anchor_photo"
  FOR SELECT
  TO "anon", "authenticated"
  USING (true);

COMMENT ON TABLE "public"."rig_setup_anchor_photo" IS 'Historical anchor reference photo per anchor of a confirmed rig event. Never proof of present safety.';

COMMENT ON COLUMN "public"."rig_setup_anchor_photo"."object_id" IS 'R2 objects anchor-photos/<object_id>.jpg and anchor-photos/<object_id>.preview.jpg; NULL when the riggers removed the photo from this event';

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "anon";

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "authenticated";

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "postgres";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" TO "postgres";

REVOKE ALL ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" FROM "service_role";

GRANT SELECT, UPDATE, USAGE ON SEQUENCE "public"."rig_setup_anchor_photo_id_seq" TO "service_role";

REVOKE ALL ON TABLE "public"."rig_setup_anchor_photo" FROM "anon";

GRANT SELECT ON TABLE "public"."rig_setup_anchor_photo" TO "anon";

REVOKE ALL ON TABLE "public"."rig_setup_anchor_photo" FROM "authenticated";

GRANT SELECT ON TABLE "public"."rig_setup_anchor_photo" TO "authenticated";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."rig_setup_anchor_photo" TO "service_role";

REVOKE ALL ON TABLE "public"."rig_setup_anchor_photo" FROM "postgres";

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."rig_setup_anchor_photo" TO "postgres";
