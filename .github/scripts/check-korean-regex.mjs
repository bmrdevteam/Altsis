#!/usr/bin/env node
/**
 * 한국어 정규식 래칫(#870·#872). 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-korean-regex.mjs           검사
 *   node .github/scripts/check-korean-regex.mjs --update  줄어든 파일의 기준선을 낮춘다(올리지 않는다)
 *   node .github/scripts/check-korean-regex.mjs --init    기준선을 지금 수로 새로 쓴다(처음 한 번만, 사람 리뷰 대상)
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { checkKoreanRegex, countKoreanRegex, isTarget, lowerKoreanRegexBaseline, splitCounts } from "./koreanRegex.mjs";

const BASELINE = ".github/korean-regex-baseline.json";
const EXCEPTIONS = ".github/korean-regex-exceptions.json";
const NOTE = "파일마다 한글이 든 정규식 수. 늘 수 없다(#870·#872). home(routing/rules/)은 바깥에서 줄어든 만큼만 늘 수 있다. 낮추기는 --update, 까닭 있는 예외는 korean-regex-exceptions.json.";

const tracked = execFileSync("git", ["ls-files", "backend/src", "frontend/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && isTarget(file) && fs.existsSync(file));
const counts = Object.fromEntries(
  tracked.map((file) => [file, countKoreanRegex(fs.readFileSync(file, "utf8"))]).filter(([, count]) => count > 0)
);

if (process.argv.includes("--init")) {
  const { outside, home } = splitCounts(counts);
  const files = Object.fromEntries(Object.entries(outside).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(BASELINE, `${JSON.stringify({ note: NOTE, home, files }, null, 2)}\n`);
  console.log(`기준선을 새로 썼습니다: 바깥 ${Object.keys(files).length}개 파일, 규칙 집 ${JSON.stringify(home)}`);
  process.exit(0);
}
const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
const exceptions = JSON.parse(fs.readFileSync(EXCEPTIONS, "utf8"));
if (process.argv.includes("--update")) {
  fs.writeFileSync(BASELINE, `${JSON.stringify(lowerKoreanRegexBaseline(counts, baseline), null, 2)}\n`);
  console.log("기준선을 낮췄습니다(올리지 않음).");
  process.exit(0);
}

const hasRef = (ref) => {
  try {
    execFileSync("git", ["rev-parse", "-q", "--verify", `${ref}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const targetRef = process.env.BASE_REF && hasRef(`origin/${process.env.BASE_REF}`) ? `origin/${process.env.BASE_REF}` : "";
// PR 쪽은 시험용 합친 커밋의 둘째 부모다(check-file-size.mjs와 같음).
const sourceRef = targetRef && hasRef("HEAD^2") ? "HEAD^2" : "";
const countAt = (ref, file) => {
  if (!ref) return null;
  try {
    const text = execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
    return countKoreanRegex(text);
  } catch {
    return null;
  }
};
const targetCountOf = (file) => countAt(targetRef, file);
const sourceCountOf = (file) => countAt(sourceRef, file);
// 작업 브랜치로 가는 PR만 대상 브랜치 수로 조인다. 반영 PR(→ v20·test)은 작업 PR에서 이미 본 변경을 합친 것이다.
const ratchetOnTarget = Boolean(targetRef) && process.env.BASE_REF === "alter-feature-sweep";

const { errors, shrunk, gone } = checkKoreanRegex(counts, baseline, exceptions, { targetCountOf, sourceCountOf, ratchetOnTarget });
for (const line of shrunk) console.log(`::notice::한국어 정규식이 줄었습니다(--update로 기준선을 낮출 수 있음) ${line}`);
for (const file of gone) console.log(`::notice::한국어 정규식이 없어졌습니다(--update로 기준선에서 뺄 수 있음) ${file}`);
if (errors.length) {
  for (const line of errors) console.log(`::error::${line}`);
  process.exit(1);
}
console.log(`한국어 정규식 검사 통과: 대상 ${tracked.length}개, 한국어 정규식이 있는 파일 ${Object.keys(counts).length}개`);
