import createActivity from "../defs/createActivity.tool.js";
import { asksExplanation } from "../../routing/rules/explainAsk.js";

const board = { _id: "b".repeat(24), name: "사회" };
const spec = { title: "인권 확인", kind: "quiz", questions: [{ label: "헌법 제10조의 내용은?", type: "radio", options: ["존엄과 가치", "조세"], answer: "존엄과 가치" }] };
const propose = (userMessage, heard) =>
  createActivity.propose({ user: { _id: "u1", academyId: "acad" }, userMessage, heard, pageContext: { boardId: board._id }, deps: { loadActivityTargets: async () => [board] } }, spec);
const NOTE = "해설·모범 답안 칸이 없어";

test("해설을 부탁받으면 활동에 들어가지 않는다고 모델에게만 알린다(#2874)", async () => {
  const out = await propose("인권 형성평가 퀴즈 만들어 줘. 정답·해설까지 붙여 줘.");
  expect(out.followUp).toContain(NOTE);
  expect(out.summary + JSON.stringify(out.card)).not.toContain(NOTE);
  // 앞 말에서 부탁한 것도 고칠 때 이어진다.
  expect((await propose("4번을 서술형으로 바꿔 줘", "정답·해설까지 붙여 줘")).followUp).toContain(NOTE);
  expect((await propose("인권 형성평가 퀴즈 만들어 줘")).followUp || "").not.toContain(NOTE);
});

test("해설을 빼 달라는 말은 부탁이 아니다", () => {
  expect(asksExplanation("해설은 빼고 만들어 줘")).toBe(false);
  expect(asksExplanation("모범 답안도 적어 줘")).toBe(true);
});
