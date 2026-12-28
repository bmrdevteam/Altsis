import { finishDoc, finishLine } from "../finishCheck.js";

const prior = "# 뜨개 동아리 운영안\n- 대상: 학생 12명\n| 회차 | 주제 | 활동 |\n|---|---|---|\n| 7회차 | 소품 뜨기 | 소품 선택과 색 배합 |\n| 8회차 | 마무리 | 실 끝 정리 |\n- 학생 수는 확정 후 최종 수정한다.";
const draft = { kind: "document", title: "운영안", content: prior.replace("소품 뜨기", "학교 마스코트 뜨기") };
const said = ["뜨개 동아리 운영안 써 줘. 12명", "7회차는 학교 마스코트 뜨기로 바꿔 줘"];
const reply = (edits) => jest.fn(async () => ({ text: JSON.stringify({ edits }) }));
const run = (edits, over = {}) => finishDoc({ draft, prior, said, generate: reply(edits), ...over });

test("주제에 딸린 활동 칸과 정해진 일의 「확정 후」 줄을 맞추고 무엇을 맞췄는지 돌려준다", async () => {
  const out = await run([
    { find: "소품 선택과 색 배합", replace: "마스코트 본뜨기와 색 배합", note: "7회차 활동을 새 주제에 맞춤" },
    { find: "\n- 학생 수는 확정 후 최종 수정한다.", replace: "", note: "정해진 학생 수의 「확정 후」 줄을 뺌" },
  ]);
  expect(out.draft.content).toContain("| 7회차 | 학교 마스코트 뜨기 | 마스코트 본뜨기와 색 배합 |");
  expect(out.draft.content).not.toContain("확정 후");
  expect(finishLine(out.notes)).toBe("함께 맞춘 곳: 7회차 활동을 새 주제에 맞춤 / 정해진 학생 수의 「확정 후」 줄을 뺌");
});

test("대화와 문서에 없던 수, 찾을 수 없는 자리, 다시 쓴 것은 받지 않는다", async () => {
  expect((await run([{ find: "학생 12명", replace: "학생 15명", note: "x" }])).draft).toBe(draft);
  expect((await run([{ find: "없는 줄", replace: "다른 줄", note: "x" }])).draft).toBe(draft);
  expect((await run([{ find: draft.content.slice(20), replace: "끝", note: "x" }])).draft).toBe(draft);
  expect(finishLine([])).toBe("");
});

test("앞 문서가 없거나 바뀌지 않았으면 모델을 부르지 않고, 답이 깨져도 초안은 그대로다", async () => {
  const generate = reply([]);
  await finishDoc({ draft, prior: "", said, generate });
  await finishDoc({ draft, prior: draft.content, said, generate });
  expect(generate).not.toHaveBeenCalled();
  expect((await run([], { generate: async () => ({ text: "고칠 곳이 없습니다" }) })).draft).toBe(draft);
});
