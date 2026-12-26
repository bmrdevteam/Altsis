import { APPS } from "./contents/apps";
import { DECKS } from "./contents/decks";
import { LETTERS } from "./contents/letters";
import { PAPERS } from "./contents/papers";
import { SHEETS } from "./contents/sheets";
import { SITES } from "./contents/sites";
import type { TSample } from "./types";

export const SAMPLES: readonly TSample[] = [...LETTERS, ...PAPERS, ...SHEETS, ...DECKS, ...SITES, ...APPS];
