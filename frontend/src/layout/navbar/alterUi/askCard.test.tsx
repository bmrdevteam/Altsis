import { renderToStaticMarkup } from "react-dom/server";
import AskCard from "./AskCard";
import { askAnswerText, askCardOf, askedBefore, askHistoryLine, withoutAskQuestion } from "./askCard";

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
    expect(open).toContain("직접 쓰기");
    const done = renderToStaticMarkup(<AskCard card={askCardOf(card)!} answered onAnswer={() => {}} />);
    expect(done).not.toContain("직접 쓰기");
    // 한 줄로 접혀 질문만 남는다. 고른 답은 바로 아래 내 말에 있다.
    expect(done).toContain(card.question);
    expect(done).not.toContain("<button");
  });

  test("질문은 카드의 이름으로 보이므로 답 글 끝의 같은 질문은 뺀다", () => {
    expect(withoutAskQuestion("어떤 내용의 가정통신문인가요?", card)).toBe("");
    expect(withoutAskQuestion("명단을 찾았어요.\n\n어떤 내용의 가정통신문인가요?\n", card)).toBe("명단을 찾았어요.");
    expect(withoutAskQuestion("다른 글", card)).toBe("다른 글");
    expect(withoutAskQuestion("다른 글", null)).toBe("다른 글");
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

describe("시안대로: 계획 카드 줄과 넘김 카드의 스킬 칩", () => {
  test("에이전트 계획 카드는 할 일을 이름으로, 자리와 자료를 그 아래 한 줄로, 그리고 「자리 바꾸기」를 보인다", () => {
    const plan = askCardOf({
      question: "이렇게 할까요?\n1. 상담 안내 공지 쓰기",
      options: [{ label: "진행", ref: "abcdefgh12" }],
      allowText: false,
      plan: { task: "상담 안내 공지", place: "3학년 보드 · 문서", sources: "캘린더 상담 일정" },
    })!;
    expect(plan.plan).toEqual({ task: "상담 안내 공지", place: "3학년 보드 · 문서", sources: "캘린더 상담 일정" });
    const html = renderToStaticMarkup(<AskCard card={plan} answered={false} onAnswer={() => {}} onChangePlace={() => {}} />);
    expect(html).toContain("상담 안내 공지");
    expect(html).toContain("3학년 보드 · 문서 · 캘린더 상담 일정");
    expect(html).toContain("자리 바꾸기");
  });

  test("넘김 카드의 스킬 칩 보기(skill)는 남기고, 이상한 값은 버린다", () => {
    const handoff = askCardOf({ question: "에이전트로 이어서 할까요?", options: [{ label: "응답", skill: "form-response-draft" }, { label: "에이전트로" }] })!;
    expect(handoff.options[0].skill).toBe("form-response-draft");
    expect(askCardOf({ question: "q", options: [{ label: "x", skill: "Bad Value!" }] })!.options[0].skill).toBeUndefined();
  });

  test("카드 앞 사용자 말을 찾는다", () => {
    const messages = [
      { id: "u1", role: "user", content: "내일 오후 반차로 써 줘" },
      { id: "a1", role: "assistant", content: "에이전트로 이어서 할까요?" },
    ];
    expect(askedBefore(messages, "a1")).toBe("내일 오후 반차로 써 줘");
    expect(askedBefore(messages, "u1")).toBe("");
  });
});
