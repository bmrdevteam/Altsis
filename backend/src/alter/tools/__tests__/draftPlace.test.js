/** 초안을 쓸 자리를 못 정했을 때: 짧은 첫 말이면 코드가 읽은 이름으로 바로 묻거나 그 사실로 답하고, 아니면 에이전트가 이어받는다. */
import { placeStop } from "../lib/draftPlace.js";
import { routeTurn } from "../../routing/routeTurn.js";

const at = (more = {}) => ({ ctx: { priorAnswer: "", ...more.ctx }, text: more.text || "세특 초안 써 줘", question: "read.ask.placeEvaluation", otherwise: "어느 수업인지 물어보세요." });

test("고를 것이 여럿이면 카드로 묻는다. 보기를 누르면 그대로 온전한 부탁이 된다", () => {
  const out = placeStop({ summary: "어느 수업인지", names: ["1학년 국어", "2학년 과학"] }, at());
  expect(out.ask.question).toBe("어느 수업의 평가 글을 쓸까요?");
  expect(out.ask.options.map((one) => one.label)).toEqual(["1학년 국어 세특 초안 써 줘", "2학년 과학 세특 초안 써 줘"]);
  expect(routeTurn({ message: out.ask.options[0].label }).skill).toBe("evaluation-draft");
  const many = placeStop({ names: Array.from({ length: 9 }, (_, i) => `${i}반 국어`) }, at());
  expect(many.ask.options).toHaveLength(6);
  expect(many.ask.facts).toContain("9개");
});

test("코드가 확인한 사실로 답이 되면 그 글로 끝내고, 칸이 없으면 문서로 쓸 까닭을 준다", () => {
  expect(placeStop({ summary: "가", tell: "이미 모두 쓰여 있습니다." }, at())).toEqual({ stop: "이미 모두 쓰여 있습니다.", told: true });
  expect(placeStop({ summary: "가", byDoc: "칸이 없어 문서로 썼습니다." }, at())).toEqual({ stop: "가", byDoc: "칸이 없어 문서로 썼습니다." });
  expect(placeStop({ names: ["1학년 국어"] }, at())).toEqual({ stop: "어느 수업인지 물어보세요." });
});

test.each([
  ["앞 대화가 있음", { ctx: { priorAnswer: "네, 메모를 받았습니다." } }],
  ["use_skill이 부름", { ctx: { priorAnswer: undefined } }],
  ["메모를 함께 준 긴 말", { text: `세특 초안 써 줘. ${"토론에서 상대 근거를 요약한 뒤 반박함. ".repeat(4)}` }],
])("에이전트가 이어받는다: %s", (_name, more) => {
  expect(placeStop({ summary: "가", names: ["1학년 국어", "2학년 과학"], tell: "나", byDoc: "다" }, at(more))).toEqual({ stop: "가" });
});

test.each([
  ["2학년 과학 세특 채워 줘", "evaluation-draft"],
  ["행동특성 및 종합의견 써 줘", "archive-draft"],
  ["행특 좀 써 줘", "archive-draft"],
  ["과학 강의계획서 써 줘", "syllabus-draft"],
  ["강의계획서 빈 칸 채워 줘", "syllabus-draft"],
  ["강의계획서 보고 안내문 써 줘", null],
  ["기록 보고 편지 써 줘", null],
])("말이 조금 달라도 같은 초안 스킬로 간다: %s", (message, skill) => {
  expect(routeTurn({ message }).skill).toBe(skill);
});
