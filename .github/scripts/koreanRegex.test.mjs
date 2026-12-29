import assert from "node:assert/strict";
import test from "node:test";
import { checkKoreanRegex, countKoreanRegex, countKoreanWords, isWordTarget, lowerKoreanRegexBaseline } from "./koreanRegex.mjs";

const RULES = "backend/src/alter/routing/rules/a.js";
const TOOL = "backend/src/alter/tools/lib/x.js";

test("한글이 든 정규식 글자와 new RegExp만 센다", () => {
  const text = [
    'const A = /(옮겨|바꿔)/;',
    "const B = /^[a-z]+$/i;",
    'const C = new RegExp("저장(되면|하고)");',
    "const half = total / 2 / 3;",
    "// const D = /주석/;",
    "/* const E = /블록/; */",
    'const url = "https://x.org/한글/";',
    "if (/교시/.test(s)) return 1;",
  ].join("\n");
  assert.equal(countKoreanRegex(text), 3);
});

test("바깥 파일은 기준선보다 늘 수 없고, 새 파일은 0개가 상한이다", () => {
  const baseline = { home: {}, files: { [TOOL]: 2 } };
  assert.equal(checkKoreanRegex({ [TOOL]: 3 }, baseline, { files: {} }).errors.length, 1);
  assert.equal(checkKoreanRegex({ "backend/src/alter/new.js": 1 }, baseline, { files: {} }).errors.length, 1);
  assert.deepEqual(checkKoreanRegex({ [TOOL]: 1 }, baseline, { files: {} }).errors, []);
});

test("규칙 집(routing/rules)은 바깥에서 줄어든 만큼만 늘 수 있다", () => {
  const baseline = { home: { "backend/src/alter/routing/rules/": 4 }, files: { [TOOL]: 3 } };
  assert.deepEqual(checkKoreanRegex({ [RULES]: 7 }, baseline, { files: {} }).errors, [], "도구 파일에서 3개를 옮겨 옴");
  assert.equal(checkKoreanRegex({ [RULES]: 5, [TOOL]: 3 }, baseline, { files: {} }).errors.length, 1, "새로 더함");
});

test("작업 PR은 대상 브랜치에서 줄어든 수가 상한이다", () => {
  const baseline = { home: {}, files: { [TOOL]: 5 } };
  const sides = { targetCountOf: () => 3, ratchetOnTarget: true };
  assert.equal(checkKoreanRegex({ [TOOL]: 4 }, baseline, { files: {} }, sides).errors.length, 1);
  assert.deepEqual(checkKoreanRegex({ [TOOL]: 4 }, baseline, { files: {} }).errors, []);
});

test("예외는 근거가 있어야 하고 max까지 허용한다", () => {
  const baseline = { home: {}, files: {} };
  assert.equal(checkKoreanRegex({ [TOOL]: 2 }, baseline, { files: { [TOOL]: { max: 2, reason: "짧음" } } }).errors.length, 1);
  const ok = { files: { [TOOL]: { max: 2, reason: "교시·날짜 값을 읽는 정규화라 말 판정이 아니다(모델 출력 검사)" } } };
  assert.deepEqual(checkKoreanRegex({ [TOOL]: 2 }, baseline, ok).errors, []);
});

test("기준선 갱신은 낮추기만 하고, 옮겨 온 만큼 규칙 집을 받아들인다", () => {
  const baseline = { home: { "backend/src/alter/routing/rules/": 4 }, files: { [TOOL]: 3, "backend/src/b.js": 2 } };
  const next = lowerKoreanRegexBaseline({ [RULES]: 9, "backend/src/b.js": 5 }, baseline);
  assert.deepEqual(next.files, { "backend/src/b.js": 2 });
  assert.equal(next.home["backend/src/alter/routing/rules/"], 7);
});

test("반영 PR은 반영 브랜치에만 있던 정규식이나 작업 브랜치에서 상한 안인 파일을 탓하지 않는다", () => {
  const baseline = { home: {}, files: {} };
  const onlyOnRelease = { targetCountOf: () => 1, sourceCountOf: () => null };
  assert.deepEqual(checkKoreanRegex({ [TOOL]: 1 }, baseline, { files: {} }, onlyOnRelease).errors, []);
  const cleanOnWork = { targetCountOf: () => null, sourceCountOf: () => 0 };
  assert.deepEqual(checkKoreanRegex({ [TOOL]: 1 }, baseline, { files: {} }, cleanOnWork).errors, []);
  const grewOnWork = { targetCountOf: () => 0, sourceCountOf: () => 1 };
  assert.equal(checkKoreanRegex({ [TOOL]: 1 }, baseline, { files: {} }, grewOnWork).errors.length, 1);
  assert.equal(checkKoreanRegex({ [TOOL]: 1 }, baseline, { files: {} }, { ...onlyOnRelease, ratchetOnTarget: true }).errors.length, 1);
});

test("낱말 목록 항목과 한글 끝말 비교를 센다(6단계)", () => {
  const text = [
    'const ASK = ["옮겨", "바꿔", "move"];',
    'const CODES = ["a", "b"];',
    'if (said.endsWith("줘")) return 1;',
    "if (said.includes(`저장`)) return 2;",
    'if (said.includes(word)) return 3;',
    '// const OLD = ["주석", "목록"];',
    'const one = ["하나"];',
  ].join("\n");
  assert.equal(countKoreanWords(text), 4);
});

test("낱말 검사는 Alter 코드만 본다(화면 라벨 목록·측정 채점기는 아님)", () => {
  assert.equal(isWordTarget("backend/src/alter/core/x.js"), true);
  assert.equal(isWordTarget("backend/src/services/alterAgentProtocol.js"), true);
  assert.equal(isWordTarget("backend/src/alter/eval/live/qualityScore.js"), false);
  assert.equal(isWordTarget("frontend/src/days.ts"), false);
});

test("낱말 검사도 같은 래칫 규칙으로 늘지 못한다", () => {
  const baseline = { home: {}, files: { [TOOL]: 2 } };
  const { errors } = checkKoreanRegex({ [TOOL]: 3 }, baseline, { files: {} }, { label: "한국어 낱말 목록 항목·끝말 비교 수가" });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /낱말 목록 항목·끝말 비교 수가 2개에서 3개로/);
});
