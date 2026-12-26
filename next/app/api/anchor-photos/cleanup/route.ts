import { NextRequest, NextResponse } from "next/server";

import { sweepAnchorPhotoObjects } from "@/lib/anchor-photos/storage.server";

/**
 * Scheduled sweep (vercel.json) that deletes replaced, removed, orphaned and
 * abandoned anchor photo objects from R2. Vercel Cron sends CRON_SECRET as a
 * bearer token; without it configured the sweep stays off.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Cleanup is not configured" },
      { status: 503 }
    );
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await sweepAnchorPhotoObjects(500);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Anchor photo cleanup error:", error);
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
