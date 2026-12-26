/// <reference types="jest" />

import type { AnchorSide } from "./limits";
import { eventAnchorSlots, latestAnchorReferences } from "./selection";

type Status = "rigged" | "unrigged" | "planned";

const setups = {
  // id: [rig date, status]
  1: ["2025-03-01T10:00:00Z", "unrigged"],
  2: ["2025-09-01T10:00:00Z", "unrigged"],
  3: ["2026-04-01T10:00:00Z", "rigged"],
  4: ["2026-12-01T10:00:00Z", "planned"],
} as const satisfies Record<number, readonly [string, Status]>;

type SetupID = keyof typeof setups;

const row = (setupID: SetupID, anchor: AnchorSide, objectID: string | null) => {
  const [rigDate, status] = setups[setupID];
  return {
    setup_id: setupID,
    anchor,
    object_id: objectID,
    note: null,
    rig_setup: {
      rig_date: rigDate,
      is_rigged: status === "rigged",
      unrigged_at: status === "unrigged" ? "2026-01-01T00:00:00Z" : null,
    },
    contributor: null,
  };
};

const event = (id: SetupID) => ({ id, rig_date: setups[id][0] });

describe("latestAnchorReferences", () => {
  it("picks each anchor's photo from its own latest rigging, not upload order", () => {
    // Event 1's B photo was uploaded last, but event 2 was rigged later.
    const rows = [row(2, "b", "b-2"), row(3, "a", "a-3"), row(1, "b", "b-1")];

    const latest = latestAnchorReferences(rows);

    expect(latest.a?.objectID).toBe("a-3");
    expect(latest.b?.objectID).toBe("b-2");
    expect(latest.b?.rigDate).toBe(setups[2][0]);
  });

  it("skips removed slots and planned events", () => {
    const rows = [
      row(1, "a", "a-1"),
      row(3, "a", null),
      row(4, "a", "a-planned"),
    ];

    expect(latestAnchorReferences(rows).a?.objectID).toBe("a-1");
    expect(latestAnchorReferences(rows).b).toBeNull();
  });
});

describe("eventAnchorSlots", () => {
  it("shows an event's own photo before any older one", () => {
    const rows = [row(1, "a", "a-1"), row(2, "a", "a-2")];

    expect(eventAnchorSlots(rows, event(2)).a).toMatchObject({
      kind: "own",
      photo: { objectID: "a-2" },
    });
  });

  it("suggests the latest earlier photo, labeled with its own event", () => {
    const rows = [row(1, "a", "a-1"), row(2, "b", "b-2")];

    const slots = eventAnchorSlots(rows, event(3));

    expect(slots.a).toMatchObject({
      kind: "suggestion",
      photo: { objectID: "a-1", setupID: 1, rigDate: setups[1][0] },
    });
    expect(slots.b).toMatchObject({
      kind: "suggestion",
      photo: { objectID: "b-2", setupID: 2 },
    });
  });

  it("never suggests a photo from a later event", () => {
    const rows = [row(3, "a", "a-3")];

    expect(eventAnchorSlots(rows, event(2)).a).toEqual({ kind: "empty" });
  });

  it("keeps a removed slot empty only for the event that removed it", () => {
    const rows = [row(1, "a", "a-1"), row(2, "a", null)];

    expect(eventAnchorSlots(rows, event(2)).a).toEqual({ kind: "removed" });
    // A later event still falls back to the older photo.
    expect(eventAnchorSlots(rows, event(3)).a).toMatchObject({
      kind: "suggestion",
      photo: { objectID: "a-1" },
    });
  });
});
