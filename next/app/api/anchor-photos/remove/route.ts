import { after, NextRequest, NextResponse } from "next/server";

import {
  databaseErrorResult,
  parseRemoveRequest,
} from "@/lib/anchor-photos/requests";
import { sweepAnchorPhotoObjectsQuietly } from "@/lib/anchor-photos/storage.server";
import { getUser } from "@/lib/storage/storage-auth.server";
import { createSupabaseServiceRoleClient } from "@/utils/supabase/service-role";

/**
 * Removes an anchor photo from one rig event. The slot stays empty for that
 * event; its objects are deleted after the response.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = parseRemoveRequest(await request.json().catch(() => null));
    if ("status" in parsed) {
      return NextResponse.json(parsed.body, { status: parsed.status });
    }

    const supabase = createSupabaseServiceRoleClient();
    const { data: removed, error } = await supabase.rpc("remove_anchor_photo", {
      p_user_id: user.id,
      p_setup_id: parsed.setupId,
      p_anchor: parsed.anchor,
    });
    if (error) {
      const result = databaseErrorResult(error);
      if (result.status === 500) console.error("Anchor photo remove:", error);
      return NextResponse.json(result.body, { status: result.status });
    }

    if (removed) after(sweepAnchorPhotoObjectsQuietly);

    return NextResponse.json({ removed: !!removed });
  } catch (error) {
    console.error("Anchor photo remove error:", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
