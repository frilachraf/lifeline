import { FIELDS, isSame, type Kind, type RowData, TEXT_FIELDS } from "./rows";

export interface MergeResult<K extends Kind> {
  data: RowData<K>;
  /** Text that lost against a later edit. It is kept in the local history. */
  lost: { field: string; value: string }[];
}

type AnyRow = Record<string, unknown> & { edited_at: string; deleted_at: string | null };

/** Times are compared by whether they are set, because the server rounds them. */
function changed(field: string, a: unknown, b: unknown): boolean {
  if (field === "uploaded_at") return Boolean(a) !== Boolean(b);
  return !isSame(a, b);
}

/** Whether two copies of a row would look different to a person. */
export function differs(kind: Kind, a: RowData, b: RowData): boolean {
  const [left, right] = [a as unknown as AnyRow, b as unknown as AnyRow];
  return (
    Boolean(left.deleted_at) !== Boolean(right.deleted_at) ||
    FIELDS[kind].some((field) => changed(field, left[field], right[field]))
  );
}

/**
 * Combines two edits of the same row, given the last copy both sides knew.
 *
 * - A field changed on one side only takes that change.
 * - A field changed on both sides takes the later edit.
 * - An edit wins over a deletion: losing a memory is worse than seeing it again.
 */
export function merge<K extends Kind>(
  kind: K,
  base: RowData<K> | null,
  local: RowData<K>,
  remote: RowData<K>,
): MergeResult<K> {
  const [before, mine, theirs] = [base, local, remote] as unknown as [
    AnyRow | null,
    AnyRow,
    AnyRow,
  ];
  const isMineLater = Date.parse(mine.edited_at) >= Date.parse(theirs.edited_at);
  const result: Record<string, unknown> = { ...theirs };
  const lost: MergeResult<K>["lost"] = [];
  let [hasMyEdit, hasTheirEdit] = [false, false];

  for (const field of FIELDS[kind] as string[]) {
    const mineChanged = !before || changed(field, before[field], mine[field]);
    const theirsChanged = !before || changed(field, before[field], theirs[field]);
    hasMyEdit ||= mineChanged;
    hasTheirEdit ||= theirsChanged;
    if (mineChanged && !theirsChanged) result[field] = mine[field];
    if (!mineChanged || !theirsChanged || !changed(field, mine[field], theirs[field])) continue;
    result[field] = isMineLater ? mine[field] : theirs[field];
    const loser = isMineLater ? theirs[field] : mine[field];
    if (TEXT_FIELDS.includes(field) && typeof loser === "string" && loser) {
      lost.push({ field, value: loser });
    }
  }

  // Dates come from two fields, so mixing two edits could put the end before the start.
  if (
    kind === "memories" &&
    result.end_date &&
    String(result.end_date) < String(result.start_date)
  ) {
    const later = isMineLater ? mine : theirs;
    for (const field of ["start_date", "end_date", "date_precision"]) result[field] = later[field];
  }

  const wasDeleted = Boolean(before?.deleted_at);
  if (mine.deleted_at && theirs.deleted_at) {
    result.deleted_at = theirs.deleted_at;
  } else if (mine.deleted_at || theirs.deleted_at) {
    const isDeletedByMe = Boolean(mine.deleted_at);
    // The side that is not deleted either never touched it, edited it, or brought it back.
    const otherActed = wasDeleted || (isDeletedByMe ? hasTheirEdit : hasMyEdit);
    result.deleted_at = otherActed && before ? null : (mine.deleted_at ?? theirs.deleted_at);
  }
  result.edited_at = isMineLater ? mine.edited_at : theirs.edited_at;
  return { data: result as unknown as RowData<K>, lost };
}
