/** 추천 글: 답에서 떼어 내기, 한 줄로 다듬기, 사용자 말에서 추천에서 온 부분 가르기(core/nextAsk.js). */
import { cleanNextAsk, NEXT_ASK_MAX, ownSaid, splitBareAsk, splitNextAsk, usesNextAsk } from "../nextAsk.js";

describe("답에서 추천 줄 떼기", () => {
  it("표시가 있으면 답과 추천으로 나누고, 없으면 답을 그대로 둔다", () => {
    expect(splitNextAsk("이번 주 일정은 세 개예요.\n\n<next>다음 주 일정도 보여 줘</next>\n")).toEqual({ text: "이번 주 일정은 세 개예요.", ask: "다음 주 일정도 보여 줘" });
    expect(splitNextAsk("  답 \n")).toEqual({ text: "  답 \n", ask: "" });
    expect(splitNextAsk(null)).toEqual({ text: "", ask: "" });
  });

  it("표시 없이 홀로 선 추천 줄도 떼지만, 말해 보라고 든 예시는 둔다", () => {
    expect(splitBareAsk("안내문을 만들었습니다.\n\n이 안내문에 참여 신청 방법 항목을 추가해 줘\n\n문의처를 알려 주세요.")).toEqual({ text: "안내문을 만들었습니다.\n\n문의처를 알려 주세요.", ask: "이 안내문에 참여 신청 방법 항목을 추가해 줘" });
    const shown = "이렇게 말씀해 보세요:\n\n이 안내문을 반으로 정리해 줘";
    expect(splitBareAsk(shown)).toEqual({ text: shown, ask: "" });
    expect(splitBareAsk("칸을 비워 두었습니다.\n\n다음 부탁: 준비물을 체크리스트로 정리해 줘")).toEqual({ text: "칸을 비워 두었습니다.", ask: "준비물을 체크리스트로 정리해 줘" });
  });

  it("여러 번 적으면 마지막 것만 쓰고 표시는 모두 뗀다", () => {
    expect(splitNextAsk("<next>먼저 것</next>답<next>나중 것</next>")).toEqual({ text: "답", ask: "나중 것" });
  });

  it("닫지 않은 표시는 지우기만 하고 추천으로 쓰지 않는다", () => {
    expect(splitNextAsk("답이에요.\n<next>다음 주 일")).toEqual({ text: "답이에요.", ask: "" });
    expect(splitNextAsk("답이에요.</next>")).toEqual({ text: "답이에요.", ask: "" });
  });

  it("펜스 방식의 JSON 답에서 떼어도 JSON이 깨지지 않는다", () => {
    const closed = splitNextAsk('{"type":"final","text":"답이에요.\\n\\n<next>「과학」 \\"일정\\" 보여 줘</next>"}');
    expect(JSON.parse(closed.text).text.trim()).toBe("답이에요.");
    expect(cleanNextAsk(closed.ask)).toBe('「과학」 "일정" 보여 줘');
    expect(JSON.parse(splitNextAsk('{"type":"final","text":"답이에요.<next>일정"}').text)).toEqual({ type: "final", text: "답이에요." });
  });
});

describe("입력 칸에 넣을 한 줄", () => {
  it("띄어쓰기를 모으고, 너무 길거나 짧거나 주소가 든 글은 버린다", () => {
    expect(cleanNextAsk("  다음 주   일정도 보여 줘 ")).toBe("다음 주 일정도 보여 줘");
    for (const bad of ["", null, "더?", "가".repeat(NEXT_ASK_MAX + 1), "https://example.org 읽어 줘", "`rm` 해 줘"]) expect(cleanNextAsk(bad)).toBe("");
  });
});

describe("사용자가 직접 한 말", () => {
  const ctx = (extra) => ({ pageContext: { borrowedAsks: ["Publish the activity", "제출 현황을 보여 줘"] }, ...extra });

  it("추천에서 온 부분을 빼고 나머지는 글자 그대로 둔다", () => {
    expect(ownSaid(ctx(), "제출 현황을 보여 줘")).toBe("");
    expect(ownSaid(ctx(), "제출현황을 보여줘!")).toBe("!");
    expect(ownSaid(ctx(), "publish  the activity. 그리고 「A 활동」은 지워 줘")).toBe(". 그리고 「A 활동」은 지워 줘");
    expect(ownSaid(ctx(), "제출 현황을 보여 줘\n제출 현황을 보여 줘\n고마워")).toBe("고마워");
  });

  it("추천이 아닌 말은 건드리지 않는다", () => {
    for (const text of ["활동을 공개로 바꿔 줘", "", "İ 제출"]) expect(ownSaid(ctx(), text)).toBe(text);
    expect(ownSaid({}, "제출 현황을 보여 줘")).toBe("제출 현황을 보여 줘");
    expect(ownSaid({ pageContext: { borrowedAsks: "화면이 보낸 글" } }, "화면이 보낸 글")).toBe("화면이 보낸 글");
  });

  it("이번 말이나 처음 요청에 추천이 들어 있는지 안다", () => {
    expect(usesNextAsk(ctx({ userMessage: "네", taskRequest: "Publish the activity\n네" }))).toBe(true);
    expect(usesNextAsk(ctx({ userMessage: " 활동을 공개로 바꿔 줘 " }))).toBe(false);
    expect(usesNextAsk(undefined)).toBe(false);
  });
});
