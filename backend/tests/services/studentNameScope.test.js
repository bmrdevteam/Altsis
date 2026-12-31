/**
 * 학생 이름을 가리는 자리(studentNameScope.js): 초안 스킬을 부르는 두 길이 모두 감싸져 있고,
 * 이름을 읽지 못하면 이름이 든 글을 내보내지 않는지 본다.
 */
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));
jest.mock("../../src/services/seasonAiAccess.js", () => ({
  __esModule: true,
  resolveAlterContext: jest.fn(),
  loadGuidelinesTemplateContext: async () => ({}),
  withoutSeason: () => "",
}));
jest.mock("../../src/models/index.js", () => {
  const models = require("../helpers/fakeModels.js").mockModelsModule([]);
  models.Registration = () => ({ distinct: async () => ["김민준"] });
  return models;
});

import { SKILL_CATALOG, executeDispatchSkill, runAlterSkill } from "../../src/services/aiSkills.js";
import { registerDraftSkill, unregisterDraftSkill } from "../../src/services/aiDrafts/registry.js";
import { generateText } from "../../src/services/aiProvider.js";
import { resolveAlterContext } from "../../src/services/seasonAiAccess.js";
import { studentNamesToHide, withStudentNamesHidden } from "../../src/services/studentNameScope.js";
import { academy } from "../fixtures/approvalForm.js";

const EXAMPLE = "example-names";
const USER = { _id: "t1", userId: "teacher01", auth: "manager" };
const TURN = { academyId: "test", user: USER, seasonId: "season1", message: "m" };
const ask = () => generateText({ provider: "openai", apiKey: "k", model: "gpt-4o-mini", messages: [{ role: "user", content: "이름: 김민준" }] });
const sentBody = () => global.fetch.mock.calls[0][1].body;
const original = global.fetch;

beforeEach(() => {
  resolveAlterContext.mockResolvedValue({ academy: academy(), season: { _id: "season1" }, school: { _id: "school1" }, registration: { role: "teacher" } });
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: "[학생1]는 잘함" } }] }) });
  SKILL_CATALOG[EXAMPLE] = { id: EXAMPLE, name: "예시", description: "시험용", profile: "chat" };
  registerDraftSkill(EXAMPLE, { execute: async () => ({ ...(await ask()), draft: null }) });
});

afterEach(() => {
  global.fetch = original;
  unregisterDraftSkill(EXAMPLE);
  delete SKILL_CATALOG[EXAMPLE];
});

test("대화 턴의 초안 스킬은 이름을 가려 보내고 답에서 되돌린다", async () => {
  const { text } = await runAlterSkill({ ...TURN, skill: EXAMPLE });
  expect(sentBody()).toContain("[학생1]");
  expect(sentBody()).not.toContain("김민준");
  expect(text).toBe("김민준은 잘함");
});

test("칩·확인 실행도 가린다", async () => {
  const { text } = await executeDispatchSkill({ ...TURN, skillId: EXAMPLE });
  expect(sentBody()).not.toContain("김민준");
  expect(text).toBe("김민준은 잘함");
});

test("감싸지 않은 호출은 이름을 읽지 않는다", async () => {
  expect(await studentNamesToHide()).toEqual([]);
});

test("이름은 감싼 자리에서 한 번만 읽고, 읽지 못하면 모델을 부르지 않는다", async () => {
  const load = jest.fn(async () => ["김민준"]);
  await withStudentNamesHidden("test", async () => [await ask(), await ask()], { load });
  expect(load).toHaveBeenCalledTimes(1);

  global.fetch.mockClear();
  await expect(withStudentNamesHidden("test", ask, { load: async () => Promise.reject(new Error("db")) })).rejects.toThrow("db");
  expect(global.fetch).not.toHaveBeenCalled();
});
