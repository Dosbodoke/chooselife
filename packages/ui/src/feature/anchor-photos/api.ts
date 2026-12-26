import type { TypedSupabaseClient } from "../../supabase-provider";
import type { AnchorSide } from "./limits";

const anchorPhotoSelectStatement = `
  id,
  setup_id,
  anchor,
  object_id,
  note,
  updated_at,
  rig_setup!inner ( rig_date, is_rigged, unrigged_at ),
  contributor:profiles!rig_setup_anchor_photo_contributed_by_fkey ( username, name )
`;

/** Every anchor photo slot recorded on a highline, across all its events. */
export async function fetchAnchorPhotos(
  supabase: TypedSupabaseClient,
  highlineID: string,
) {
  const { data, error } = await supabase
    .from("rig_setup_anchor_photo")
    .select(anchorPhotoSelectStatement)
    .eq("highline_id", highlineID);

  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    anchor: row.anchor as AnchorSide,
  }));
}

export type AnchorPhotoRow = Awaited<
  ReturnType<typeof fetchAnchorPhotos>
>[number];
