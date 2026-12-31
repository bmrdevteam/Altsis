/** 내 스킬: 절차가 적혀 있으니 고르고 보내기만 눌러도 돈다(#2666). */
import { act, fireEvent, screen } from "@testing-library/react";
import { flush, renderAlterPanel, sse, sseResponse, turnRequests } from "../alterUi/testing/alterPanelHarness";

test("내 스킬을 고르면 쓴 말 없이도 보낼 수 있고, 답한 뒤에는 빈 칸으로 다시 보내지 않는다", async () => {
  const { fetch } = renderAlterPanel({ mySkills: [{ _id: "k1", name: "주간 정리" }] });
  await flush();
  fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "네", customSkill: { id: "k1", name: "주간 정리" } })));
  const send = () => screen.getByRole("button", { name: "보내기" });
  expect(send()).toBeDisabled();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /스킬/ }));
  });
  await act(async () => {
    fireEvent.click(await screen.findByText("주간 정리"));
  });
  expect(send()).toBeEnabled();
  await act(async () => {
    fireEvent.click(send());
  });
  await flush();
  expect(turnRequests(fetch).map(({ body }) => [body.skill, body.message, body.customSkillId])).toEqual([["agent", "「주간 정리」 스킬을 실행해 줘", "k1"]]);
  expect(send()).toBeDisabled();
});
