import fs from "node:fs";
import { BOARD_WORK_FAMILIES } from "../../../routing/rules/intent.js";
import { BASELINE_FILE, loadSplit, readSplitFile } from "../load.js";
import { checkChangedFiles, checkUnits, HELDOUT_FILE, parseUnits } from "../leakGuard.js";
import { rulesRouter } from "../rulesRouter.js";
import { leakBetween, MIN_PER_TAG, REQUIRED_TAGS, similarity, validateSplit } from "../schema.js";
import { judgeCase, scoreCases } from "../score.js";

// 보류 세트는 형식·누출만 검사하고 채점하지 않는다(README.md). 채점은 수동 잡에서만 돈다.
const dev = loadSplit("dev");
const heldout = loadSplit("heldout");

describe("라우팅 골든 세트 형식(#862)", () => {
  test("두 분할 모두 형식이 맞고 갈래 이름이 실제 갈래다", () => {
    const families = Object.keys(BOARD_WORK_FAMILIES);
    for (const split of ["dev", "heldout"]) expect(validateSplit(readSplitFile(split), { split, families })).toEqual([]);
  });

  test("150건 이상이고 보류가 약 30%다", () => {
    const total = dev.length + heldout.length;
    expect(total).toBeGreaterThanOrEqual(150);
    expect(heldout.length / total).toBeGreaterThanOrEqual(0.25);
    expect(heldout.length / total).toBeLessThanOrEqual(0.4);
  });

  test("필수 범주가 범주마다 5건 이상이고, 두 분할 모두에 있다", () => {
    for (const tag of REQUIRED_TAGS) {
      expect([tag, [...dev, ...heldout].filter((one) => one.tags.includes(tag)).length >= MIN_PER_TAG]).toEqual([tag, true]);
      expect([tag, heldout.some((one) => one.tags.includes(tag))]).toEqual([tag, true]);
    }
    expect(dev.some((one) => one.expect.action === "clarify")).toBe(true);
    expect(dev.some((one) => one.history.length > 0)).toBe(true);
  });

  test("보류 문장은 dev 문장의 변형이 아니고, 같은 영역(group)이 두 분할에 걸치지 않는다", () => {
    expect(leakBetween(dev, heldout)).toEqual([]);
  });

  test("변형 판정: 접두사만 다른 문장은 같고, 다른 일은 다르다", () => {
    expect(similarity("[Muse 시험] 조퇴 기안 써 줘", "조퇴 기안 써 줘")).toBe(1);
    expect(similarity("조퇴 기안 써 줘", "결재 제출 현황 알려줘")).toBeLessThan(0.2);
    expect(leakBetween([{ id: "dev-a", group: "g", message: "조퇴 기안 써 줘" }], [{ id: "ho-a", group: "ho-g", message: "조퇴 기안 좀 써 줘" }])).toHaveLength(1);
  });
});

describe("채점(#862)", () => {
  const one = (expect) => ({ id: "dev-x", tags: ["t"], message: "", history: [], pageType: "", expect: { families: [], mustNot: [], ...expect } });

  test("읽기가 정답인데 초안을 내면 잘못된 쓰기, 맞는 초안이면 아니다", () => {
    expect(judgeCase(one({ action: "read", skill: "agent" }), { action: "write", skill: "document-draft", families: [] }).reasons).toEqual(["write-not-expected"]);
    expect(judgeCase(one({ action: "write", skill: ["document-draft"] }), { action: "write", skill: "document-draft", families: [] }).wrongWrite).toBe(false);
  });

  test("다른 쓰기 스킬과 금지 스킬을 잡고, 모델에 넘긴 것은 쓰기로 세지 않는다", () => {
    const post = one({ action: "write", skill: "agent", mustNot: ["document-draft"] });
    expect(judgeCase(post, { action: "write", skill: "document-draft", families: [] }).reasons).toEqual(["wrong-write-skill", "must-not"]);
    expect(judgeCase(post, { action: "defer", skill: "agent", families: [] }).wrongWrite).toBe(false);
  });

  test("빠진 갈래를 센다", () => {
    expect(judgeCase(one({ action: "write", skill: "agent", families: ["board"] }), { action: "defer", skill: "agent", families: [] }).missingFamilies).toEqual(["board"]);
  });

  test("규칙 라우터: 게시판 글은 문서 초안으로 넘기지 않고 보드 갈래를 싣는다(#844)", () => {
    const out = rulesRouter({ message: "학부모 상담 주간 공지를 게시판에 써 줘", history: [], pageType: "" });
    expect(out.skill).toBe("agent");
    expect(out.families).toContain("board");
    expect(rulesRouter({ message: "조퇴 기안 써 줘", history: [], pageType: "" })).toMatchObject({ skill: "form-response-draft", action: "write" });
  });

  test("dev 세트 규칙 라우터의 잘못된 쓰기가 기준선보다 늘지 않는다", () => {
    const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8"));
    const score = scoreCases(dev, rulesRouter);
    expect(score.total).toBe(dev.length);
    expect(score.wrongWrite).toBeLessThanOrEqual(baseline.rules.wrongWrite);
  });
});

describe("보류 세트 누출 검사(#862)", () => {
  test("보류 파일과 라우터 코드를 함께 고치면 실패한다", () => {
    expect(checkChangedFiles([HELDOUT_FILE, "backend/src/alter/routing/rules/intent.js"]).ok).toBe(false);
    expect(checkChangedFiles([HELDOUT_FILE, "backend/src/alter/routing/routeTurn.js"]).ok).toBe(false);
    expect(checkChangedFiles([HELDOUT_FILE, "backend/src/services/aiSkills.js"]).ok).toBe(false);
  });

  test("보류 파일만, 또는 라우터만 고치면 통과한다", () => {
    expect(checkChangedFiles([HELDOUT_FILE, "backend/src/alter/eval/routing/README.md"]).ok).toBe(true);
    expect(checkChangedFiles(["backend/src/alter/routing/rules/intent.js", "backend/src/alter/eval/routing/golden.dev.json"]).ok).toBe(true);
  });

  test("반영 PR은 합친 PR마다 따로 본다: 서로 다른 PR의 보류 파일과 라우터 코드는 통과한다", () => {
    const text = ["### #973", HELDOUT_FILE, "backend/src/alter/eval/routing/cli.js", "### #989", "backend/src/alter/routing/routeTurn.js", ""].join("\n");
    expect(parseUnits(text)).toEqual([
      { label: "#973", files: [HELDOUT_FILE, "backend/src/alter/eval/routing/cli.js"] },
      { label: "#989", files: ["backend/src/alter/routing/routeTurn.js"] },
    ]);
    expect(checkUnits(parseUnits(text)).ok).toBe(true);
  });

  test("반영 PR이라도 한 PR(또는 직접 커밋 묶음)이 둘을 함께 고쳤으면 실패하고 그 단위를 밝힌다", () => {
    const text = ["### #973", HELDOUT_FILE, "### 직접 커밋", HELDOUT_FILE, "backend/src/alter/routing/routeTurn.js"].join("\n");
    const result = checkUnits(parseUnits(text));
    expect(result.ok).toBe(false);
    expect(result.failed.map((unit) => unit.label)).toEqual(["직접 커밋"]);
    expect(result.message).toContain("직접 커밋");
  });

  test("단위 줄이 없으면 전체를 한 단위로 본다", () => {
    expect(checkUnits(parseUnits([HELDOUT_FILE, "backend/src/alter/routing/routeTurn.js"].join("\n"))).ok).toBe(false);
  });
});
