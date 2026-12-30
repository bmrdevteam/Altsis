/** 고른 스킬이 지금 화면·고른 학생으로는 쓸 수 없을 때: 쓴 말이 있으면 막지 않고 에이전트가 받는다. */
import { act, fireEvent, screen } from "@testing-library/react";
import { flush, renderAlterPanel, sendMessage, sse, sseResponse, turnRequests } from "../alterUi/testing/alterPanelHarness";

/** 쓸 평가 칸을 아직 고르지 않은 평가 화면 */
const filled = () => ({
  pageType: "evaluation",
  label: "문학과 삶",
  syllabusId: "s1",
  suggestedSkills: ["evaluation-draft", "chat"],
  teacherEditableFields: [{ label: "멘토평가" }],
  getEvaluationRows: () => [{ enrollmentId: "e1", studentId: "p1", studentName: "가학생", evaluation: { 멘토평가: "이미 쓴 평가" } }],
});

const open = async () => {
  const { fetch } = renderAlterPanel({ pageContext: filled() });
  await flush();
  fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "네" })));
  return () => turnRequests(fetch).map(({ body }) => [body.skill, body.message]);
};

test("평가 칸을 고르지 않았어도 쓴 말은 에이전트로 간다", async () => {
  const sent = await open();
  await sendMessage("가학생 것만 짧게 줄여 줘");
  expect(sent()).toEqual([["agent", "가학생 것만 짧게 줄여 줘"]]);
});

test("쓴 말 없이 카드만 누르면 까닭을 알린다", async () => {
  const sent = await open();
  await act(async () => {
    fireEvent.click(await screen.findByRole("button", { name: "쓰기" }));
  });
  expect(sent()).toEqual([]);
  expect(screen.getAllByText("작성할 평가 항목을 선택해 주세요.").length).toBeGreaterThan(0);
});
