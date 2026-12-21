"use client";

import {
  ANCHOR_PHOTO_BUCKET,
  ANCHOR_SIDES,
  anchorPhotoPaths,
  anchorReferenceHistory,
  type AnchorReference,
  type AnchorSide,
  useAnchorPhotos,
} from "@chooselife/ui";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { getR2PublicUrl } from "@/lib/storage/r2";
import { cn } from "@/lib/utils";

const photoUrl = (photo: AnchorReference, variant: "full" | "preview") =>
  getR2PublicUrl(
    ANCHOR_PHOTO_BUCKET,
    anchorPhotoPaths(photo.objectID)[variant]
  );

function useSourceLabel() {
  const t = useTranslations("highline.tabs.informations.anchors");
  const locale = useLocale();
  return (photo: AnchorReference) => {
    const date = new Date(photo.rigDate).toLocaleDateString(
      locale === "pt" ? "pt-BR" : "en-US"
    );
    const username = photo.contributor?.username?.replace(/^@/, "");
    return username
      ? t("sourceBy", { date, user: `@${username}` })
      : t("source", { date });
  };
}

type Viewing = {
  photos: Record<AnchorSide, AnchorReference | null>;
  anchor: AnchorSide;
};

/**
 * The latest photo of each anchor, chosen independently by rigging date.
 * Hidden until some rig has an anchor photo; works without a cover photo.
 */
export function AnchorPhotos({ highlineId }: { highlineId: string }) {
  const t = useTranslations("highline.tabs.informations.anchors");
  const { latest } = useAnchorPhotos({ highlineID: highlineId });
  const sourceLabel = useSourceLabel();
  const [viewing, setViewing] = useState<Viewing | null>(null);

  if (!latest || (!latest.a && !latest.b)) return null;

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <div>
        <h3 className="text-xl font-semibold">{t("title")}</h3>
        <p className="text-sm text-muted-foreground">{t("disclaimer")}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {ANCHOR_SIDES.map((anchor) => {
          const photo = latest[anchor];
          return (
            <button
              key={anchor}
              type="button"
              disabled={!photo}
              onClick={() => setViewing({ photos: latest, anchor })}
              className="group space-y-1.5 text-left disabled:cursor-default"
              aria-label={
                photo ? t("view", { anchor: t(`anchor.${anchor}`) }) : undefined
              }
            >
              <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl bg-muted">
                {photo ? (
                  <Image
                    src={photoUrl(photo, "preview")}
                    alt={t(`anchor.${anchor}`)}
                    fill
                    unoptimized
                    className="object-cover transition-opacity group-hover:opacity-90"
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {t("empty")}
                  </span>
                )}
                <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold text-white">
                  {t(`anchor.${anchor}`)}
                </span>
              </div>
              {photo ? (
                <p className="truncate text-xs text-muted-foreground">
                  {sourceLabel(photo)}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>
      <AnchorPhotoDialog viewing={viewing} onChange={setViewing} />
    </section>
  );
}

/** Small thumbnails of one rig's own anchor photos, for the rig history. */
export function RigAnchorThumbnails({
  highlineId,
  setupId,
}: {
  highlineId: string;
  setupId: number;
}) {
  const t = useTranslations("highline.tabs.informations.anchors");
  const { query } = useAnchorPhotos({ highlineID: highlineId });
  const [viewing, setViewing] = useState<Viewing | null>(null);

  if (!query.data) return null;
  const history = anchorReferenceHistory(query.data);
  const photos = {
    a: history.a.find((photo) => photo.setupID === setupId) ?? null,
    b: history.b.find((photo) => photo.setupID === setupId) ?? null,
  };
  if (!photos.a && !photos.b) return null;

  return (
    <div className="mt-3 flex gap-2">
      {ANCHOR_SIDES.map((anchor) => {
        const photo = photos[anchor];
        if (!photo) return null;
        return (
          <button
            key={anchor}
            type="button"
            onClick={() => setViewing({ photos, anchor })}
            className="relative size-12 overflow-hidden rounded-lg border bg-muted"
            aria-label={t("view", { anchor: t(`anchor.${anchor}`) })}
          >
            <Image
              src={photoUrl(photo, "preview")}
              alt={t(`anchor.${anchor}`)}
              fill
              unoptimized
              className="object-cover"
            />
            <span className="absolute bottom-0.5 left-0.5 rounded bg-black/55 px-1 text-[10px] font-semibold text-white">
              {anchor.toUpperCase()}
            </span>
          </button>
        );
      })}
      <AnchorPhotoDialog viewing={viewing} onChange={setViewing} />
    </div>
  );
}

/** The full image, loaded only once opened, with A/B selection. */
function AnchorPhotoDialog({
  viewing,
  onChange,
}: {
  viewing: Viewing | null;
  onChange: (viewing: Viewing | null) => void;
}) {
  const t = useTranslations("highline.tabs.informations.anchors");
  const sourceLabel = useSourceLabel();
  const photo = viewing ? viewing.photos[viewing.anchor] : null;

  return (
    <Dialog open={!!photo} onOpenChange={(open) => !open && onChange(null)}>
      <DialogContent className="max-w-4xl gap-3 p-3 sm:p-4">
        {viewing && photo ? (
          <>
            <DialogTitle>{t(`anchor.${viewing.anchor}`)}</DialogTitle>
            <div className="flex gap-2">
              {ANCHOR_SIDES.map((anchor) =>
                viewing.photos[anchor] ? (
                  <button
                    key={anchor}
                    type="button"
                    onClick={() => onChange({ ...viewing, anchor })}
                    aria-pressed={anchor === viewing.anchor}
                    className={cn(
                      "rounded-full px-3 py-1 text-sm font-semibold",
                      anchor === viewing.anchor
                        ? "bg-foreground text-background"
                        : "bg-muted text-foreground"
                    )}
                  >
                    {t(`anchor.${anchor}`)}
                  </button>
                ) : null
              )}
            </div>
            <a
              href={photoUrl(photo, "full")}
              target="_blank"
              rel="noreferrer"
              className="relative block max-h-[70vh] overflow-hidden rounded-lg bg-black"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- full R2 image, sized by the browser */}
              <img
                key={photo.objectID}
                src={photoUrl(photo, "full")}
                alt={t(`anchor.${viewing.anchor}`)}
                className="mx-auto max-h-[70vh] w-auto object-contain"
                style={{
                  backgroundImage: `url(${photoUrl(photo, "preview")})`,
                  backgroundSize: "contain",
                  backgroundPosition: "center",
                  backgroundRepeat: "no-repeat",
                }}
              />
            </a>
            <DialogDescription asChild>
              <div className="space-y-1">
                <p className="font-medium text-foreground">
                  {sourceLabel(photo)}
                </p>
                {photo.note ? (
                  <p className="text-foreground">{photo.note}</p>
                ) : null}
                <p className="text-xs">{t("disclaimer")}</p>
              </div>
            </DialogDescription>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
