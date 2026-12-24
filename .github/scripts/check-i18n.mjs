#!/usr/bin/env node
/**
 * 화면 문구 사전 검사. 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-i18n.mjs               사전 일치 + 전환 끝난 파일
 *   node .github/scripts/check-i18n.mjs --base HEAD   커밋 전: 고친 파일에서 뺀 한글 문구가 한국어 사전에 그대로 있는지도 본다
 * PR에서는 BASE_REF(대상 브랜치)와 견준다. 규칙은 i18n.mjs.
 * 화면을 전환하면 .github/i18n-converted.json의 paths에 그 경로를 더한다.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import {
  flattenKeys,
  isConvertedSource,
  koreanStrings,
  missingFromDictionary,
  removedKoreanStrings,
} from "./i18n.mjs";
import { BASE_LOCALE, dictionaryErrors, readLocales } from "./i18nFill.mjs";

const LOCALES_DIR = "frontend/src/i18n/locales";
const CONFIG = ".github/i18n-converted.json";

const errors = [];
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/* 1) 사전 일치 — i18n-fill.mjs --check와 같은 함수다 */
const byLocale = readLocales(LOCALES_DIR);
const locales = Object.keys(byLocale);
const baseNamespaces = Object.keys(byLocale[BASE_LOCALE]);
const dictionaryValues = baseNamespaces.flatMap((namespace) => Object.values(flattenKeys(byLocale[BASE_LOCALE][namespace])));
errors.push(...dictionaryErrors(byLocale, LOCALES_DIR));

/* 2) 전환 끝난 파일에는 한글 문구를 바로 쓰지 않는다 */
const config = readJson(CONFIG);
// allowRemoved는 { 까닭: [문구…] } 묶음이다(예전 모양인 배열도 받는다).
const allowRemoved = Array.isArray(config.allowRemoved)
  ? config.allowRemoved
  : Object.values(config.allowRemoved || {}).flat();
const converted = execFileSync("git", ["ls-files", "frontend/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => isConvertedSource(file, config.paths));
for (const file of converted) {
  const found = koreanStrings(fs.readFileSync(file, "utf8"));
  if (found.length) {
    errors.push(`${file}: 전환이 끝난 파일에 한글 문구를 바로 썼습니다 — 사전으로 옮기세요: ${found.slice(0, 5).map((v) => `「${v}」`).join(", ")}`);
  }
}

/* 3) 한국어 그대로: 뺀 문구는 한국어 사전에 글자 그대로 있어야 한다 */
const hasRef = (ref) => {
  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", ref], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const baseArg = process.argv.indexOf("--base");
const requested = baseArg >= 0 ? process.argv[baseArg + 1] : process.env.BASE_REF ? `origin/${process.env.BASE_REF}` : "";
const baseRef = requested && hasRef(requested) ? requested : "";
const textAt = (ref, file) => {
  try {
    return execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 });
  } catch {
    return null;
  }
};
let compared = 0;
if (baseRef) {
  for (const file of converted) {
    const before = textAt(baseRef, file);
    if (before == null) continue;
    compared += 1;
    const removed = removedKoreanStrings(before, fs.readFileSync(file, "utf8"));
    const missing = missingFromDictionary(removed, dictionaryValues, allowRemoved);
    if (missing.length) {
      errors.push(
        `${file}: 코드에서 뺀 한글 문구가 한국어 사전에 그대로 없습니다 — 한국어 화면이 바뀝니다: ${missing.map((v) => `「${v}」`).join(", ")}\n` +
          `  일부러 없앤 문구면 ${CONFIG}의 allowRemoved에 적으세요.`
      );
    }
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(
  `사전 검사 통과: 영역 ${baseNamespaces.length}개, 언어 ${locales.length}개, 전환 끝난 파일 ${converted.length}개` +
    (baseRef ? `, ${baseRef}와 견준 파일 ${compared}개.` : ".")
);
