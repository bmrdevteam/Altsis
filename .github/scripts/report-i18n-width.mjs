#!/usr/bin/env node
/**
 * 영어에서 넘칠 위험이 큰 문구 목록(#2725). 저장소 뿌리에서 돈다. 검사가 아니라 보고다 — 늘 0으로 끝난다.
 *   node .github/scripts/report-i18n-width.mjs                 영역별 개수와 가장 넓은 40개
 *   node .github/scripts/report-i18n-width.mjs --top 200 admin  admin 영역에서 200개
 * 한국어가 짧은(이름표·단추·표 머리글로 쓰일 만한) 문구 가운데 영어가 1.6배 넘게, 두 글자 너비 넘게 더 넓은 것을 낸다.
 * 고정 너비 자리(표 칸, 이름 칸, 메뉴)에 쓰인 문구면 영어 화면에서 겹치거나 갈라지는지 눈으로 확인한다.
 */
import fs from "node:fs";
import path from "node:path";
import { flattenKeys } from "./i18n.mjs";
import { widerInEnglish } from "./i18nWidth.mjs";

const LOCALES_DIR = "frontend/src/i18n/locales";
const args = process.argv.slice(2);
const topAt = args.indexOf("--top");
const top = topAt >= 0 ? Number(args[topAt + 1]) || 40 : 40;
const only = args.filter((arg, index) => !arg.startsWith("--") && args[index - 1] !== "--top");
const read = (locale, namespace) => flattenKeys(JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, locale, `${namespace}.json`), "utf8")));

const namespaces = fs
  .readdirSync(path.join(LOCALES_DIR, "ko"))
  .filter((name) => name.endsWith(".json"))
  .map((name) => name.replace(/\.json$/, ""))
  .filter((name) => only.length === 0 || only.includes(name))
  .sort();
const rows = [];
for (const namespace of namespaces) {
  const found = widerInEnglish(read("ko", namespace), read("en", namespace));
  console.log(`${namespace}: ${found.length}개`);
  rows.push(...found.map((row) => ({ ...row, key: `${namespace}:${row.key}` })));
}
rows.sort((a, b) => b.enEm - b.koEm - (a.enEm - a.koEm));
console.log(`\n영어가 한참 더 넓은 짧은 문구 ${rows.length}개 가운데 ${Math.min(top, rows.length)}개 (너비는 글자 크기를 1로 본 어림값)`);
for (const row of rows.slice(0, top)) {
  console.log(`  ${row.key}  「${row.ko}」 ${row.koEm} → 「${row.en}」 ${row.enEm} (가장 긴 낱말 ${row.word})`);
}
