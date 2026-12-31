/** 에이전트를 쓰지 않는 길: 학원이 껐거나(플랜 화면) 넘김 카드에서 「챗봇으로 답하기」를 눌렀다. */
import { act, fireEvent, screen } from "@testing-library/react";
import { flush, mockPanelEnv, renderAlterPanel, sendMessage, sse, sseResponse, turnRequests } from "../alterUi/testing/alterPanelHarness";

const CARD = "에이전트로 이어서 할까요?";
const handoff = { message: CARD, skill: "chat", ask: { id: "handoff-1", question: CARD, options: [{ label: "에이전트로" }, { label: "챗봇으로 답하기" }], allowText: false } };

const open = async (features = {}) => {
  const { fetch } = renderAlterPanel({ pageContext: { pageType: "calendar", label: "일정", suggestedSkills: ["chat"] } });
  mockPanelEnv.auth.currentSchool = { ...mockPanelEnv.auth.currentSchool, academyFeatures: features };
  await flush();
  fetch.on("POST", "/alter", () => sseResponse(sse("done", handoff)));
  return () => turnRequests(fetch).map(({ body }) => [body.skill, body.message]);
};
const press = (name: string) => act(async () => { fireEvent.click(await screen.findByRole("button", { name: new RegExp(name) })); });

test.each([["챗봇으로 답하기", "chat"], ["에이전트로", "agent"]])("넘김 카드의 「%s」는 %s가 받는다", async (label, skill) => {
  const sent = await open();
  await sendMessage("활동 하나 만들고 싶어");
  await flush();
  await press(label);
  await flush();
  expect(sent()).toEqual([["chat", "활동 하나 만들고 싶어"], [skill, label]]);
});

test("에이전트를 끈 학원은 에이전트를 고를 수 없고 말은 챗봇이 받는다", async () => {
  const sent = await open({ alterAgentEnabled: false });
  await sendMessage("오늘 일정 정리해 줘");
  await flush();
  expect(sent()).toEqual([["chat", "오늘 일정 정리해 줘"]]);
  expect(screen.queryByRole("button", { name: /^에이전트$/ })).toBeNull();
});
