/** 골든 세트 읽기. Jest의 babel 변환이 import.meta를 못 읽어 backend/ 기준 경로를 쓴다(loadScenarios.js와 같음). */

import fs from "node:fs";
import path from "node:path";
import { BOARD_WORK_FAMILIES } from "../../routing/rules/intent.js";
import { validateSplit } from "./schema.js";

export const ROUTING_DIR = path.join(process.cwd(), "src/alter/eval/routing");
export const SPLIT_FILES = Object.freeze({ dev: "golden.dev.json", heldout: "golden.heldout.json" });
export const BASELINE_FILE = path.join(ROUTING_DIR, "baseline.dev.json");

export const readSplitFile = (split) => {
  const file = SPLIT_FILES[split];
  if (!file) throw new Error(`알 수 없는 분할: ${split}`);
  return JSON.parse(fs.readFileSync(path.join(ROUTING_DIR, file), "utf8"));
};

/** 형식을 검사하고 문제 문장 목록을 돌려준다. 형식이 틀리면 던진다. */
export const loadSplit = (split) => {
  const data = readSplitFile(split);
  const errors = validateSplit(data, { split, families: Object.keys(BOARD_WORK_FAMILIES) });
  if (errors.length) throw new Error(`${SPLIT_FILES[split]} 형식 오류\n${errors.join("\n")}`);
  return data.cases;
};
