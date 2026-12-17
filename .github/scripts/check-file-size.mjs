#!/usr/bin/env node
/**
 * 큰 파일 성장 방지 래칫(#864). 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-file-size.mjs           검사(늘었거나 새 큰 파일이면 실패)
 *   node .github/scripts/check-file-size.mjs --update  줄어든 파일의 기준선을 낮춘다(올리지 않는다)
 * 대상 파일은 git이 추적하는 파일이다.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { checkSizes, countLines, isTarget, lowerBaseline } from "./fileSize.mjs";

const BASELINE = ".github/file-size-baseline.json";
const EXCEPTIONS = ".github/file-size-exceptions.json";

const tracked = execFileSync("git", ["ls-files", "backend/src", "frontend/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && isTarget(file) && fs.existsSync(file));
const sizes = Object.fromEntries(tracked.map((file) => [file, countLines(fs.readFileSync(file, "utf8"))]));
const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
const exceptions = JSON.parse(fs.readFileSync(EXCEPTIONS, "utf8"));

if (process.argv.includes("--update")) {
  fs.writeFileSync(BASELINE, `${JSON.stringify(lowerBaseline(sizes, baseline), null, 2)}\n`);
  console.log("기준선을 낮췄습니다(올리지 않음).");
  process.exit(0);
}

// PR이면 대상 브랜치(BASE_REF)와 PR 쪽(시험용 합친 커밋의 둘째 부모)에서의 줄 수를 본다.
const gitSize = (ref, file) => {
  try {
    const text = execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
    return countLines(text);
  } catch {
    return null;
  }
};
const hasRef = (ref) => {
  try {
    execFileSync("git", ["rev-parse", "-q", "--verify", `${ref}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const targetRef = process.env.BASE_REF && hasRef(`origin/${process.env.BASE_REF}`) ? `origin/${process.env.BASE_REF}` : "";
const sourceRef = targetRef && hasRef("HEAD^2") ? "HEAD^2" : "";
// 작업 브랜치(alter-feature-sweep)로 가는 PR만 대상 브랜치 줄 수로 조인다. 반영 PR(→ v20·test)은 이미 작업 PR에서 본 변경을 합친 것이다.
const RATCHET_BRANCHES = new Set(["alter-feature-sweep"]);
const sides = {
  targetSizeOf: (file) => (targetRef ? gitSize(targetRef, file) : null),
  sourceSizeOf: (file) => (sourceRef ? gitSize(sourceRef, file) : null),
  ratchetOnTarget: Boolean(targetRef) && RATCHET_BRANCHES.has(process.env.BASE_REF),
};

const { errors, shrunk, gone, inherited } = checkSizes(sizes, baseline, exceptions, sides);
for (const line of shrunk) console.log(`::notice::줄어든 파일(기준선을 --update로 낮출 수 있음) ${line}`);
for (const line of inherited) console.log(`::warning::이 PR이 키우지 않은 큰 파일(나눌 일) ${line}`);
for (const file of gone) console.log(`::notice::없어진 파일(--update로 기준선에서 뺄 수 있음) ${file}`);
if (errors.length) {
  for (const line of errors) console.log(`::error::${line}`);
  console.log("\n파일을 나눌 때는 PR 본문에 어떤 책임을 어디로 옮겼는지 적고, lint:deps와 시험이 나아졌는지 확인하세요(AGENTS.md 10번).");
  process.exit(1);
}
console.log(`큰 파일 검사 통과: 대상 ${tracked.length}개, 기준선 ${Object.keys(baseline.files).length}개`);
