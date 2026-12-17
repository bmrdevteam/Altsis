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
  const out = checkSizes({ "backend/src/alter/routing/rules/intent.js": 501 }, base(), none);
  assert.match(out.errors[0], /골든 케이스\(#862\)/);
});

test("줄어든 파일은 경고만 하고, --update는 낮추기만 한다", () => {
  const file = "backend/src/services/big.js";
  const out = checkSizes({ [file]: 450 }, base({ [file]: 480 }), none);
  assert.deepEqual(out.errors, []);
  assert.equal(out.shrunk.length, 1);
  const lowered = lowerBaseline({ [file]: 450, "backend/src/alter/routing/rules/intent.js": 900 }, base({ [file]: 480, "backend/src/gone.js": 600 }));
  assert.equal(lowered.files[file], 450);
  assert.equal(lowered.files["backend/src/alter/routing/rules/intent.js"], 500);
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

test("대상 브랜치에 이미 그만큼 큰 파일은 그 크기까지 통과하고, 더 늘면 실패한다", () => {
  const big = "frontend/src/pages/owner/platform/Index.tsx";
  const old = "frontend/src/layout/navbar/AlterPanel.tsx";
  const targetSizeOf = (file) => ({ [big]: 520, [old]: 5300 })[file] ?? null;
  const baseline = base({ [old]: 5171 });
  assert.deepEqual(checkSizes({ [big]: 520, [old]: 5300 }, baseline, none, { targetSizeOf }).errors, []);
  assert.equal(checkSizes({ [big]: 521, [old]: 5301 }, baseline, none, { targetSizeOf }).errors.length, 2);
  // 대상 브랜치 크기를 모르면 예전처럼 기준선으로만 본다.
  assert.equal(checkSizes({ [big]: 520 }, baseline, none).errors.length, 1);
});

test("반영 PR: PR 쪽 파일이 기준선 안이면, 합친 결과가 커도 대상 브랜치의 몫이라 통과한다", () => {
  const file = "frontend/src/layout/navbar/AlterPanel.tsx";
  const baseline = base({ [file]: 5171 });
  const targetSizeOf = () => 5100;
  assert.deepEqual(checkSizes({ [file]: 5197 }, baseline, none, { targetSizeOf, sourceSizeOf: () => 5171 }).errors, []);
  // PR 쪽에서 이미 기준선을 넘겼으면 실패한다.
  assert.equal(checkSizes({ [file]: 5197 }, baseline, none, { targetSizeOf, sourceSizeOf: () => 5172 }).errors.length, 1);
  // PR 쪽에서만 생긴 400줄 넘는 새 파일은 실패한다.
  const fresh = "backend/src/alter/new.js";
  assert.equal(checkSizes({ [fresh]: 401 }, base(), none, { targetSizeOf: () => null, sourceSizeOf: () => 401 }).errors.length, 1);
});

test("작업 PR: 대상 브랜치에서 줄어든 파일은 기준선 안이어도 다시 늘 수 없다", () => {
  const file = "frontend/src/layout/navbar/AlterPanel.tsx";
  const sides = { targetSizeOf: () => 480, ratchetOnTarget: true };
  const grew = checkSizes({ [file]: 481 }, base(), none, sides);
  assert.equal(grew.errors.length, 1);
  assert.match(grew.errors[0], /대상 브랜치의 480줄에서 481줄로 늘었습니다/);
  assert.deepEqual(checkSizes({ [file]: 480 }, base(), none, sides).errors, []);
  assert.deepEqual(checkSizes({ [file]: 470 }, base(), none, sides).errors, []);
});

test("작업 PR: 대상 브랜치에서 이미 상한을 넘은 파일은 이 PR이 키우지 않았으면 통과하고 따로 알린다", () => {
  const file = "frontend/src/layout/navbar/AlterPanel.tsx";
  const sides = { targetSizeOf: () => 520, ratchetOnTarget: true };
  const same = checkSizes({ [file]: 520 }, base(), none, sides);
  assert.deepEqual(same.errors, []);
  assert.match(same.inherited[0], /이미 520줄\(상한 500줄\)/);
  assert.deepEqual(checkSizes({ [file]: 510 }, base(), none, sides).errors, []);
  const grew = checkSizes({ [file]: 521 }, base(), none, sides);
  assert.equal(grew.errors.length, 1);
  assert.match(grew.errors[0], /이미 상한 500줄을 넘은 520줄인데 521줄로 더 늘렸습니다/);
});

test("작업 PR: 기준선 밖 새 파일도 대상 브랜치에 이미 400줄을 넘었으면 키우지 않은 만큼 통과", () => {
  const file = "backend/src/alter/tools/x.js";
  const sides = { targetSizeOf: () => 402, ratchetOnTarget: true };
  assert.deepEqual(checkSizes({ [file]: 402 }, base(), none, sides).errors, []);
  assert.equal(checkSizes({ [file]: 403 }, base(), none, sides).errors.length, 1);
  assert.equal(checkSizes({ [file]: 401 }, base(), none, { targetSizeOf: () => null, ratchetOnTarget: true }).errors.length, 1);
});

test("작업 PR: 대상 브랜치에 기준선 안이던 파일을 상한 넘게 키우면 실패", () => {
  const file = "frontend/src/layout/navbar/AlterPanel.tsx";
  const out = checkSizes({ [file]: 520 }, base(), none, { targetSizeOf: () => 500, ratchetOnTarget: true });
  assert.equal(out.errors.length, 1);
  assert.match(out.errors[0], /기준선 500줄보다 늘었습니다/);
});

test("반영 PR: 대상 브랜치 줄 수로 조이지 않는다(기존 판정)", () => {
  const file = "frontend/src/layout/navbar/AlterPanel.tsx";
  assert.deepEqual(checkSizes({ [file]: 490 }, base(), none, { targetSizeOf: () => 480 }).errors, []);
});
