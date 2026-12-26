import { PLAY_APPS } from "./contents/apps/play";
import { ROOM_APPS } from "./contents/apps/room";
import { RUN_APPS } from "./contents/apps/run";
import { STUDY_APPS } from "./contents/apps/study";
import { DECKS } from "./contents/decks";
import { LETTERS } from "./contents/letters";
import { PAPERS } from "./contents/papers";
import { SHEETS } from "./contents/sheets";
import { SITES } from "./contents/sites";
import type { TSample } from "./types";

export const SAMPLES: readonly TSample[] = [...LETTERS, ...PAPERS, ...SHEETS, ...DECKS, ...SITES, ...RUN_APPS, ...PLAY_APPS, ...STUDY_APPS, ...ROOM_APPS];
