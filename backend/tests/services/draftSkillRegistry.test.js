/**
 * 초안 스킬 레지스트리(#874).
 * 예시 스킬 하나를 목록(SKILL_CATALOG)과 레지스트리에만 더해도 runAlterSkill·executeDispatchSkill이
 * aiSkills.js를 고치지 않고 그 스킬을 부르는지 본다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/services/seasonAiAccess.js", () => ({
  __esModule: true,
  resolveAlterContext: jest.fn(),
  loadGuidelinesTemplateContext: async () => ({}),
}));

import { SKILL_CATALOG, SKILL_IDS, executeDispatchSkill, runAlterSkill } from "../../src/services/aiSkills.js";
import {
  getDraftSkill,
  listDraftSkillIds,
  registerDraftSkill,
  toSkillTurnResult,
  unregisterDraftSkill,
} from "../../src/services/aiDrafts/registry.js";
import { resolveAlterContext } from "../../src/services/seasonAiAccess.js";
import { academy } from "../fixtures/approvalForm.js";

const USER = { _id: "t1", userId: "teacher01", auth: "manager" };
const EXAMPLE = "example-draft";
const LOADED = {
  academy: academy(),
  season: { _id: "season1" },
  school: { _id: "school1" },
  registration: { role: "teacher" },
};

beforeEach(() => {
  resolveAlterContext.mockResolvedValue(LOADED);
});

afterEach(() => {
  unregisterDraftSkill(EXAMPLE);
  delete SKILL_CATALOG[EXAMPLE];
});

test("기존 초안 스킬 9개가 등록되어 있고, 문서 점검만 review를 싣는다", () => {
  expect(listDraftSkillIds().sort()).toEqual(
    [
      SKILL_IDS.SYLLABUS_DRAFT,
      SKILL_IDS.EVALUATION_DRAFT,
      SKILL_IDS.ARCHIVE_DRAFT,
      SKILL_IDS.DOCUMENT_DRAFT,
      SKILL_IDS.DOCUMENT_REVIEW,
      SKILL_IDS.FORM_RESPONSE_DRAFT,
      SKILL_IDS.ACTIVITY_DRAFT,
      SKILL_IDS.FORM_DRAFT,
      SKILL_IDS.ASSESSMENT_GRADE,
    ].sort()
  );
  for (const id of listDraftSkillIds()) {
    expect(getDraftSkill(id).result).toBe(id === SKILL_IDS.DOCUMENT_REVIEW ? "review" : "draft");
  }
  for (const id of [SKILL_IDS.CHAT, SKILL_IDS.AGENT, SKILL_IDS.SEARCH, "constructor"]) {
    expect(getDraftSkill(id)).toBeNull();
  }
});

test("긴 초안(수업 계획·학습 자료·활동 문항)만 상위 모델로, 학생 정보를 읽는 스킬은 올리지 않는다(#2179)", () => {
  const upper = listDraftSkillIds().filter((id) => getDraftSkill(id).modelTier === "upper").sort();
  expect(upper).toEqual([SKILL_IDS.SYLLABUS_DRAFT, SKILL_IDS.DOCUMENT_DRAFT, SKILL_IDS.ACTIVITY_DRAFT].sort());
  for (const id of listDraftSkillIds()) {
    expect(getDraftSkill(id).studentData && getDraftSkill(id).modelTier === "upper").toBe(false);
  }
  expect(() => registerDraftSkill(EXAMPLE, { execute: () => {}, modelTier: "upper", studentData: true })).toThrow("학생 정보");
  expect(() => registerDraftSkill(EXAMPLE, { execute: () => {}, modelTier: "max" })).toThrow("modelTier");
});

test("같은 id를 두 번 등록하거나 실행기가 없으면 막는다", () => {
  expect(() => registerDraftSkill(SKILL_IDS.FORM_DRAFT, { execute: () => {} })).toThrow("이미 등록");
  expect(() => registerDraftSkill(EXAMPLE, {})).toThrow("함수가 아닙니다");
  expect(() => registerDraftSkill(EXAMPLE, { execute: () => {}, result: "both" })).toThrow("result");
  expect(() => registerDraftSkill("", { execute: () => {} })).toThrow("비었습니다");
});

test("예시 스킬을 목록과 레지스트리에만 더하면 대화 턴에서 불린다", async () => {
  const execute = jest.fn(async ({ message }) => ({
    text: `예시: ${message}`,
    draft: { kind: "example" },
    review: { ignored: true },
    tokenUsage: { totalTokens: 1 },
    provider: "fake",
  }));
  SKILL_CATALOG[EXAMPLE] = { id: EXAMPLE, name: "예시", description: "시험용", profile: "chat" };
  registerDraftSkill(EXAMPLE, { execute });

  const onEvent = jest.fn();
  const out = await runAlterSkill({
    academyId: "test",
    user: USER,
    skill: EXAMPLE,
    seasonId: "season1",
    context: { a: 1 },
    message: "안녕",
    onEvent,
  });

  expect(out).toEqual({
    skill: EXAMPLE,
    text: "예시: 안녕",
    review: null,
    draft: { kind: "example" },
    tokenUsage: { totalTokens: 1 },
  });
  expect(execute).toHaveBeenCalledWith({
    academyId: "test",
    user: USER,
    academy: LOADED.academy,
    season: LOADED.season,
    school: LOADED.school,
    registration: LOADED.registration,
    context: { a: 1 },
    message: "안녕",
    onEvent,
  });
});

test("칩·확인 실행도 같은 레지스트리를 쓰고 실행기 결과를 그대로 돌려준다", async () => {
  const raw = { text: "칩", draft: null, tokenUsage: null, provider: "fake" };
  const execute = jest.fn(async () => raw);
  registerDraftSkill(EXAMPLE, { execute });
  const out = await executeDispatchSkill({ skillId: EXAMPLE, academyId: "test", user: USER, seasonId: "season1", message: "m" });
  expect(out).toBe(raw);
  expect(execute).toHaveBeenCalledWith(expect.objectContaining({ context: {}, message: "m", registration: LOADED.registration }));
  await expect(executeDispatchSkill({ skillId: "없는-스킬", academyId: "test", user: USER, seasonId: "season1" })).rejects.toMatchObject({
    status: 501,
  });
});

test("review로 등록한 스킬은 review만 싣는다", () => {
  const entry = { result: "review" };
  expect(toSkillTurnResult("x", entry, { text: "t", draft: { a: 1 }, review: { b: 2 }, tokenUsage: null })).toEqual({
    skill: "x",
    text: "t",
    review: { b: 2 },
    draft: null,
    tokenUsage: null,
  });
});
