import { jest } from "@jest/globals";
import { planDeadEnd, runPlanned } from "../planRetry.js";

const tools = [{ name: "manage_season" }, { name: "ask_user" }, { name: "get_current_screen" }];
const CANNOT = "이번 학기 수강신청 권한은 제가 열 수 없습니다. 학교 관리 화면에서 직접 열어 주셔야 합니다.";
const usage = { promptTokens: 10, candidatesTokens: 2, totalTokens: 12 };

describe("계획이 도구를 잘못 골라 막힌 「진행」 턴", () => {
  test("계획한 도구를 부르지 않고 끝나면 도구 목록 없이 한 번만 다시 하고 비용을 더한다", async () => {
    const run = jest.fn(async (given) =>
      given ? { text: CANNOT, toolNames: [], tokenUsage: usage, cost: [{ stage: "loop" }] } : { text: "", confirmation: { id: "c" }, toolNames: ["change_setting"], tokenUsage: usage, cost: [{ stage: "loop" }] }
    );
    const result = await runPlanned(run, tools, { go: true });
    expect(run.mock.calls).toEqual([[tools], [undefined]]);
    expect(result.confirmation).toEqual({ id: "c" });
    expect(result.tokenUsage.promptTokens).toBe(20);
    expect(result.cost).toHaveLength(2);
  });

  test("계획한 도구를 불렀거나, 카드·되묻기가 나왔거나, 사용자에게 물었으면 다시 하지 않는다", () => {
    expect(planDeadEnd({ text: CANNOT, toolNames: ["manage_season"] }, tools)).toBe(false);
    expect(planDeadEnd({ text: CANNOT, toolNames: [], ask: { id: "a" } }, tools)).toBe(false);
    expect(planDeadEnd({ text: CANNOT, toolNames: [], confirmation: { id: "c" } }, tools)).toBe(false);
    expect(planDeadEnd({ text: "교사와 학생 중 누구의 권한을 열까요?", toolNames: [] }, tools)).toBe(false);
    expect(planDeadEnd({ text: CANNOT, toolNames: ["get_current_screen"] }, tools)).toBe(true);
  });

  test("「진행」 턴이 아니면 그대로 끝낸다", async () => {
    const run = jest.fn(async () => ({ text: CANNOT, toolNames: [] }));
    await runPlanned(run, tools);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
