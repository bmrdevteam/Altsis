import { renderToStaticMarkup } from "react-dom/server";
import AskCard from "./AskCard";
import { askAnswerText, askCardOf, askHistoryLine } from "./askCard";

const card = {
  question: "어떤 내용의 가정통신문인가요?",
  options: [{ label: "행사 안내" }, { label: "방학 안내", description: "여름방학" }],
  allowText: true,
};

describe("되묻기 카드", () => {
  test("서버 값을 카드로 확인하고, 선택지가 모자라면 보이지 않는다", () => {
    expect(askCardOf(card)).toEqual({ ...card, multiple: false, allowText: true });
    expect(askCardOf({ question: "q", options: [{ label: "하나" }] })).toEqual({ question: "q", options: [{ label: "하나" }], multiple: false, allowText: true });
    expect(askCardOf({ question: "q", options: [{ label: "하나" }], allowText: false })).toEqual({ question: "q", options: [{ label: "하나" }], multiple: false, allowText: false });
    expect(askCardOf({ question: "q", options: [] })).toBeNull();
    expect(askCardOf(null)).toBeNull();
  });

  test("#772 보기가 가리킨 대상(ref)은 화면에 보이지 않고 기록 한 줄에만 남는다", () => {
    const withRef = askCardOf({
      question: "어느 글인가요?",
      options: [
        { label: "댓글이 달린 글", ref: "6a1f00000000000000000001" },
        { label: "조회 14회 글", ref: "6a1f00000000000000000002" },
      ],
    })!;
    expect(withRef.options[0].ref).toBe("6a1f00000000000000000001");
    expect(askHistoryLine(withRef)).toBe(
      "[보인 보기] 댓글이 달린 글(ref 6a1f00000000000000000001) / 조회 14회 글(ref 6a1f00000000000000000002)"
    );
    expect(askHistoryLine(null)).toBe("");
    const html = renderToStaticMarkup(<AskCard card={withRef} answered={false} onAnswer={() => {}} />);
    expect(html).not.toContain("6a1f");
  });

  test("고른 답과 직접 입력을 한 줄로 만든다", () => {
    expect(askAnswerText(["행사 안내"], "")).toBe("행사 안내");
    expect(askAnswerText(["행사 안내", "방학 안내"], "3월")).toBe("행사 안내, 방학 안내 — 3월");
    expect(askAnswerText([], " 직접 ")).toBe("직접");
  });

  test("상자 창 없이 선택지와 직접 입력을 보이고, 답한 뒤에는 고를 수 없다", () => {
    const open = renderToStaticMarkup(<AskCard card={askCardOf(card)!} answered={false} onAnswer={() => {}} />);
    expect(open).toContain("행사 안내");
    expect(open).toContain("여름방학");
    expect(open).toContain("직접 입력");
    const done = renderToStaticMarkup(<AskCard card={askCardOf(card)!} answered onAnswer={() => {}} />);
    expect(done).not.toContain("직접 입력");
    expect(done).toContain("disabled");
  });

  test("알아서 정해 줘 버튼은 서버가 켠 카드에만, 답하기 전에만 보인다", () => {
    const decide = askCardOf({ ...card, decideForMe: true })!;
    expect(decide.decideForMe).toBe(true);
    expect(renderToStaticMarkup(<AskCard card={decide} answered={false} onAnswer={() => {}} />)).toContain("알아서 정해 줘");
    expect(renderToStaticMarkup(<AskCard card={decide} answered onAnswer={() => {}} />)).not.toContain("알아서 정해 줘");
    expect(renderToStaticMarkup(<AskCard card={askCardOf(card)!} answered={false} onAnswer={() => {}} />)).not.toContain("알아서 정해 줘");
  });

  test("#796 고르는 데 필요한 사실(후보 수)은 보기 위에 보인다", () => {
    const facts = "「홍길동」 후보가 17명이라 6명만 보기로 보입니다. 다른 사람은 이름과 번호를 직접 입력해 주세요.";
    const withFacts = askCardOf({ ...card, facts })!;
    expect(withFacts.facts).toBe(facts);
    const html = renderToStaticMarkup(<AskCard card={withFacts} answered={false} onAnswer={() => {}} />);
    expect(html).toContain("17명이라 6명만 보기로");
    expect(askCardOf({ ...card, facts: "  " })!.facts).toBeUndefined();
  });

  test("계획 카드는 맡길 결과물이 있을 때만 「AI 작업 요청」 단추를 보인다", () => {
    const plan = askCardOf({ id: "plan-1", question: "이렇게 할까요?", options: [{ label: "진행", ref: "abc12345" }], allowText: false, aiTask: "document" })!;
    expect(plan.aiTask).toBe("document");
    expect(askCardOf({ question: "q", options: [{ label: "진행" }], aiTask: "nope" })!.aiTask).toBeUndefined();
    expect(renderToStaticMarkup(<AskCard card={plan} answered={false} onAnswer={() => {}} onAiTask={() => {}} />)).toContain("AI 작업 요청");
    expect(renderToStaticMarkup(<AskCard card={plan} answered={false} onAnswer={() => {}} />)).not.toContain("AI 작업 요청");
    expect(renderToStaticMarkup(<AskCard card={plan} answered onAnswer={() => {}} onAiTask={() => {}} />)).not.toContain("AI 작업 요청");
  });
});
