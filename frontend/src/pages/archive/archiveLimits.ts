import { byteLength } from "utils/byteLength";
import { TSchoolFormArchiveField } from "types/schools";
import { ArchiveChanges } from "./archiveChanges";

/**
 * 기록 글 칸의 최대 바이트(양식의 maxBytes). 서버(services/archiveFieldLimit.js)와 같은 규칙이다.
 * 넘게 쓴 글은 자르지 않는다. 칸에 그대로 두고 줄일 때까지 저장만 막는다.
 */
export const maxBytesOf = (field: Partial<TSchoolFormArchiveField>): number | null => {
  const max = Number(field.maxBytes);
  return (field.type ?? "input") === "input" && Number.isInteger(max) && max > 0 ? max : null;
};

export type OverLimit = { field: string; bytes: number; maxBytes: number };

/** 한 줄의 글 가운데 한도를 넘은 칸 */
export const overLimitsOf = (values: Record<string, any>, fields: TSchoolFormArchiveField[]): OverLimit[] =>
  fields.flatMap((field) => {
    const maxBytes = maxBytesOf(field);
    const bytes = maxBytes && field.label in values ? byteLength(values[field.label]) : 0;
    return maxBytes && bytes > maxBytes ? [{ field: field.label, bytes, maxBytes }] : [];
  });

/** 새로 쓰거나 고친 글 가운데 한도를 넘은 칸. 한도를 정하기 전에 저장된 글은 고치지 않는 한 막지 않는다. */
export const overLimits = (changes: ArchiveChanges, fields: TSchoolFormArchiveField[] | undefined): OverLimit[] =>
  [...changes.edited, ...changes.added].flatMap(({ values }) => overLimitsOf(values, fields ?? []));

/** 저장 단추에 적는 수: 고친 칸, 더한 줄, 지운 줄 */
export const countChanges = (changes: ArchiveChanges): number =>
  changes.edited.reduce((sum, one) => sum + Object.keys(one.values).length, 0) + changes.added.length + changes.removed.length;
