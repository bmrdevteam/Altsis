import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareLocales,
  flattenKeys,
  isConvertedSource,
  koreanStrings,
  missingFromDictionary,
  normalizeText,
  removedKoreanStrings,
  stripComments,
} from "./i18n.mjs";

test("사전을 한 줄 키로 편다", () => {
  assert.deepEqual(flattenKeys({ a: { b: "가", c: { d: "나" } }, e: "다" }), {
    "a.b": "가",
    "a.c.d": "나",
    e: "다",
  });
});

test("두 사전의 키와 변수가 같으면 통과", () => {
  const ko = { title: "설정", count: "{{count}}명" };
  const en = { title: "Settings", count: "{{count}} people" };
  assert.deepEqual(compareLocales(ko, en), []);
});

test("빠진 키와 다른 변수를 잡는다", () => {
  const errors = compareLocales(
    { title: "설정", count: "{{count}}명", only: "한국어만" },
    { title: "Settings", count: "{{n}} people", extra: "English only" },
    { scope: "settings" }
  );
  assert.equal(errors.length, 3);
  assert.match(errors.join("\n"), /settings:only: en 사전에 없습니다/);
  assert.match(errors.join("\n"), /settings:count: 변수가 다릅니다/);
  assert.match(errors.join("\n"), /settings:extra: ko 사전에 없습니다/);
});

test("주석은 지우고 문자열 안의 // 는 둔다", () => {
  const source = 'const a = "http://x.kr//경로"; // 한글 주석\n/* 여러 줄\n주석 */ const b = 1;';
  const stripped = stripComments(source);
  assert.match(stripped, /http:\/\/x\.kr\/\/경로/);
  assert.doesNotMatch(stripped, /한글 주석|여러 줄/);
});

test("코드에 바로 쓴 한글 문구만 찾는다", () => {
  const source = `
    // 주석 속 한글
    const label = "사용자 정보";
    const count = \`\${n}명\`;
    return <span aria-label="설정 메뉴">설정</span>;
    const key = t("settings:title");
  `;
  assert.deepEqual(koreanStrings(source).sort(), ["${n}명", "사용자 정보", "설정", "설정 메뉴"].sort());
});

test("변수 자리와 공백은 같은 것으로 본다", () => {
  assert.equal(normalizeText("${count}명  등록"), normalizeText("{{count}}명 등록"));
});

test("뺀 문구는 개수까지 따진다", () => {
  const before = 'a("삭제"); b("삭제"); c("저장");';
  assert.deepEqual(removedKoreanStrings(before, 'a("삭제"); c(t("x"));').sort(), ["삭제", "저장"].sort());
  assert.deepEqual(removedKoreanStrings(before, before), []);
});

test("뺀 문구가 사전에 그대로 있어야 한다", () => {
  const removed = ["사용자 정보", "{{}}명", "없앤 문구", "바뀐 문구"];
  const dictionary = ["사용자 정보", "{{count}}명", "바꾼 문구"];
  assert.deepEqual(missingFromDictionary(removed, dictionary, ["없앤 문구"]), ["바뀐 문구"]);
});

test("전환 대상은 적힌 경로의 코드 파일만", () => {
  const paths = ["frontend/src/i18n/", "frontend/src/pages/settings/Index.tsx"];
  assert.equal(isConvertedSource("frontend/src/i18n/I18nSync.tsx", paths), true);
  assert.equal(isConvertedSource("frontend/src/pages/settings/Index.tsx", paths), true);
  assert.equal(isConvertedSource("frontend/src/i18n/i18n.test.ts", paths), false);
  assert.equal(isConvertedSource("frontend/src/i18n/locales/ko/common.json", paths), false);
  assert.equal(isConvertedSource("frontend/src/pages/settings/tab/UserSettings.tsx", paths), false);
});

test("JSX 본문에 낀 식은 변수 자리로 읽는다", () => {
  const source = `
    return (
      <div>
        <span>생성자 {board.creatorName?.trim() || "-"}</span>
        <b>고정 · {pinned.length}</b>
        <i>{t("x")} · {count}</i>
      </div>
    );
  `;
  assert.deepEqual(koreanStrings(source).sort(), ["고정 · {{}}", "생성자 {{}}"].sort());
  assert.deepEqual(
    missingFromDictionary(koreanStrings(source).map(normalizeText), ["생성자 {{name}}", "고정 · {{count}}"]),
    []
  );
});

test("꾸밈 태그와 양 끝 변수는 같은 문구로 본다", () => {
  const dictionary = ["<b>{{title}}</b> 양식을 정말 삭제하시겠습니까?"];
  assert.deepEqual(missingFromDictionary(["양식을 정말 삭제하시겠습니까?"], dictionary), []);
  assert.deepEqual(missingFromDictionary(["양식을 삭제하시겠습니까?"], dictionary), ["양식을 삭제하시겠습니까?"]);
});

test("정규식 안의 백틱·따옴표를 문자열 시작으로 읽지 않는다", () => {
  const source = [
    "const plain = (text) =>",
    "  text.replace(/[*_~`\\\\]/g, \"\").replace(/\\s+/g, \" \");",
    "/** 본문 맨 앞의 큰 제목 한 줄: `# 제목` */",
    "const half = total / 2; // 나눗셈은 정규식이 아니다",
    "const label = \"제목 없음\";",
  ].join("\n");
  assert.deepEqual(koreanStrings(source), ["제목 없음"]);
});
