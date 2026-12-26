import { ANCHOR_PHOTO_LIMITS } from "@chooselife/ui/feature/anchor-photos/limits";
import { NextRequest, NextResponse } from "next/server";

import {
  databaseErrorResult,
  parseUploadRequest,
} from "@/lib/anchor-photos/requests";
import { presignAnchorPhotoPut } from "@/lib/anchor-photos/storage.server";
import { getUser } from "@/lib/storage/storage-auth.server";
import { createSupabaseServiceRoleClient } from "@/utils/supabase/service-role";

/**
 * Reserves capacity and quota for one anchor photo, then signs PUTs for its
 * full image and preview. Only listed riggers of a confirmed event get URLs.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getUser(request);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = parseUploadRequest(
      await request.json().catch(() => null),
      ANCHOR_PHOTO_LIMITS
    );
    if ("status" in parsed) {
      return NextResponse.json(parsed.body, { status: parsed.status });
    }

    const supabase = createSupabaseServiceRoleClient();
    const { data, error } = await supabase
      .rpc("reserve_anchor_photo_upload", {
        p_user_id: user.id,
        p_setup_id: parsed.setupId,
        p_anchor: parsed.anchor,
        p_full_bytes: parsed.fullBytes,
        p_preview_bytes: parsed.previewBytes,
      })
      .single();
    if (error || !data) {
      const result = databaseErrorResult(error ?? {});
      if (result.status === 500) console.error("Anchor photo reserve:", error);
      return NextResponse.json(result.body, { status: result.status });
    }

    const [fullUrl, previewUrl] = await Promise.all([
      presignAnchorPhotoPut(data.full_key, parsed.fullBytes),
      presignAnchorPhotoPut(data.preview_key, parsed.previewBytes),
    ]);

    return NextResponse.json({
      objectId: data.object_id,
      fullUrl,
      previewUrl,
      expiresAt: data.expires_at,
    });
  } catch (error) {
    console.error("Anchor photo upload error:", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
