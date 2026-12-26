import { describe, expect, it } from "vitest";
import { merge, type RowData } from "../../src";

const base: RowData<"memories"> = {
  id: "m",
  title: "Paris",
  description: "",
  memory_type: "event",
  start_date: "2022-10-06",
  end_date: "2022-10-12",
  date_precision: "day",
  category_id: null,
  is_favorite: false,
  metadata: { sticker: "cup", size: 1 },
  created_at: "2022-10-06T00:00:00Z",
  edited_at: "2026-01-01T00:00:00Z",
  deleted_at: null,
};
const early = "2026-01-02T00:00:00Z";
const late = "2026-01-03T00:00:00Z";
const edit = (fields: Partial<typeof base>) => ({ ...base, ...fields });

describe("merge", () => {
  it("keeps changes to different fields from both sides", () => {
    const { data, lost } = merge(
      "memories",
      base,
      edit({ title: "Paris!", edited_at: early }),
      edit({ is_favorite: true, edited_at: late }),
    );
    expect(data).toMatchObject({ title: "Paris!", is_favorite: true });
    expect(lost).toEqual([]);
  });

  it("takes the later edit of one field and keeps the words that lost", () => {
    const mine = edit({ description: "mine", edited_at: late });
    const theirs = edit({ description: "theirs", edited_at: early });
    expect(merge("memories", base, mine, theirs)).toMatchObject({
      data: { description: "mine" },
      lost: [{ field: "description", value: "theirs" }],
    });
    expect(merge("memories", base, theirs, mine)).toMatchObject({
      data: { description: "mine" },
      lost: [{ field: "description", value: "theirs" }],
    });
  });

  it("does not see a difference in the order of JSON keys", () => {
    const { lost, data } = merge(
      "memories",
      base,
      edit({ title: "x", edited_at: early }),
      edit({ metadata: { size: 1, sticker: "cup" }, edited_at: late }),
    );
    expect([lost, data.title]).toEqual([[], "x"]);
  });

  it("lets an edit win over a deletion, whichever came later", () => {
    for (const [a, b] of [
      [early, late],
      [late, early],
    ] as const) {
      const deleted = edit({ deleted_at: a, edited_at: a });
      const edited = edit({ title: "Kept", edited_at: b });
      expect(merge("memories", base, deleted, edited).data).toMatchObject({
        title: "Kept",
        deleted_at: null,
      });
      expect(merge("memories", base, edited, deleted).data).toMatchObject({
        title: "Kept",
        deleted_at: null,
      });
    }
  });

  it("deletes when the other side did nothing", () => {
    const deleted = edit({ deleted_at: late, edited_at: late });
    expect(merge("memories", base, base, deleted).data.deleted_at).toBe(late);
    expect(merge("memories", base, deleted, base).data.deleted_at).toBe(late);
  });

  it("never puts the end before the start", () => {
    const { data } = merge(
      "memories",
      base,
      edit({ start_date: "2022-10-11", edited_at: late }),
      edit({ end_date: "2022-10-07", edited_at: early }),
    );
    expect([data.start_date, data.end_date]).toEqual(["2022-10-11", "2022-10-12"]);
  });
});
