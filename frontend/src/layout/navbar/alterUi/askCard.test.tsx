import { renderToStaticMarkup } from "react-dom/server";
import AskCard from "./AskCard";
import { askAnswerText, askCardOf } from "./askCard";

const card = {
  question: "어떤 내용의 가정통신문인가요?",
  options: [{ label: "행사 안내" }, { label: "방학 안내", description: "여름방학" }],
  allowText: true,
};

describe("되묻기 카드", () => {
  test("서버 값을 카드로 확인하고, 선택지가 모자라면 보이지 않는다", () => {
    expect(askCardOf(card)).toEqual({ ...card, multiple: false, allowText: true });
    expect(askCardOf({ question: "q", options: [{ label: "하나" }] })).toBeNull();
    expect(askCardOf(null)).toBeNull();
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
});
