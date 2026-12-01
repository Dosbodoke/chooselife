import { ANCHOR_SIDES, type AnchorSide } from "./limits";

type SlotRow = {
  setup_id: number;
  anchor: AnchorSide;
  object_id: string | null;
  note: string | null;
  rig_setup: {
    rig_date: string;
    is_rigged: boolean;
    unrigged_at: string | null;
  };
  contributor: { username: string | null; name: string | null } | null;
};

/** A published photo, with the event it documents. */
export type AnchorReference = {
  setupID: number;
  anchor: AnchorSide;
  objectID: string;
  note: string | null;
  /** When the event that photographed it was rigged; not the upload time. */
  rigDate: string;
  contributor: { username: string | null; name: string | null } | null;
};

/**
 * How one event shows an anchor:
 * - own: a photo taken at this event
 * - removed: its riggers removed the photo; no older one stands in
 * - suggestion: an earlier event's photo, labeled with that event's date
 * - empty: no photo anywhere earlier
 */
export type AnchorSlot =
  | { kind: "own"; photo: AnchorReference }
  | { kind: "removed" }
  | { kind: "suggestion"; photo: AnchorReference }
  | { kind: "empty" };

/** Planned events never carry photos; rigged and unrigged ones may. */
const isConfirmed = (setup: SlotRow["rig_setup"]) =>
  setup.is_rigged || setup.unrigged_at !== null;

const toReference = (
  row: SlotRow & { object_id: string },
): AnchorReference => ({
  setupID: row.setup_id,
  anchor: row.anchor,
  objectID: row.object_id,
  note: row.note,
  rigDate: row.rig_setup.rig_date,
  contributor: row.contributor,
});

/** Newest rigging first; the event id breaks ties like the rig history. */
const byRigDateDesc = (
  a: { rigDate: string; setupID: number },
  b: { rigDate: string; setupID: number },
) =>
  new Date(b.rigDate).getTime() - new Date(a.rigDate).getTime() ||
  b.setupID - a.setupID;

function publishedReferences(rows: readonly SlotRow[], anchor: AnchorSide) {
  return rows
    .filter(
      (row): row is SlotRow & { object_id: string } =>
        row.anchor === anchor &&
        row.object_id !== null &&
        isConfirmed(row.rig_setup),
    )
    .map(toReference)
    .sort(byRigDateDesc);
}

/**
 * The most recently rigged photo of each anchor, chosen independently, so A
 * may come from last week's event and B from last year's.
 */
export function latestAnchorReferences(
  rows: readonly SlotRow[],
): Record<AnchorSide, AnchorReference | null> {
  return {
    a: publishedReferences(rows, "a")[0] ?? null,
    b: publishedReferences(rows, "b")[0] ?? null,
  };
}

/** Every published photo of each anchor, newest rigging first. */
export function anchorReferenceHistory(
  rows: readonly SlotRow[],
): Record<AnchorSide, AnchorReference[]> {
  return {
    a: publishedReferences(rows, "a"),
    b: publishedReferences(rows, "b"),
  };
}

/**
 * What one event shows for each anchor. An event without its own photo
 * suggests the latest photo from an event rigged before it, never a later
 * one, and never when its riggers removed theirs.
 */
export function eventAnchorSlots(
  rows: readonly SlotRow[],
  setup: { id: number; rig_date: string },
): Record<AnchorSide, AnchorSlot> {
  const setupTime = new Date(setup.rig_date).getTime();
  const isEarlier = (photo: AnchorReference) => {
    const time = new Date(photo.rigDate).getTime();
    return time < setupTime || (time === setupTime && photo.setupID < setup.id);
  };

  const slot = (anchor: AnchorSide): AnchorSlot => {
    const own = rows.find(
      (row) => row.setup_id === setup.id && row.anchor === anchor,
    );
    if (own?.object_id) {
      return {
        kind: "own",
        photo: toReference({ ...own, object_id: own.object_id }),
      };
    }
    if (own) return { kind: "removed" };
    const suggestion = publishedReferences(rows, anchor).find(isEarlier);
    return suggestion
      ? { kind: "suggestion", photo: suggestion }
      : { kind: "empty" };
  };

  return Object.fromEntries(
    ANCHOR_SIDES.map((anchor) => [anchor, slot(anchor)]),
  ) as Record<AnchorSide, AnchorSlot>;
}
