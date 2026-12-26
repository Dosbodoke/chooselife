import { ANCHOR_PHOTO_LIMITS } from "@chooselife/ui/feature/anchor-photos/limits";
import { after, NextRequest, NextResponse } from "next/server";

import {
  databaseErrorResult,
  parseCommitRequest,
} from "@/lib/anchor-photos/requests";
import {
  sweepAnchorPhotoObjectsQuietly,
  verifyAnchorPhotoObjects,
} from "@/lib/anchor-photos/storage.server";
import { getUser } from "@/lib/storage/storage-auth.server";
import { createSupabaseServiceRoleClient } from "@/utils/supabase/service-role";

/**
 * Publishes an uploaded anchor photo once both objects are verified JPEGs
 * within their limits. A replaced photo is deleted after the response.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = parseCommitRequest(
      await request.json().catch(() => null),
      ANCHOR_PHOTO_LIMITS
    );
    if ("status" in parsed) {
      return NextResponse.json(parsed.body, { status: parsed.status });
    }

    if (!(await verifyAnchorPhotoObjects(parsed.objectId))) {
      return NextResponse.json(
        { error: "anchor_photo_upload_incomplete" },
        { status: 422 }
      );
    }

    const supabase = createSupabaseServiceRoleClient();
    const { data: replaced, error } = await supabase.rpc(
      "commit_anchor_photo_upload",
      {
        p_user_id: user.id,
        p_object_id: parsed.objectId,
        p_note: parsed.note ?? undefined,
      }
    );
    if (error) {
      const result = databaseErrorResult(error);
      if (result.status === 500) console.error("Anchor photo commit:", error);
      return NextResponse.json(result.body, { status: result.status });
    }

    if (replaced) after(sweepAnchorPhotoObjectsQuietly);

    return NextResponse.json({ objectId: parsed.objectId });
  } catch (error) {
    console.error("Anchor photo commit error:", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
