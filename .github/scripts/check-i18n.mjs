#!/usr/bin/env node
/**
 * 화면 문구 사전 검사. 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-i18n.mjs               사전 일치 + 전환 끝난 파일(한글 문구, 한국어로 고정한 날짜·수 로캘)
 *                                                     + 그 밖의 파일에 남은 한글 문자열이 .github/i18n-left-korean.json에 까닭과 함께 적혀 있는지
 *   node .github/scripts/check-i18n.mjs --base HEAD   커밋 전: 고친 파일에서 뺀 한글 문구가 한국어 사전에 그대로 있는지도 본다
 * PR에서는 BASE_REF(대상 브랜치)와 견준다. 규칙은 i18n.mjs.
 * 화면을 전환하면 .github/i18n-converted.json의 paths에 그 경로를 더한다.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  compareLocales,
  flattenKeys,
  isConvertedSource,
  koLocaleUses,
  koreanStrings,
  leftKoreanRules,
  missingFromDictionary,
  removedKoreanStrings,
  unexplainedKorean,
} from "./i18n.mjs";

const LOCALES_DIR = "frontend/src/i18n/locales";
const BASE_LOCALE = "ko";
const CONFIG = ".github/i18n-converted.json";
const LEFT_KOREAN = ".github/i18n-left-korean.json";

const errors = [];
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/* 1) 사전 일치 */
const locales = fs
  .readdirSync(LOCALES_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const namespacesOf = (locale) =>
  fs
    .readdirSync(path.join(LOCALES_DIR, locale))
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.replace(/\.json$/, ""))
    .sort();
const baseNamespaces = namespacesOf(BASE_LOCALE);
const dictionaryValues = [];
for (const namespace of baseNamespaces) {
  const base = readJson(path.join(LOCALES_DIR, BASE_LOCALE, `${namespace}.json`));
  dictionaryValues.push(...Object.values(flattenKeys(base)));
  for (const locale of locales.filter((name) => name !== BASE_LOCALE)) {
    const file = path.join(LOCALES_DIR, locale, `${namespace}.json`);
    if (!fs.existsSync(file)) {
      errors.push(`${namespace}: ${locale} 사전 파일이 없습니다(${file}).`);
      continue;
    }
    errors.push(...compareLocales(base, readJson(file), { otherName: locale, scope: namespace }));
  }
}
for (const locale of locales.filter((name) => name !== BASE_LOCALE)) {
  for (const namespace of namespacesOf(locale)) {
    if (!baseNamespaces.includes(namespace)) {
      errors.push(`${namespace}: ${BASE_LOCALE} 사전 파일이 없습니다(${locale}에만 있음).`);
    }
  }
}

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

/* 2-1) 전환 목록에 없는 파일의 한글 문자열은 까닭과 함께 적혀 있어야 한다(값·판별 낱말·Alter에 가는 글·파일 내용) */
const allSources = execFileSync("git", ["ls-files", "frontend/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => isConvertedSource(file, ["frontend/src/"]));
const leftRules = leftKoreanRules(readJson(LEFT_KOREAN).leftKorean);
const convertedSet = new Set(converted);
let leftFiles = 0;
for (const file of allSources) {
  if (convertedSet.has(file)) continue;
  const found = koreanStrings(fs.readFileSync(file, "utf8"));
  if (!found.length) continue;
  leftFiles += 1;
  const { listed, extra } = unexplainedKorean(file, found, leftRules);
  if (!extra.length) continue;
  const shown = extra.slice(0, 5).map((v) => `「${v}」`).join(", ");
  errors.push(
    listed
      ? `${file}: 전환 목록에 없는 파일에 새 한글 문구를 썼습니다 — 화면 문구면 사전으로 옮기세요: ${shown}\n  저장 값·판별 낱말·파일 내용·Alter에 가는 글이면 ${LEFT_KOREAN}의 이 파일 목록에 더하세요.`
      : `${file}: 한글 문구가 있는데 전환 목록(${CONFIG})에도 남은 한글 표(${LEFT_KOREAN})에도 없는 파일입니다 — 화면 문구는 사전으로 옮기고, 값이면 까닭과 함께 표에 적으세요: ${shown}`
  );
}

/* 4) 전환 끝난 파일은 날짜·수 표기 로캘을 한국어로 고정하지 않는다 */
// koLocaleAllowed는 { 까닭: [경로…] } 묶음이다 — 파일을 고칠 수 없는 동안만 쓰고, 보통은 그 줄 주석에 허용 표시를 적는다.
const koLocaleAllowed = new Set(Object.values(config.koLocaleAllowed || {}).flat());
for (const file of converted) {
  if (koLocaleAllowed.has(file)) continue;
  for (const use of koLocaleUses(fs.readFileSync(file, "utf8"))) {
    errors.push(
      `${file}:${use.line}: 날짜·수 표기 로캘을 한국어로 고정했습니다 — i18n/format.ts의 함수나 intlLocale()을 쓰세요: ${use.code}\n` +
        `  저장 값·파일 내용·Alter에 가는 글이라 일부러 두는 자리면 그 줄 끝에 「// i18n-allow: ko-KR — 까닭」을 적으세요.`
    );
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
  `사전 검사 통과: 영역 ${baseNamespaces.length}개, 언어 ${locales.length}개, 전환 끝난 파일 ${converted.length}개, 값 한글이 남은 파일 ${leftFiles}개` +
    (baseRef ? `, ${baseRef}와 견준 파일 ${compared}개.` : ".")
);
