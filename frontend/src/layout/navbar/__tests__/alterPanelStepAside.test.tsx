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

/** 앞의 몇 명은 이미 썼고 나머지는 비어 있는 평가 화면. 초안을 넣으면 그 학생의 칸이 찬다. */
const partly = (count: number, full: number) => {
  const rows = Array.from({ length: count }, (_, i) => ({ studentId: `p${i}`, studentName: `학생${i}`, evaluation: { 멘토평가: i < full ? "이미 쓴 평가" : "" } }));
  const applyEvaluationCsv = jest.fn(() => {
    rows.filter((r) => !r.evaluation.멘토평가).slice(0, 8).forEach((r) => { r.evaluation.멘토평가 = "새 평가"; });
    return { applied: 8, skipped: 0, unknownIds: [], changedIds: [] };
  });
  return { ...filled(), formEvaluation: [{ label: "멘토평가", type: "input", auth: { edit: { teacher: true } } }], getEvaluationRows: () => rows, applyEvaluationCsv };
};
const pickedStudents = () =>
  screen.getAllByRole("checkbox", { hidden: true }).filter((box) => (box as HTMLInputElement).checked)
    .map((box) => box.closest("label")?.textContent || "").filter((name) => name.startsWith("학생"));

test("평가 초안은 빈 칸이 남은 학생부터 골라 둔다", async () => {
  renderAlterPanel({ pageContext: partly(10, 8) });
  await flush();
  expect(pickedStudents()).toEqual(["학생8", "학생9"]);
});

test("초안을 넣은 뒤에는 아직 빈 칸이 있는 다음 학생들을 보낸다", async () => {
  const page = partly(12, 0);
  const { fetch } = renderAlterPanel({ pageContext: page });
  await flush();
  const draft = { kind: "evaluation", syllabusId: "s1", csv: "학번,멘토평가\np0,새 평가", fillEmptyOnly: true, rows: [{ studentId: "p0", studentName: "학생0", values: { 멘토평가: "새 평가" } }], targetLabels: ["멘토평가"] };
  fetch.on("POST", "/alter", () => sseResponse(sse("done", { message: "만들었습니다", draft })));
  await act(async () => { fireEvent.click(await screen.findByRole("button", { name: "쓰기" })); });
  await flush();
  expect(turnRequests(fetch)[0].body.context.studentIds).toHaveLength(8);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "미리보기에 넣기" })); });
  await flush();
  expect(page.applyEvaluationCsv).toHaveBeenCalled();
  // 다음 묶음은 새 대화에서 쓴다. 앞서 고른 학생이 그대로 남으면 넣을 것이 0건이다.
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "목록으로" })); });
  await act(async () => { fireEvent.click((await screen.findAllByRole("button", { name: /새 대화/ }))[0]); });
  await flush();
  expect(pickedStudents()).toEqual(["학생8", "학생9", "학생10", "학생11"]);
});
