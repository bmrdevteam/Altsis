#!/usr/bin/env node
/**
 * 시간대 래칫. 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-timezone.mjs            검사
 *   node .github/scripts/check-timezone.mjs --update   줄어든 파일의 기준선을 낮춘다(올리지 않는다)
 *   node .github/scripts/check-timezone.mjs --init     기준선을 지금 수로 새로 쓴다(처음 한 번만, 사람 리뷰 대상)
 *   node .github/scripts/check-timezone.mjs --summary  지금 수를 종류별·영역별로 보여 준다(검사하지 않는다)
 * 규칙은 timeZone.mjs.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import {
  TIME_ZONE_KINDS,
  checkTimeZone,
  countTimeZone,
  countTimeZoneKinds,
  isTimeZoneTarget,
  lowerTimeZoneBaseline,
  sumByArea,
} from "./timeZone.mjs";

const BASELINE = ".github/timezone-baseline.json";
const EXCEPTIONS = ".github/timezone-exceptions.json";
const NOTE =
  "파일마다 시간대에 기대는 자리 수: Asia/Seoul, +09:00, 9 * 60(* 60), KST_MS류 상수, .setHours(, 현지 getter(getDay·getHours·getMinutes·getDate·getMonth·getFullYear), " +
  "toISOString().slice(0, 10)·.split(\"T\")[0], timeZone 없는 toLocaleDateString(·toLocaleTimeString(. 주석은 세지 않는다. 늘 수 없다. " +
  "집(utils/schoolTime.js, i18n/schoolTime.ts, i18n/format.ts)은 세지 않는다. 낮추기는 --update, 까닭 있는 예외는 timezone-exceptions.json.";

const tracked = execFileSync("git", ["ls-files", "backend/src", "frontend/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && fs.existsSync(file) && isTimeZoneTarget(file));
const texts = Object.fromEntries(tracked.map((file) => [file, fs.readFileSync(file, "utf8")]));
const counts = Object.fromEntries(
  tracked.map((file) => [file, countTimeZone(texts[file])]).filter(([, count]) => count > 0)
);

const write = (baseline) => fs.writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`);
const total = (values) => Object.values(values).reduce((sum, value) => sum + value, 0);

if (process.argv.includes("--summary")) {
  const kinds = Object.fromEntries(TIME_ZONE_KINDS.map((kind) => [kind, 0]));
  for (const file of Object.keys(counts)) {
    for (const [kind, count] of Object.entries(countTimeZoneKinds(texts[file]))) kinds[kind] += count;
  }
  console.log(`대상 ${tracked.length}개 파일, 있는 파일 ${Object.keys(counts).length}개, 모두 ${total(counts)}곳`);
  console.log("종류별:", JSON.stringify(kinds, null, 2));
  console.log("영역별:", JSON.stringify(sumByArea(counts), null, 2));
  process.exit(0);
}

if (process.argv.includes("--init")) {
  const files = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
  write({ note: NOTE, files });
  console.log(`${BASELINE} 기준선을 새로 썼습니다: ${Object.keys(files).length}개 파일, ${total(files)}곳.`);
  process.exit(0);
}

const baseline = JSON.parse(fs.readFileSync(BASELINE, "utf8"));
if (process.argv.includes("--update")) {
  write(lowerTimeZoneBaseline(counts, baseline));
  console.log(`${BASELINE} 기준선을 낮췄습니다(올리지 않음).`);
  process.exit(0);
}
const exceptions = fs.existsSync(EXCEPTIONS) ? JSON.parse(fs.readFileSync(EXCEPTIONS, "utf8")) : { files: {} };

const hasRef = (ref) => {
  try {
    execFileSync("git", ["rev-parse", "-q", "--verify", `${ref}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const targetRef = process.env.BASE_REF && hasRef(`origin/${process.env.BASE_REF}`) ? `origin/${process.env.BASE_REF}` : "";
// PR 쪽은 시험용 합친 커밋의 둘째 부모다(check-korean-regex.mjs와 같음).
const sourceRef = targetRef && hasRef("HEAD^2") ? "HEAD^2" : "";
const countAt = (ref, file) => {
  if (!ref) return null;
  try {
    return countTimeZone(
      execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 })
    );
  } catch {
    return null;
  }
};

const { errors, shrunk, gone } = checkTimeZone(counts, baseline, exceptions, {
  targetCountOf: (file) => countAt(targetRef, file),
  sourceCountOf: (file) => countAt(sourceRef, file),
});
for (const line of shrunk) console.log(`::notice::시간대에 기대는 자리가 줄었습니다(--update로 기준선을 낮출 수 있음) ${line}`);
for (const file of gone) console.log(`::notice::시간대에 기대는 자리가 0이 됐습니다(--update로 기준선에서 뺄 수 있음) ${file}`);
for (const line of errors) console.log(`::error::${line}`);
if (errors.length) process.exit(1);
console.log(`시간대 검사 통과: 대상 ${tracked.length}개, 있는 파일 ${Object.keys(counts).length}개, 모두 ${total(counts)}곳`);
