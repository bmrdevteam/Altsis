/** 스타일의 분위기. 「스타일」 판에서 이것으로 거른다 */
import type { TStyleId } from "./drawSample";

export const MOODS = ["calm", "formal", "warm", "bold", "lively", "mystic", "handmade", "retro"] as const;
export type TMood = (typeof MOODS)[number];

const TABLE: Readonly<Record<TStyleId, readonly TMood[]>> = {
  indigo: ["calm", "formal"],
  dancheong: ["formal"],
  porcelain: ["calm"],
  apricot: ["warm", "lively"],
  grid: ["bold"],
  ink: ["calm", "formal"],
  press: ["formal", "bold", "retro"],
  study: ["calm", "formal"],
  patch: ["warm", "handmade"],
  riso: ["bold", "lively", "retro"],
  forest: ["calm", "warm", "mystic"],
  scrap: ["warm", "handmade"],
  chalk: ["warm", "lively", "handmade"],
  window: ["lively", "retro"],
  night: ["calm", "mystic"],
  arcade: ["bold", "lively", "retro"],
  note: ["warm", "handmade"],
  jelly: ["warm", "lively"],
};

export const moodsOf = (id: TStyleId): readonly TMood[] => TABLE[id];
/** 늘어놓은 스타일 가운데 하나라도 있는 분위기. 고를 것이 없는 이름은 보이지 않는다 */
export const moodsIn = (ids: readonly TStyleId[]): TMood[] => MOODS.filter((mood) => ids.some((id) => TABLE[id].includes(mood)));
