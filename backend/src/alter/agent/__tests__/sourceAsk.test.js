import { givenAskFirst } from "../../tools/lib/givenAskGuard.js";

test("이 대화에서 만든 발표를 고치라는데 방법만 되물으면 한 번 돌려보낸다. 초안이 없거나 묻는 말이면 그대로 둔다", () => {
  const pageContext = { priorSources: { deck: { kind: "deck", pages: [{}] } } };
  const turn = (userMessage, page = pageContext) => givenAskFirst({ turnFacts: {}, userMessage, pageContext: page });
  expect(turn("마지막에 설문 결과 쪽도 하나 넣어 줘").summary).toContain("use_skill");
  expect(turn("마지막에 설문 결과 쪽도 하나 넣어 줘", {})).toBeNull();
  expect(turn("몇 쪽이야?")).toBeNull();
});
