import { chalk } from "./chalk";
import type { TFace } from "./face";
import { forest } from "./forest";
import { patch } from "./patch";
import { press } from "./press";
import { riso } from "./riso";
import { scrap } from "./scrap";
import { study } from "./study";
import { windowFace } from "./window";

/** 홈페이지에만 있는 스타일. 고르는 창에 이 차례로 나온다 */
export const FACE_IDS = ["press", "study", "patch", "riso", "forest", "scrap", "chalk", "window"] as const;
export type TFaceId = (typeof FACE_IDS)[number];
export const FACES: Readonly<Record<TFaceId, TFace<TFaceId>>> = { press, study, patch, riso, forest, scrap, chalk, window: windowFace };
