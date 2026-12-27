import { renderHook } from "@testing-library/react";
import type { TAlterPageContext, TAlterSkillId } from "contexts/alterContext";
import useOpenSourceSkill, { agentKeepsOut } from "./useOpenSourceSkill";

const page = (focused: boolean): TAlterPageContext => ({ pageType: "form-response", suggestedSkills: [], openSource: { label: "발표 칸", skill: "deck-draft", focused } });
const CHIPS: TAlterSkillId[] = ["chat", "agent", "form-response-draft", "deck-draft"];

const setup = (chips: TAlterSkillId[]) => {
  const state = { selected: "form-response-draft" as TAlterSkillId };
  const select = jest.fn((skill: TAlterSkillId) => {
    state.selected = skill;
  });
  const hook = renderHook(({ focused }) => useOpenSourceSkill({ page: page(focused), selected: state.selected, chips, select }), { initialProps: { focused: false } });
  return { state, select, reopen: (last: TAlterSkillId) => hook.result.current(last), show: (focused: boolean) => hook.rerender({ focused }) };
};

test("칸을 쓰면 그 스킬로 바뀌고, 떠나면 고르던 스킬로 돌아온다", () => {
  const { state, show } = setup(CHIPS);
  expect(state.selected).toBe("form-response-draft");
  show(true);
  expect(state.selected).toBe("deck-draft");
  show(true);
  show(false);
  expect(state.selected).toBe("form-response-draft");
});

test("칸을 쓰는 동안 다른 스킬을 골랐으면 떠나도 그대로 둔다", () => {
  const { state, show } = setup(CHIPS);
  show(true);
  state.selected = "chat";
  show(true);
  show(false);
  expect(state.selected).toBe("chat");
});

test("그 스킬을 쓸 수 없는 사람에게는 고르지 않는다", () => {
  const { select, show } = setup(["agent"]);
  show(true);
  expect(select).not.toHaveBeenCalled();
});

test("칸을 쓰는 동안 지난 대화를 열면 그 대화의 스킬이 아니라 칸의 스킬을 고른다", () => {
  const { reopen, show } = setup(CHIPS);
  expect(reopen("sheet-draft")).toBe("sheet-draft");
  show(true);
  expect(reopen("sheet-draft")).toBe("deck-draft");
  show(false);
  expect(reopen("sheet-draft")).toBe("sheet-draft");
});

test("칸의 스킬을 쓸 수 없는 사람은 지난 대화의 스킬을 그대로 쓴다", () => {
  const { reopen, show } = setup(["agent"]);
  show(true);
  expect(reopen("agent")).toBe("agent");
});

test("에이전트에게는 양식 칸을 닫힌 것으로 알리고 그 칸의 종류를 준다", () => {
  expect(agentKeepsOut(page(true))).toMatchObject({ deckOpen: false, deckView: null, sourceField: "deck-draft" });
  expect(agentKeepsOut({ pageType: "deck", suggestedSkills: [] })).toEqual({});
  expect(agentKeepsOut(null)).toEqual({});
});
