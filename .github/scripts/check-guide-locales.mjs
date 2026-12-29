#!/usr/bin/env node
/**
 * 안내 문서 언어판의 뒤처짐 검사. 저장소 뿌리에서 돈다.
 *   node .github/scripts/check-guide-locales.mjs                  문서별 상태(없음은 줄이지 않고 수만) + 요약 한 줄
 *   node .github/scripts/check-guide-locales.mjs --all            「없음」인 문서도 줄마다 보인다
 *   node .github/scripts/check-guide-locales.mjs --json           기계가 읽는 꼴
 *   node .github/scripts/check-guide-locales.mjs --strict         뒤처짐·머리 줄 없음·짝 없음이 있으면 실패(기본은 경고만)
 *   node .github/scripts/check-guide-locales.mjs --stamp <경로…>   그 언어 문서의 머리에 지금 한국어 내용의 지문을 적는다
 *                                                                 (경로: documentation/en/user-guide/docs.md)
 * 한국어 문서가 원본이다(documentation/<키>). 다른 언어판은 documentation/<언어>/<같은 키>이고, 첫 줄에
 * 「어느 한국어 내용을 보고 옮겼는지」가 적힌다. 한국어가 바뀌면 지문이 달라져 「뒤처짐」이 된다.
 * 그 언어판이 없는 것은 문제가 아니다(화면과 Alter가 한국어 문서를 보인다). 규칙은 guideLocales.mjs.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  GUIDE_LOCALES,
  SCREEN_EXTRA_DOCS,
  STATE_LABEL,
  collectGuideDocs,
  guideLocaleRows,
  guideSourceHash,
  hangulLines,
  localizedPath,
  needsWork,
  sourcePath,
  summaryLine,
  withSourceMark,
} from "./guideLocales.mjs";

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const repoRoot = process.cwd();
const HANGUL_LINES_SHOWN = 5;
const HISTORY_DEPTH = 300;

const read = (file) => fs.readFileSync(path.join(repoRoot, file), "utf8");

/** documentation/en/user-guide/docs.md → { locale: "en", key: "user-guide/docs.md" } */
const parseLocalizedPath = (file) => {
  const rel = path.relative(repoRoot, path.resolve(repoRoot, file)).split(path.sep).join("/");
  for (const locale of GUIDE_LOCALES) {
    const prefix = localizedPath(locale, "");
    if (rel.startsWith(prefix) && rel.endsWith(".md")) return { locale, key: rel.slice(prefix.length), rel };
  }
  return null;
};

if (has("--stamp")) {
  const files = args.slice(args.indexOf("--stamp") + 1).filter((arg) => !arg.startsWith("--"));
  if (!files.length) {
    console.error("--stamp 뒤에 고친 문서의 경로를 적습니다(예: documentation/en/user-guide/docs.md).");
    process.exit(2);
  }
  let failed = false;
  for (const file of files) {
    const parsed = parseLocalizedPath(file);
    const source = parsed && sourcePath(parsed.key, SCREEN_EXTRA_DOCS);
    if (!parsed || !fs.existsSync(path.join(repoRoot, parsed.rel))) {
      console.error(`${file}: 언어판 문서가 아닙니다(${GUIDE_LOCALES.map((locale) => localizedPath(locale, "…")).join(", ")}).`);
      failed = true;
    } else if (!fs.existsSync(path.join(repoRoot, source))) {
      console.error(`${parsed.rel}: 한국어 짝(${source})이 없습니다.`);
      failed = true;
    } else {
      const hash = guideSourceHash(read(source));
      fs.writeFileSync(path.join(repoRoot, parsed.rel), withSourceMark(read(parsed.rel), hash));
      console.log(`${parsed.rel}: ${source}의 지금 내용(${hash})을 보고 옮긴 것으로 적었습니다.`);
    }
  }
  process.exit(failed ? 1 : 0);
}

/** 머리에 적힌 지문과 같은 내용이던 한국어 문서의 커밋(없으면 null). 뒤처진 문서에만 부른다. */
const commitWithHash = (file, hash) => {
  try {
    const commits = execFileSync("git", ["log", `-${HISTORY_DEPTH}`, "--format=%H", "--", file], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n")
      .filter(Boolean);
    for (const commit of commits) {
      const text = execFileSync("git", ["show", `${commit}:${file}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 });
      if (guideSourceHash(text) === hash) return commit.slice(0, 10);
    }
  } catch {
    // git 기록을 못 읽으면(얕은 체크아웃 등) 바뀐 곳 안내만 덜 자세해진다.
  }
  return null;
};

const collected = collectGuideDocs({ repoRoot, extraDocs: SCREEN_EXTRA_DOCS });
const report = {};
const warnings = [];
let work = 0;

for (const locale of GUIDE_LOCALES) {
  const rows = guideLocaleRows(collected, locale).map((row) => {
    const file = localizedPath(locale, row.key);
    const source = sourcePath(row.key, SCREEN_EXTRA_DOCS);
    const out = { ...row, file, source };
    if (row.state === "stale") {
      const since = commitWithHash(source, row.markHash);
      out.diff = since ? `git diff ${since} -- ${source}` : `git log -p -- ${source}`;
    }
    if (row.state !== "missing") out.hangul = hangulLines(read(file));
    return out;
  });
  report[locale] = rows;
  work += rows.filter(needsWork).length;

  if (has("--json")) continue;
  for (const row of rows) {
    if (row.state === "missing" && !has("--all")) continue;
    const label = STATE_LABEL[row.state];
    if (row.state === "missing") console.log(`  ${label}  ${row.key}`);
    else if (row.state === "current") console.log(`  ${label}  ${row.file}`);
    else if (row.state === "stale") {
      console.log(`  ${label}  ${row.file} — 한국어가 바뀌었습니다. 바뀐 곳: ${row.diff}`);
      warnings.push(`file=${row.file}::한국어 문서(${row.source})가 이 문서를 옮긴 뒤 바뀌었습니다. 바뀐 곳: ${row.diff} — 고친 뒤 --stamp ${row.file}`);
    } else if (row.state === "unstamped") {
      console.log(`  ${label}  ${row.file} — 무엇을 보고 옮겼는지 적히지 않았습니다. 한국어와 맞춘 뒤 --stamp ${row.file}`);
      warnings.push(`file=${row.file}::머리 줄(guide-source-ko)이 없습니다. 한국어 문서(${row.source})와 맞춘 뒤 --stamp ${row.file}`);
    } else {
      console.log(`  ${label}  ${row.file} — 한국어 문서(${row.source})가 없습니다. 옮겼으면 함께 옮기고, 지웠으면 지웁니다.`);
      warnings.push(`file=${row.file}::한국어 짝(${row.source})이 없는 문서입니다(화면과 Alter에 보이지 않습니다).`);
    }
    const hangul = row.hangul || [];
    for (const hit of hangul.slice(0, HANGUL_LINES_SHOWN)) {
      warnings.push(`file=${row.file},line=${hit.line}::${locale} 문서에 한글이 있습니다(화면·자료 이름을 따온 것이면 둡니다): ${hit.text.trim().slice(0, 80)}`);
    }
    if (hangul.length) console.log(`        한글이 섞인 줄 ${hangul.length}곳: ${hangul.slice(0, 12).map((hit) => hit.line).join(", ")}${hangul.length > 12 ? " …" : ""}`);
  }
  console.log(summaryLine(locale, rows));
}

if (has("--json")) console.log(JSON.stringify(report, null, 2));
else for (const line of warnings) console.log(`::${has("--strict") && !line.includes("한글이 있습니다") ? "error" : "warning"} ${line}`);

if (has("--strict") && work > 0) {
  if (!has("--json")) console.error(`고칠 언어판 문서 ${work}개(뒤처짐·머리 줄 없음·짝 없음).`);
  process.exit(1);
}
