// node --test .github/scripts/ 로 돈다(#864).
import assert from "node:assert/strict";
import test from "node:test";
import { checkSizes, countLines, isTarget, lowerBaseline, NEW_FILE_LIMIT, PINNED } from "./fileSize.mjs";

const pinnedBase = Object.fromEntries(Object.keys(PINNED).map((file) => [file, 500]));
const base = (files = {}) => ({ files: { ...pinnedBase, ...files } });
const none = { files: {} };

test("대상: 백엔드 js·프런트 ts/tsx만, 시험·픽스처·생성 파일은 뺀다", () => {
  assert.equal(isTarget("backend/src/services/aiSkills.js"), true);
  assert.equal(isTarget("frontend/src/layout/navbar/AlterPanel.tsx"), true);
  assert.equal(isTarget("frontend/src/utils/x.ts"), true);
  assert.equal(isTarget("backend/src/alter/tools/__tests__/a.test.js"), false);
  assert.equal(isTarget("frontend/src/utils/alterScreenText.test.ts"), false);
  assert.equal(isTarget("backend/src/data/guideDocs.generated.js"), false);
  assert.equal(isTarget("backend/src/alter/eval/routing/golden.dev.json"), false);
  assert.equal(isTarget("backend/tests/services/a.js"), false);
  assert.equal(isTarget("frontend/src/react-app-env.d.ts"), false);
});

test("줄 수는 wc -l과 같다", () => {
  assert.equal(countLines(""), 0);
  assert.equal(countLines("a\nb\n"), 2);
  assert.equal(countLines("a\nb"), 2);
});

test("기준선 파일에 한 줄만 더해도 실패하고, 상한 파일은 안내가 붙는다", () => {
  const file = "frontend/src/layout/navbar/AlterPanel.tsx";
  const out = checkSizes({ [file]: 501 }, base(), none);
  assert.equal(out.errors.length, 1);
  assert.match(out.errors[0], /기준선 500줄보다 늘었습니다/);
  assert.match(out.errors[0], /훅·컴포넌트/);
  assert.deepEqual(checkSizes({ [file]: 500 }, base(), none).errors, []);
});

test("규칙 동결 파일은 골든 케이스를 안내한다", () => {
  const out = checkSizes({ "backend/src/alter/skills/intent.js": 501 }, base(), none);
  assert.match(out.errors[0], /골든 케이스\(#862\)/);
});

test("줄어든 파일은 경고만 하고, --update는 낮추기만 한다", () => {
  const file = "backend/src/services/big.js";
  const out = checkSizes({ [file]: 450 }, base({ [file]: 480 }), none);
  assert.deepEqual(out.errors, []);
  assert.equal(out.shrunk.length, 1);
  const lowered = lowerBaseline({ [file]: 450, "backend/src/alter/skills/intent.js": 900 }, base({ [file]: 480, "backend/src/gone.js": 600 }));
  assert.equal(lowered.files[file], 450);
  assert.equal(lowered.files["backend/src/alter/skills/intent.js"], 500);
  assert.equal(lowered.files["backend/src/gone.js"], undefined);
});

test("새 파일은 400줄까지 통과하고, 넘으면 실패한다", () => {
  const file = "backend/src/alter/new.js";
  assert.deepEqual(checkSizes({ [file]: NEW_FILE_LIMIT }, base(), none).errors, []);
  assert.match(checkSizes({ [file]: NEW_FILE_LIMIT + 1 }, base(), none).errors[0], /400줄을 넘습니다/);
});

test("근거가 적힌 예외는 상한까지 통과하고, 근거 없는 예외는 실패한다", () => {
  const file = "backend/src/alter/new.js";
  const reason = "한 zod 스키마와 그 변환이 한 덩어리라 나누면 스키마 정의와 검사가 두 파일로 흩어집니다.";
  assert.deepEqual(checkSizes({ [file]: 450 }, base(), { files: { [file]: { maxLines: 460, reason } } }).errors, []);
  assert.match(checkSizes({ [file]: 470 }, base(), { files: { [file]: { maxLines: 460, reason } } }).errors[0], /예외 상한/);
  assert.match(checkSizes({ [file]: 450 }, base(), { files: { [file]: { maxLines: 460, reason: "커서" } } }).errors[0], /근거가 없습니다/);
});

test("이름을 박은 상한이 기준선에서 빠지면 실패한다", () => {
  const out = checkSizes({}, { files: {} }, none);
  assert.equal(out.errors.length, Object.keys(PINNED).length);
});
