/** 고치는 칸의 「스타일」 판에 늘어놓을 스타일: 묶음 */
import type { TSiteLook, TWornLook } from "components/sitePage/siteLook";
import { SITE_STYLES, TStyleId } from "./drawSample";
import { appLook } from "./render/app";
import { siteLook, TSiteStyleId } from "./render/site";
import { SKIN_IDS, SKINS, TSkinId } from "./skins";

export const looksOf = (kind: TWornLook["kind"]): readonly TStyleId[] => (kind === "app" ? SKIN_IDS : SITE_STYLES);

export const lookFor = (kind: TWornLook["kind"], id: TStyleId): TSiteLook =>
  kind === "app" ? appLook(SKINS[id as TSkinId]) : siteLook(id as TSiteStyleId);
