/** 고치는 칸의 「스타일」 판에 늘어놓을 스타일: 묶음과 분위기 */
import type { TSiteLook, TWornLook } from "components/sitePage/siteLook";
import { SITE_STYLES, TStyleId } from "./drawSample";
import { appLook } from "./render/app";
import { siteLook, TSiteStyleId } from "./render/site";
import { SKIN_IDS, SKINS, TSkinId } from "./skins";

export const MOODS = ["calm", "formal", "warm", "bold", "lively"] as const;
export type TMood = (typeof MOODS)[number];

const MOODS_OF: Readonly<Record<TStyleId, readonly TMood[]>> = {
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

export const looksOf = (kind: TWornLook["kind"], mood?: TMood): TStyleId[] =>
  (kind === "app" ? SKIN_IDS : SITE_STYLES).filter((id) => !mood || MOODS_OF[id].includes(mood));

export const lookFor = (kind: TWornLook["kind"], id: TStyleId): TSiteLook =>
  kind === "app" ? appLook(SKINS[id as TSkinId]) : siteLook(id as TSiteStyleId);
