"use client";

import { useQuery } from "@tanstack/react-query";

import { useSupabase } from "../../supabase-provider";
import { fetchAnchorPhotos } from "./api";
import { anchorPhotoKeyFactory } from "./keys";
import { latestAnchorReferences } from "./selection";

/** Every anchor photo slot of a highline, and the latest photo per anchor. */
export function useAnchorPhotos({ highlineID }: { highlineID: string }) {
  const { supabase } = useSupabase();

  const query = useQuery({
    queryKey: anchorPhotoKeyFactory.all({ highlineID }),
    queryFn: () => fetchAnchorPhotos(supabase, highlineID),
    enabled: !!highlineID,
  });

  const latest = query.data ? latestAnchorReferences(query.data) : null;

  return { query, latest };
}
