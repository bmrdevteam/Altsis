import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  applyFill,
  dictionaryErrors,
  formatLike,
  glossaryHits,
  insertInOrder,
  isNarrowKey,
  longInEnglish,
  missingKeys,
  neighbours,
  parseGlossary,
  pluralPartner,
  readLocales,
  validateFill,
  variedEnglish,
} from "./i18nFill.mjs";

/* 영어 사전 채우기(i18n-fill.mjs)의 함수들. pr-checks는 i18n.test.mjs를 돌리고, 그 파일이 이 파일을 불러온다. */

const KO = {
  board: { title: "보드", save: "저장", count: "글 {{n}}개", countOne: "글 {{n}}개", countMany: "글 {{n}}개", empty: "글이 없습니다." },
  tab: { docs: "문서" },
};
const EN = { board: { title: "Board", count: "{{n}} posts", empty: "No posts." } };
const locales = (ko = KO, en = EN) => ({ en: { boards: en }, ko: { boards: ko } });

/** 임시 폴더에 작은 사전을 만든다. */
const tempLocales = (ko, en, indent = 2, eol = "\n") => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-fill-"));
  for (const [locale, data] of [["ko", ko], ["en", en]]) {
    fs.mkdirSync(path.join(dir, locale));
    fs.writeFileSync(path.join(dir, locale, "boards.json"), JSON.stringify(data, null, indent).replace(/\n/g, eol) + eol);
  }
  return dir;
};

test("채우기: 한국어에만 있는 키와 영어에만 있는 키를 가른다", () => {
  const { missing, extra } = missingKeys(locales(KO, { ...EN, old: "Old" }));
  assert.deepEqual(missing.map((row) => row.id), ["boards:board.save", "boards:board.countOne", "boards:board.countMany", "boards:tab.docs"]);
  assert.equal(missing[0].ko, "저장");
  assert.deepEqual(extra, [{ id: "boards:old", namespace: "boards", key: "old", en: "Old" }]);
  assert.deepEqual(missingKeys(locales(KO, KO)), { missing: [], extra: [] });
});

test("채우기: 영어에만 있는 영역의 키도 알린다", () => {
  const { extra } = missingKeys({ en: { boards: EN, gone: { a: "A" } }, ko: { boards: KO } });
  assert.deepEqual(extra.map((row) => row.id), ["gone:a"]);
});

test("채우기: 사전 일치 검사는 빠진 키·다른 변수·없는 파일을 같은 글로 낸다", () => {
  assert.deepEqual(dictionaryErrors(locales(KO, KO)), []);
  const errors = dictionaryErrors({ en: { boards: { board: { title: "Board", count: "{{count}} posts" } }, only: {} }, ko: { boards: { board: { title: "보드", count: "글 {{n}}개" } }, admin: { a: "가" } } }, "locales");
  assert.deepEqual(errors, [
    "boards:board.count: 변수가 다릅니다(ko {{n}} / en {{count}}).",
    `admin: en 사전 파일이 없습니다(${path.join("locales", "en", "admin.json")}).`,
    "only: ko 사전 파일이 없습니다(en에만 있음).",
  ]);
});

test("채우기: 이웃은 가까운 순으로, 영어가 있는 키만", () => {
  const ko = { a: "가", b: "나", c: "다", d: "라", e: "마" };
  const en = { a: "A", b: "B", e: "E" };
  assert.deepEqual(neighbours(ko, en, "c", 3).map((row) => row.key), ["b", "a", "e"]);
  assert.deepEqual(neighbours(ko, en, "d", 1), [{ key: "e", ko: "마", en: "E" }]);
  assert.deepEqual(neighbours(ko, en, "없음"), []);
});

test("채우기: 용어집 표를 읽고 문구에 걸리는 용어를 찾는다", () => {
  const glossary = parseGlossary("# 용어\n\n| 한국어 | 영어 | 쓰임 |\n|---|---|---|\n| 공개 | Public | 상태 |\n| 비공개 | Private | |\n| 더 보기 · 더보기 | More | |\n| 글 | Post | |\n\n표 밖의 | 줄 |");
  assert.deepEqual(glossary.map((term) => term.ko), ["공개", "비공개", "더 보기", "더보기", "글"]);
  assert.deepEqual(glossary[0], { ko: "공개", en: "Public", note: "상태" });
  assert.deepEqual(glossaryHits("비공개 글 더보기", glossary).map((term) => term.en), ["Private", "More", "Post"]);
  assert.deepEqual(glossaryHits("비공개 뒤 공개", glossary).map((term) => term.ko), ["비공개", "공개"]);
  assert.deepEqual(glossaryHits("댓글 달기", glossary), []);
});

test("채우기: 넣기 전 검사 — 변수·한글·빈 글·짝·없는 키·있는 키", () => {
  const check = (fill) => validateFill(fill, locales()).errors.join("\n");
  assert.equal(check({ "boards:board.save": "Save", "boards:tab.docs": "Docs" }), "");
  assert.match(check({ "boards:board.save": " " }), /board\.save: 영어 글이 비었습니다/);
  assert.match(check({ "boards:board.save": 3 }), /영어 글이 비었습니다/);
  assert.match(check({ "boards:board.save": "Save 저장" }), /한글이 섞였습니다/);
  assert.match(check({ "boards:board.save": "Save ㅋ" }), /한글이 섞였습니다/);
  assert.match(check({ "boards:board.countOne": "{{count}} post", "boards:board.countMany": "{{n}} posts" }), /countOne: 변수가 다릅니다\(ko \{\{n\}\} \/ en \{\{count\}\}\)/);
  assert.match(check({ "boards:board.save": "Save {{n}}" }), /변수가 다릅니다/);
  assert.match(check({ "boards:board.countOne": "{{n}} post" }), /짝 키 boards:board\.countMany의 영어가 없습니다/);
  assert.match(check({ "boards:board.countOne": "{{n}} post(s)", "boards:board.countMany": "{{n}} posts" }), /\(s\)/);
  assert.match(check({ "boards:board.nope": "Nope" }), /한국어 사전에 없는 키/);
  assert.match(check({ "nope:a": "A" }), /한국어 사전에 없는 영역/);
  assert.match(check({ "board.save": "Save" }), /한국어 사전에 없는 영역/);
  assert.match(check({ "boards:board.title": "Boards" }), /이미 있습니다/);
  assert.match(check({ "boards:board": "Board" }), /한국어 사전에 없는 키/);
  assert.match(check([]), /모양이어야/);
  assert.equal(check({ "boards:board.countOne": "{{n}} post", "boards:board.countMany": "{{n}} posts" }), "");
});

test("채우기: 짝의 한쪽이 영어에 이미 있으면 나머지만 넣어도 된다", () => {
  const en = { board: { ...EN.board, countMany: "{{n}} posts" } };
  assert.deepEqual(validateFill({ "boards:board.countOne": "{{n}} post" }, locales(KO, en)).errors, []);
  assert.deepEqual([pluralPartner("a.countOne"), pluralPartner("a.countMany"), pluralPartner("a.count")], ["a.countMany", "a.countOne", null]);
});

test("채우기: 묶음 모양이 한국어와 다른 자리에는 넣지 않는다", () => {
  const errors = validateFill({ "boards:tab.docs": "Docs" }, locales(KO, { ...EN, tab: "Tabs" })).errors;
  assert.match(errors.join("\n"), /묶음 모양이 한국어 사전과 다릅니다/);
});

test("채우기: 한국어 사전의 키 순서와 같은 자리에 넣는다", () => {
  const next = insertInOrder(KO, EN, { "board.save": "Save", "board.countOne": "{{n}} post", "board.countMany": "{{n}} posts", "tab.docs": "Docs" });
  assert.deepEqual(Object.keys(next), ["board", "tab"]);
  assert.deepEqual(Object.keys(next.board), ["title", "save", "count", "countOne", "countMany", "empty"]);
  assert.deepEqual(next.tab, { docs: "Docs" });
  assert.equal(next.board.title, "Board");
  assert.deepEqual(EN.board, { title: "Board", count: "{{n}} posts", empty: "No posts." }); // 받은 사전은 건드리지 않는다
});

test("채우기: 앞 형제가 영어에 없으면 뒤 형제 앞에, 영어에만 있는 키와 다른 순서는 그대로", () => {
  const ko = { a: "가", b: "나", c: "다", d: "라" };
  assert.deepEqual(Object.keys(insertInOrder(ko, { c: "C", d: "D" }, { a: "A", b: "B" })), ["a", "b", "c", "d"]);
  assert.deepEqual(Object.keys(insertInOrder(ko, { d: "D", x: "X", a: "A" }, { b: "B", c: "C" })), ["d", "x", "a", "b", "c"]);
  assert.deepEqual(Object.keys(insertInOrder(ko, {}, { b: "B", a: "A" })), ["a", "b"]);
});

test("채우기: 들여쓰기·줄 끝·마지막 줄바꿈을 원래 파일과 같게 적는다", () => {
  assert.equal(formatLike('{\n  "a": "A"\n}\n', { a: "A", b: "B" }), '{\n  "a": "A",\n  "b": "B"\n}\n');
  assert.equal(formatLike('{\r\n\t"a": "A"\r\n}', { a: "A", b: "B" }), '{\r\n\t"a": "A",\r\n\t"b": "B"\r\n}');
  assert.equal(formatLike("", { a: "가" }), '{\n  "a": "가"\n}\n');
});

test("채우기: 파일에 넣으면 새 줄만 더해지고 한국어 사전은 그대로다", () => {
  const dir = tempLocales(KO, EN, 4, "\r\n");
  const enFile = path.join(dir, "en", "boards.json");
  const before = fs.readFileSync(enFile, "utf8");
  const koBefore = fs.readFileSync(path.join(dir, "ko", "boards.json"), "utf8");
  const result = applyFill(dir, { "boards:board.save": "Save", "boards:tab.docs": "Docs" });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.written, [{ file: enFile, ids: ["boards:board.save", "boards:tab.docs"] }]);
  const after = fs.readFileSync(enFile, "utf8");
  const added = after.split("\r\n").filter((line) => !before.split("\r\n").includes(line));
  // 새 묶음(tab)이 마지막에 붙으면서 앞 묶음의 닫는 줄에 쉼표가 붙는다.
  assert.deepEqual(added, ['        "save": "Save",', "    },", '    "tab": {', '        "docs": "Docs"']);
  assert.equal(fs.readFileSync(path.join(dir, "ko", "boards.json"), "utf8"), koBefore);
  assert.deepEqual(missingKeys(readLocales(dir)).missing.map((row) => row.id), ["boards:board.countOne", "boards:board.countMany"]);
  fs.rmSync(dir, { recursive: true });
});

test("채우기: 하나라도 어긋나면 아무것도 쓰지 않는다", () => {
  const dir = tempLocales(KO, EN);
  const enFile = path.join(dir, "en", "boards.json");
  const before = fs.readFileSync(enFile, "utf8");
  const result = applyFill(dir, { "boards:board.save": "Save", "boards:tab.docs": "문서" });
  assert.equal(result.errors.length, 1);
  assert.deepEqual(result.written, []);
  assert.equal(fs.readFileSync(enFile, "utf8"), before);
  fs.rmSync(dir, { recursive: true });
});

test("채우기: 그대로 다시 적을 수 없는 모양의 파일은 건드리지 않는다", () => {
  const dir = tempLocales(KO, EN);
  const enFile = path.join(dir, "en", "boards.json");
  const odd = '{ "board": { "title": "Board", "count": "{{n}} posts", "empty": "No posts." } }\n';
  fs.writeFileSync(enFile, odd);
  const result = applyFill(dir, { "boards:board.save": "Save" });
  assert.match(result.errors.join("\n"), /그대로 다시 적을 수 없는 모양/);
  assert.equal(fs.readFileSync(enFile, "utf8"), odd);
  fs.rmSync(dir, { recursive: true });
});

test("채우기: 좁은 자리로 어림하는 키 이름", () => {
  for (const key of ["seasons.tab.permissions", "form.tabPermission", "oauth.offBtn", "archive.col.teacher", "item.sound.label", "settings.colDesc", "saveButton", "chip.draft"]) {
    assert.equal(isNarrowKey(key), true, key);
  }
  for (const key of ["users.table.empty", "color", "collapse", "establish", "labelled", "note.columnar"]) assert.equal(isNarrowKey(key), false, key);
});

test("채우기: 길이 경고는 짧은 한국어에 견줘 한참 넓은 영어만, 좁은 자리 표시와 함께", () => {
  const rows = longInEnglish({
    en: { a: { tab: { perm: "Permissions" }, save: "Save", long: "A very long explanation of something here." } },
    ko: { a: { tab: { perm: "권한" }, save: "저장", long: "여기에 있는 어떤 것에 대한 아주 긴 설명입니다." } },
  });
  assert.deepEqual(rows.map((row) => [row.id, row.narrow]), [["a:tab.perm", true]]);
  assert.ok(rows[0].enEm > rows[0].koEm * 1.6);
});

test("채우기: 같은 한국어가 여러 영어로 옮겨진 것(대소문자만 다르면 같은 것)", () => {
  const rows = variedEnglish({
    en: { a: { x: "Close", y: "close", z: "Dismiss", w: "Save" }, b: { v: "Save" } },
    ko: { a: { x: "닫기", y: "닫기", z: "닫기", w: "저장" }, b: { v: "저장" } },
  });
  assert.deepEqual(rows, [{ ko: "닫기", en: [{ text: "Close", ids: ["a:x", "a:y"] }, { text: "Dismiss", ids: ["a:z"] }] }]);
});

test("채우기: 실제 용어집은 표로 읽히고, 영어 칸에 한글이 없다", () => {
  const file = new URL("../../frontend/src/i18n/TERMS.md", import.meta.url);
  const glossary = parseGlossary(fs.readFileSync(file, "utf8"));
  assert.ok(glossary.length > 60);
  assert.deepEqual(glossary.filter((term) => /[\uAC00-\uD7A3]/.test(term.en)), []);
  assert.equal(new Set(glossary.map((term) => term.ko)).size, glossary.length);
  assert.equal(glossary.find((term) => term.ko === "학기").en, "Season");
});
