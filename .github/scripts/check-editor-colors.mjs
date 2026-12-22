#!/usr/bin/env node
/**
 * 에디터 화면 색 래칫. 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-editor-colors.mjs           검사
 *   node .github/scripts/check-editor-colors.mjs --update  줄어든 파일의 기준선을 낮춘다(올리지 않는다)
 *   node .github/scripts/check-editor-colors.mjs --init    기준선을 지금 수로 새로 쓴다(처음 한 번만, 사람 리뷰 대상)
 * 규칙은 editorColors.mjs.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import {
  checkEditorColors,
  countDirectColors,
  isEditorStyle,
  lowerEditorColorBaseline,
} from "./editorColors.mjs";

const BASELINE = ".github/editor-color-baseline.json";
const NOTE =
  "에디터 스타일 파일마다 바로 쓴 색(#hex, rgb(), hsl()) 수. 늘 수 없다. var(--이름, 대체값)의 대체값은 세지 않는다. 낮추기는 --update.";

const tracked = execFileSync("git", ["ls-files", "frontend/src"], { encoding: "utf8" })
  .split("\n")
  .filter(isEditorStyle);
const counts = Object.fromEntries(
  tracked.map((file) => [file, countDirectColors(fs.readFileSync(file, "utf8"))])
);

const write = (baseline) => fs.writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`);

if (process.argv.includes("--init")) {
  const files = Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0));
  write({ note: NOTE, files });
  console.log(`에디터 색 기준선을 새로 썼습니다: ${Object.keys(files).length}개 파일.`);
  process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
if (process.argv.includes("--update")) {
  write(lowerEditorColorBaseline(counts, baseline));
  console.log("에디터 색 기준선을 낮췄습니다.");
  process.exit(0);
}

const { errors, shrunk } = checkEditorColors(counts, baseline);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
if (shrunk.length) {
  console.log(`줄어든 파일(기준선을 낮추려면 --update):\n${shrunk.join("\n")}`);
}
console.log(`에디터 색 검사 통과: 대상 ${tracked.length}개 파일.`);
