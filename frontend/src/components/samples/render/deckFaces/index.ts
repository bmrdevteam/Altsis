import type { TOwnDeckLookId } from "../../deckLooks";
import { arcade } from "./arcade";
import { chalk } from "./chalk";
import type { TDeckFace } from "./face";
import { forest } from "./forest";
import { jelly } from "./jelly";
import { night } from "./night";
import { note } from "./note";
import { patch } from "./patch";
import { press } from "./press";
import { riso } from "./riso";
import { scrap } from "./scrap";

export { drawFace } from "./body";

/** 발표에만 있는 스타일의 짜임 */
export const DECK_FACES: Readonly<Record<TOwnDeckLookId, TDeckFace>> = { chalk, note, scrap, riso, press, forest, patch, night, jelly, arcade };
