#!/usr/bin/env node
/**
 * 영어 사전 채우기(#2687). 저장소 뿌리에서 돈다. 문구는 한국어 사전에만 쓰고, 빠진 영어는 이 명령으로 찾아 넣는다.
 *   node .github/scripts/i18n-fill.mjs                  한국어 사전에만 있는 키: 한국어 글, 이웃 키의 영어(말투), 걸리는 용어
 *   node .github/scripts/i18n-fill.mjs --json           같은 것을 JSON으로(fill 칸이 --apply에 넣을 빈 틀이다)
 *   node .github/scripts/i18n-fill.mjs --apply 파일.json  { "영역:키": "영어 글" }을 검사한 뒤 영어 사전의 제자리에 넣는다
 *   node .github/scripts/i18n-fill.mjs --check          사전이 어긋나면 1로 끝난다(check-i18n.mjs의 사전 일치 검사와 같은 함수)
 *   node .github/scripts/i18n-fill.mjs --long [영역…]    영어가 한국어보다 한참 넓은 짧은 문구(경고일 뿐 막지 않는다). --narrow는 단추·탭·이름표 키만
 *   node .github/scripts/i18n-fill.mjs --varied         같은 한국어 문구가 여러 영어로 옮겨진 것
 * 영어는 용어집(frontend/src/i18n/TERMS.md)에 맞춰 쓴다. --locales <폴더>로 다른 사전 폴더를 볼 수 있다.
 */
import fs from "node:fs";
import { flattenKeys } from "./i18n.mjs";
import { applyFill, BASE_LOCALE, dictionaryErrors, glossaryHits, longInEnglish, missingKeys, neighbours, parseGlossary, readLocales, variedEnglish } from "./i18nFill.mjs";

const TERMS = "frontend/src/i18n/TERMS.md";
const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueOf = (flag) => (has(flag) ? args[args.indexOf(flag) + 1] : undefined);
const dir = valueOf("--locales") || "frontend/src/i18n/locales";
const top = Number(valueOf("--top")) || 40;
const names = args.filter((arg, index) => !arg.startsWith("--") && !["--locales", "--apply", "--top"].includes(args[index - 1]));
const quote = (text) => `「${String(text).replace(/\n/g, "⏎")}」`;

const longLine = (row) => `  ${row.id}  ${quote(row.ko)} ${row.koEm} → ${quote(row.en)} ${row.enEm}`;

// 끝낼 때 process.exit을 부르지 않는다 — 파이프로 받는 긴 출력(--json)이 잘린다.
const main = () => {
  if (has("--apply")) {
    const file = valueOf("--apply");
    if (!file || !fs.existsSync(file)) {
      console.error('--apply 뒤에 { "영역:키": "영어 글" } 파일을 적습니다.');
      process.exitCode = 2;
      return;
    }
    const { errors, written, entries } = applyFill(dir, JSON.parse(fs.readFileSync(file, "utf8")));
    if (errors.length) {
      console.error(`${errors.join("\n")}\n넣지 않았습니다(${errors.length}건). 고친 뒤 다시 돌리세요.`);
      process.exitCode = 1;
      return;
    }
    for (const { file: target, ids } of written) console.log(`${target}: ${ids.length}개 넣음`);
    const ids = new Set(entries.map((entry) => entry.id));
    const long = longInEnglish(readLocales(dir)).filter((row) => ids.has(row.id));
    if (long.length) console.log(`\n길이 경고 ${long.length}개 — 좁은 자리(단추·탭·표 머리)에 쓰이면 더 짧게:\n${long.map(longLine).join("\n")}`);
    const left = missingKeys(readLocales(dir)).missing.length;
    console.log(left ? `\n아직 영어가 빠진 키 ${left}개.` : "\n영어가 빠진 키 없음.");
    return;
  }

  const byLocale = readLocales(dir);

  if (has("--check")) {
    const errors = dictionaryErrors(byLocale, dir);
    if (errors.length) {
      console.error(`${errors.join("\n")}\n사전이 어긋납니다(${errors.length}건). 빠진 영어는 node .github/scripts/i18n-fill.mjs 로 보고 --apply로 넣습니다.`);
      process.exitCode = 1;
      return;
    }
    console.log("사전 일치: 빠진 키·다른 변수 없음.");
    return;
  }

  if (has("--long")) {
    const all = longInEnglish(byLocale).filter((row) => names.length === 0 || names.includes(row.id.split(":")[0]));
    const rows = has("--narrow") ? all.filter((row) => row.narrow) : all;
    if (has("--json")) console.log(JSON.stringify(rows, null, 2));
    else {
      console.log(`영어가 한참 더 넓은 짧은 문구 ${all.length}개(좁은 자리로 어림한 키 ${all.filter((row) => row.narrow).length}개) 가운데 ${Math.min(top, rows.length)}개 — 너비는 글자 크기를 1로 본 어림값`);
      for (const row of rows.slice(0, top)) console.log(longLine(row));
    }
    return;
  }

  if (has("--varied")) {
    const rows = variedEnglish(byLocale);
    if (has("--json")) console.log(JSON.stringify(rows, null, 2));
    else {
      console.log(`같은 한국어 문구가 여러 영어로 옮겨진 것 ${rows.length}개 가운데 ${Math.min(top, rows.length)}개`);
      for (const row of rows.slice(0, top)) console.log(`  ${quote(row.ko)} → ${row.en.map((form) => `${form.text} (${form.ids.length}, ${form.ids[0]})`).join(" · ")}`);
    }
    return;
  }

  const { missing, extra } = missingKeys(byLocale);
  const glossary = fs.existsSync(TERMS) ? parseGlossary(fs.readFileSync(TERMS, "utf8")) : [];
  const flat = (locale, namespace) => flattenKeys(byLocale[locale]?.[namespace] || {});
  const detailed = missing.map((row) => ({
    ...row,
    neighbours: neighbours(flat(BASE_LOCALE, row.namespace), flat("en", row.namespace), row.key),
    terms: glossaryHits(row.ko, glossary).map(({ ko, en, note }) => ({ ko, en, note })),
  }));

  if (has("--json")) {
    console.log(JSON.stringify({ missing: detailed, extra, fill: Object.fromEntries(missing.map((row) => [row.id, ""])) }, null, 2));
    return;
  }
  if (!missing.length && !extra.length) {
    console.log("영어가 빠진 키 없음.");
    return;
  }
  for (const namespace of [...new Set(detailed.map((row) => row.namespace))]) {
    const rows = detailed.filter((row) => row.namespace === namespace);
    console.log(`\n${namespace} — 영어가 빠진 키 ${rows.length}개`);
    for (const row of rows) {
      console.log(`  ${row.id}\n    한국어: ${quote(row.ko)}`);
      for (const near of row.neighbours) console.log(`    이웃: ${near.key} ${quote(near.ko)} → ${quote(near.en)}`);
      if (row.terms.length) console.log(`    용어: ${row.terms.map((term) => `${term.ko} → ${term.en}${term.note ? ` (${term.note})` : ""}`).join(" · ")}`);
    }
  }
  if (extra.length) {
    console.log(`\n영어 사전에만 있는 키 ${extra.length}개 — 한국어 사전에 더하거나 영어에서 지웁니다:`);
    for (const row of extra) console.log(`  ${row.id} ${quote(row.en)}`);
  }
  if (missing.length) {
    console.log(`\n채우는 법: 용어집(${TERMS})에 맞춰 { "영역:키": "영어 글" } 파일을 만들어(빈 틀: --json의 fill)\n  node .github/scripts/i18n-fill.mjs --apply <파일.json>`);
  }
};
main();
