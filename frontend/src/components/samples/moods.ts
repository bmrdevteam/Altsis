/** 스타일의 분위기. 「스타일」 판에서 이것으로 거른다 */
import type { TStyleId } from "./drawSample";

export const MOODS = ["calm", "formal", "warm", "bold", "lively"] as const;
export type TMood = (typeof MOODS)[number];

const TABLE: Readonly<Record<TStyleId, readonly TMood[]>> = {
  indigo: ["calm", "formal"],
  dancheong: ["formal"],
  porcelain: ["calm"],
  apricot: ["warm", "lively"],
  grid: ["bold"],
  ink: ["calm", "formal"],
  press: ["formal", "bold"],
  study: ["calm", "formal"],
  patch: ["warm"],
  riso: ["bold", "lively"],
  forest: ["calm", "warm"],
  scrap: ["warm"],
  chalk: ["warm", "lively"],
  window: ["lively"],
  night: ["calm"],
  arcade: ["bold", "lively"],
  note: ["warm"],
  jelly: ["warm", "lively"],
};

export const moodsOf = (id: TStyleId): readonly TMood[] => TABLE[id];
