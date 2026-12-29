import { givenAskFirst } from "../../tools/lib/givenAskGuard.js";
import { TURN_NOTES } from "../turnNotes/notes.js";

test("이 대화에서 만든 발표를 고치라는데 방법만 되물으면 한 번 돌려보낸다. 초안이 없거나 묻는 말이면 그대로 둔다", () => {
  const pageContext = { priorSources: { deck: { kind: "deck", pages: [{}] } } };
  const turn = (userMessage, page = pageContext) => givenAskFirst({ turnFacts: {}, userMessage, pageContext: page });
  expect(turn("마지막에 설문 결과 쪽도 하나 넣어 줘").summary).toContain("use_skill");
  expect(turn("마지막에 설문 결과 쪽도 하나 넣어 줘", {})).toBeNull();
  expect(turn("몇 쪽이야?")).toBeNull();
});

test("채점할 답과 점수를 문장으로 다 준 말이면 활동 이름을 되묻지 않고 채점하게 한다(tc-grade-spoken)", () => {
  const note = TURN_NOTES.find((one) => one.id === "grade-here");
  const said = "중3 사회 형성평가 답안을 채점해 줘. 배점은 1번 15점, 2번 15점이야. 가온: 1번 맞고 2번은 12점. 나래: 1번 틀리고 2번은 9점.";
  expect(givenAskFirst({ turnFacts: {}, userMessage: said }).summary).toContain("답에서 바로 채점");
  expect(note.text({ message: said })).toContain("답에서 바로 채점");
  expect(note.text({ message: "광합성 퀴즈 채점해 줘" })).toBe("");
});
