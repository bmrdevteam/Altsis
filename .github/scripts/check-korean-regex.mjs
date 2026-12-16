#!/usr/bin/env node
/**
 * 한국어 판정 래칫(#870·#872, 6단계). 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-korean-regex.mjs           검사
 *   node .github/scripts/check-korean-regex.mjs --update  줄어든 파일의 기준선을 낮춘다(올리지 않는다)
 *   node .github/scripts/check-korean-regex.mjs --init    기준선을 지금 수로 새로 쓴다(처음 한 번만, 사람 리뷰 대상)
 * 두 가지를 같은 규칙으로 센다: 한글이 든 정규식(전체 대상), Alter 코드의 한글 낱말 목록 항목과 끝말 비교(6단계).
 * --init·--update 뒤에 --words를 붙이면 낱말 기준선만 다룬다.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import {
  checkKoreanRegex,
  countKoreanRegex,
  countKoreanWords,
  isTarget,
  isWordTarget,
  lowerKoreanRegexBaseline,
  splitCounts,
} from "./koreanRegex.mjs";

const KINDS = [
  {
    key: "regex",
    label: "한국어 정규식 수가",
    baseline: ".github/korean-regex-baseline.json",
    exceptions: ".github/korean-regex-exceptions.json",
    count: countKoreanRegex,
    target: isTarget,
    note: "파일마다 한글이 든 정규식 수. 늘 수 없다(#870·#872). home(routing/rules/)은 바깥에서 줄어든 만큼만 늘 수 있다. 낮추기는 --update, 까닭 있는 예외는 korean-regex-exceptions.json.",
  },
  {
    key: "words",
    label: "한국어 낱말 목록 항목·끝말 비교 수가",
    baseline: ".github/korean-words-baseline.json",
    exceptions: ".github/korean-words-exceptions.json",
    count: countKoreanWords,
    target: (file) => isTarget(file) && isWordTarget(file),
    note: "Alter 코드 파일마다 한글 낱말 목록 항목([\"옮겨\", \"바꿔\"])과 한글 끝말 비교(.endsWith·.startsWith·.includes(\"줘\")) 수. 정규식을 줄인 만큼 이쪽으로 옮겨 가지 않게 늘 수 없다(6단계). 낮추기는 --update --words, 까닭 있는 예외는 korean-words-exceptions.json.",
  },
];

const only = process.argv.includes("--words") ? ["words"] : process.argv.includes("--regex") ? ["regex"] : null;
const kinds = KINDS.filter((kind) => !only || only.includes(kind.key));
const allFiles = execFileSync("git", ["ls-files", "backend/src", "frontend/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && fs.existsSync(file));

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
const textAt = (ref, file) => {
  if (!ref) return null;
  try {
    return execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
};
// 작업 브랜치로 가는 PR만 대상 브랜치 수로 조인다. 반영 PR(→ v20·test)은 작업 PR에서 이미 본 변경을 합친 것이다.
const ratchetOnTarget = Boolean(targetRef) && process.env.BASE_REF === "alter-feature-sweep";

let failed = false;
for (const kind of kinds) {
  const tracked = allFiles.filter(kind.target);
  const counts = Object.fromEntries(
    tracked.map((file) => [file, kind.count(fs.readFileSync(file, "utf8"))]).filter(([, count]) => count > 0)
  );
  if (process.argv.includes("--init")) {
    const { outside, home } = splitCounts(counts);
    const files = Object.fromEntries(Object.entries(outside).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(kind.baseline, `${JSON.stringify({ note: kind.note, home, files }, null, 2)}\n`);
    console.log(`${kind.baseline} 기준선을 새로 썼습니다: 바깥 ${Object.keys(files).length}개 파일, 규칙 집 ${JSON.stringify(home)}`);
    continue;
  }
  const baseline = JSON.parse(fs.readFileSync(kind.baseline, "utf8"));
  const exceptions = fs.existsSync(kind.exceptions) ? JSON.parse(fs.readFileSync(kind.exceptions, "utf8")) : { files: {} };
  if (process.argv.includes("--update")) {
    fs.writeFileSync(kind.baseline, `${JSON.stringify(lowerKoreanRegexBaseline(counts, baseline), null, 2)}\n`);
    console.log(`${kind.baseline} 기준선을 낮췄습니다(올리지 않음).`);
    continue;
  }
  const countAt = (ref, file) => {
    const text = textAt(ref, file);
    return text === null ? null : kind.count(text);
  };
  const { errors, shrunk, gone } = checkKoreanRegex(counts, baseline, exceptions, {
    targetCountOf: (file) => countAt(targetRef, file),
    sourceCountOf: (file) => countAt(sourceRef, file),
    ratchetOnTarget,
    label: kind.label,
  });
  for (const line of shrunk) console.log(`::notice::${kind.label} 줄었습니다(--update로 기준선을 낮출 수 있음) ${line}`);
  for (const file of gone) console.log(`::notice::${kind.label} 0이 됐습니다(--update로 기준선에서 뺄 수 있음) ${file}`);
  for (const line of errors) console.log(`::error::${line}`);
  if (errors.length) failed = true;
  else console.log(`${kind.label.replace(/ 수가$/, "")} 검사 통과: 대상 ${tracked.length}개, 있는 파일 ${Object.keys(counts).length}개`);
}
if (failed) process.exit(1);
