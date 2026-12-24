import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareLocales,
  flattenKeys,
  isConvertedSource,
  koLocaleUses,
  koreanStrings,
  leftKoreanRules,
  missingFromDictionary,
  normalizeText,
  removedKoreanStrings,
  stripComments,
  unexplainedKorean,
} from "./i18n.mjs";
import { textWidthEm, widerInEnglish } from "./i18nWidth.mjs";
// 영어 사전 채우기(i18n-fill.mjs)의 시험도 이 파일과 함께 돈다 — pr-checks에 줄을 더하지 않으려고 여기서 불러온다.
import "./i18nFill.test.mjs";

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

test("정규식의 백틱 뒤에 템플릿 글자가 와도 짝을 잘못 맞추지 않는다", () => {
  const source = [
    "const open = (before.match(/`/g) || []).length % 2 === 1;",
    "span.title = \"더블클릭하여 편집\";",
    "span.textContent = `$${latex}$`;",
    "const url = `${base}/alter/answer-export`;",
    "const label = layout.tableCount ? `문서 · 표 ${layout.tableCount}개` : \"문서\";",
  ].join("\n");
  assert.deepEqual(koreanStrings(source), ["더블클릭하여 편집", "문서 · 표 ${layout.tableCount}개", "문서"]);
  const after = source.replace("\"더블클릭하여 편집\"", "t(\"editor:math.edit\")");
  assert.deepEqual(removedKoreanStrings(source, after), ["더블클릭하여 편집"]);
});

test("달러가 붙은 템플릿과 템플릿 안의 템플릿을 한 덩어리로 읽는다", () => {
  const source = [
    "state.write(`$$\\n${node.attrs.latex}\\n$$`);",
    "const csv = /[\",\\n]/.test(s) ? `\"${s.replace(/\"/g, '\"\"')}\"` : s;",
    "const who = `${name ? `${name} 님` : \"\"} 결재`;",
    "const tail = \"결재 생략\";",
  ].join("\n");
  assert.deepEqual(koreanStrings(source), ["${name ? `${name} 님` : \"\"} 결재", "결재 생략"]);
});

test("JSX의 닫는 태그와 본문의 따옴표 하나는 정규식·문자열 시작이 아니다", () => {
  const source = [
    "return <p><b>{n}</b>{\"한글\"}</p>;",
    "return <p>Don't // 주석",
    "  <i title=\"이름\">글</i></p>;",
  ].join("\n");
  assert.deepEqual(koreanStrings(source).sort(), ["글", "이름", "한글"].sort());
  assert.doesNotMatch(stripComments(source), /주석/);
});

test("날짜·수 표기 로캘을 한국어로 고정한 자리를 잡는다", () => {
  const source = [
    "const a = d.toLocaleString(\"ko-KR\");",
    "const b = d.toLocaleDateString('ko-KR', { month: \"long\" });",
    "const c = d.toLocaleTimeString(`ko`, opts);",
    "const f = new Intl.DateTimeFormat(\"ko-KR\", opts);",
    "const n = Intl.NumberFormat(\"ko\").format(1);",
    "const m = d.toLocaleString(",
    "  \"ko-KR\",",
    "  { hour: \"2-digit\" }",
    ");",
  ].join("\n");
  assert.deepEqual(koLocaleUses(source).map((use) => use.line), [1, 2, 3, 4, 5, 7]);
  assert.equal(koLocaleUses(source)[0].code, "const a = d.toLocaleString(\"ko-KR\");");
});

test("화면 언어를 따르는 호출, 정렬, 주석, 다른 뜻의 \"ko\"는 잡지 않는다", () => {
  const source = [
    "d.toLocaleString(intlLocale(), opts);",
    "n.toLocaleString();",
    "d.toLocaleDateString(\"en-US\");",
    "const collator = new Intl.Collator(\"ko\", { numeric: true });",
    "names.sort((a, b) => a.localeCompare(b, \"ko\"));",
    "// d.toLocaleString(\"ko-KR\")",
    "const INTL_LOCALE = { ko: \"ko-KR\", en: \"en-US\" };",
    "if ((i18n.language || \"ko\").startsWith(\"ko\")) return text;",
    "const text = \"d.toLocaleString(\";",
  ].join("\n");
  assert.deepEqual(koLocaleUses(source), []);
});

test("일부러 한국어로 두는 자리는 그 줄 주석의 허용 표시와 까닭으로 넘어간다", () => {
  const allowed = [
    "const date = d.toLocaleString(\"ko-KR\"); // i18n-allow: ko-KR — CSV 파일 내용",
    "return d.toLocaleTimeString(\"ko-KR\", { // i18n-allow: ko-KR — 저장되는 인용 줄",
    "  hour: \"2-digit\",",
    "});",
    "const s = `${n.toLocaleString(\"ko-KR\")}자`; /* i18n-allow: ko-KR — Alter에 가는 글 */",
  ].join("\n");
  assert.deepEqual(koLocaleUses(allowed), []);
  // 까닭이 없거나 다른 줄에 적은 표시는 허용이 아니다.
  const notAllowed = [
    "const a = d.toLocaleString(\"ko-KR\"); // i18n-allow: ko-KR",
    "// i18n-allow: ko-KR — 윗줄에 적음",
    "const b = d.toLocaleString(\"ko-KR\");",
  ].join("\n");
  assert.deepEqual(koLocaleUses(notAllowed).map((use) => use.line), [1, 3]);
});

test("영어가 한국어보다 한참 넓은 짧은 문구를 찾는다(보고용 어림)", () => {
  assert.equal(textWidthEm("자세히"), 3);
  assert.equal(textWidthEm("{{count}}명"), 2.1); // 변수 자리는 숫자 두 자리로 본다
  assert.ok(textWidthEm("Details") > 3 && textWidthEm("Details") < 4.5);
  const ko = { purge: "영구 삭제", save: "저장", detail: "자세히", long: "이 양식을 정말 삭제할까요? 되돌릴 수 없습니다." };
  const en = { purge: "Delete permanently", save: "Save", detail: "Details", long: "Delete this form? This cannot be undone." };
  const found = widerInEnglish(ko, en);
  // 짧은 이름표만 본다: 긴 문장과, 조금만 넓은 문구는 내지 않는다.
  assert.deepEqual(found.map((row) => row.key), ["purge"]);
  assert.ok(found[0].word < found[0].enEm);
});

test("전환 목록에 없는 파일: 적어 둔 값은 넘어가고, 새로 끼운 한글 문구(템플릿 글자 안 포함)는 잡는다", () => {
  const rules = leftKoreanRules({
    "Alter에 가는 화면 이름": { "frontend/src/pages/docs/Index.tsx": ["문서 점검"] },
    "저장 값": { "frontend/src/utils/approvalLine.ts": ["${i + 1}차 승인"] },
  });
  // #2687 뒤처리: 화면 문구는 다 옮겼지만 값 하나가 남아 목록에 못 든 파일에, 템플릿 글자로 붙인 「학년」이 검사 없이 남아 있었다.
  const source = 'const label = formData?.title || "문서 점검";\nconst who = [student?.userName, student?.grade && `${student.grade}학년`].join(" · ");';
  assert.deepEqual(unexplainedKorean("frontend/src/pages/docs/Index.tsx", koreanStrings(source), rules), { listed: true, extra: ["{{}}학년"] });
  assert.deepEqual(unexplainedKorean("frontend/src/pages/docs/Index.tsx", koreanStrings('const label = t || "문서 점검";'), rules), { listed: true, extra: [] });
  // 변수 이름과 공백이 달라도 같은 문구다.
  assert.deepEqual(unexplainedKorean("frontend/src/utils/approvalLine.ts", ["${index + 1}차  승인"], rules).extra, []);
});

test("전환 목록에 없는 파일: 표에 없는 파일은 한글 문구가 하나만 있어도 잡고, 파일째·폴더째 허용은 넘어간다", () => {
  const rules = leftKoreanRules({
    "Alter 문맥": { "frontend/src/utils/alterScreenText.ts": "*", "frontend/src/layout/navbar/alterUi/": "*" },
  });
  assert.deepEqual(unexplainedKorean("frontend/src/pages/new/Index.tsx", ["저장", "저장"], rules), { listed: false, extra: ["저장"] });
  assert.deepEqual(unexplainedKorean("frontend/src/utils/alterScreenText.ts", ["아무 글"], rules), { listed: true, extra: [] });
  assert.deepEqual(unexplainedKorean("frontend/src/layout/navbar/alterUi/say.ts", ["아무 글"], rules), { listed: true, extra: [] });
  assert.deepEqual(unexplainedKorean("frontend/src/layout/navbar/AlterPanel.tsx", ["새 대화"], rules).listed, false);
  assert.deepEqual(leftKoreanRules(undefined), { files: new Map(), folders: [] });
});
