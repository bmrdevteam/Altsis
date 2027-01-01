/** 되묻기 카드에 붙는 「지금:」 줄은 말한 활동의 값만 담는다(179묶음 B1: 활동 마감을 묻는 카드에 학기 시작일·종료일이 실렸다). */
import { jest } from "@jest/globals";
import { matchSettings, SETTINGS } from "../lib/settingsCatalog.js";

jest.mock("../lib/settingsCatalog.js", () => {
  const real = jest.requireActual("../lib/settingsCatalog.js");
  const targets = {
    activity: { target: { kind: "activity", label: "대비 계획 설문" } },
    season: { target: { kind: "season", label: "2026 2학기", season: {} } },
  };
  return { ...real, resolveTarget: async (setting) => targets[setting.target] };
});

const factsOf = async (message) => {
  const { default: findSettings } = await import("../defs/findSettings.tool.js");
  const ctx = { userMessage: message, turnFacts: {} };
  await findSettings.handler(ctx, { query: message, target: "대비 계획 설문" });
  return ctx.turnFacts.decisionFacts.map((one) => one.text);
};

beforeEach(() => SETTINGS.forEach((one) => jest.spyOn(one, "read").mockResolvedValue("")));
afterEach(() => jest.restoreAllMocks());

test("활동이 정해지면 그 활동의 값만 남긴다", async () => {
  const message = "대비 계획 설문 활동 기간 시작이랑 마감 바꿔 줘";
  expect(matchSettings(message).map((one) => one.target)).toEqual(expect.arrayContaining(["activity", "season"]));
  const facts = await factsOf(message);
  expect(facts.length).toBeGreaterThan(0);
  facts.forEach((text) => expect(text).toContain("대비 계획 설문"));
});

test("학기만 말했으면 학기 값을 그대로 남긴다", async () => {
  expect((await factsOf("학기 기간 바꿔 줘")).join()).toContain("학기 시작일");
});
