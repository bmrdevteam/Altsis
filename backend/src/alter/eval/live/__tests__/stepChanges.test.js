import { runSteps, createStageTrace } from "../../../agent/postProcess/index.js";
import { changedLines, watchSteps } from "../stepChanges.js";

test("바뀐 줄만 남기고, 같으면 null이다", () => {
  expect(changedLines("가\n5월 5일(수)\n나", "가\n5월 5일(화)\n나")).toEqual({ out: ["5월 5일(수)"], in: ["5월 5일(화)"] });
  expect(changedLines("가\n\n나", "나\n가")).toBeNull();
});

test("후처리 단계가 답과 초안을 바꾸면 단계 이름과 함께 남고, 측정이 아니면 아무것도 하지 않는다", async () => {
  const steps = [
    { name: "same", needsModel: false, run: (s) => s },
    { name: "day", needsModel: false, run: (s) => { s.result.draft.content = "수요일"; return { ...s, text: "고친 답" }; } }, // prettier-ignore
  ];
  const start = () => ({ result: { text: "답", draft: { content: "화요일" } }, text: "" });
  const { rows, onStepChange } = watchSteps();
  await runSteps(steps, start(), { ctx: { deps: { onStepChange } } }, createStageTrace());
  expect(rows).toEqual([
    { step: "day", where: "answer", out: ["답"], in: ["고친 답"] },
    { step: "day", where: "draft", out: ["화요일"], in: ["수요일"] },
  ]);
  expect((await runSteps(steps, start(), { ctx: {} }, createStageTrace())).text).toBe("고친 답");
});
