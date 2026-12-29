import { withWeekLead } from "../weekLead.js";
import { DAY_ANSWER_STEP } from "../dayBriefFill.js";

const lead = { word: "이번 주", period: "12월 13일(일)~12월 19일(토)" };

describe("한 주 정리 답 첫 줄의 기간(#901)", () => {
  it("첫 줄이 「이번 주 …」면 그 말 뒤에 기간을 붙인다", () => {
    expect(withWeekLead("이번 주 일정은 **2학기 기말고사**입니다.\n- 12월 16일(수)~18일(금): 종일", lead)).toBe(
      "이번 주(12월 13일(일)~12월 19일(토)) 일정은 **2학기 기말고사**입니다.\n- 12월 16일(수)~18일(금): 종일"
    );
  });

  it("첫 줄에 이번 주가 없으면 기간 줄을 앞에 둔다", () => {
    expect(withWeekLead("일정은 두 건입니다.", lead)).toBe("이번 주(12월 13일(일)~12월 19일(토)) 일정입니다.\n\n일정은 두 건입니다.");
  });

  it("첫 줄에 이미 기간이 있으면 그대로 둔다", () => {
    const text = "이번 주(12월 13일(일)~12월 19일(토)) 일정입니다.";
    expect(withWeekLead(text, lead)).toBe(text);
  });

  it("「이번주」 붙여 쓴 말도 맞춘다", () => {
    expect(withWeekLead("이번주 일정입니다.", { word: "이번주", period: lead.period })).toBe("이번 주(12월 13일(일)~12월 19일(토)) 일정입니다.");
  });

  it("도구가 남긴 기간이 있는 채팅 답에만 돈다", () => {
    const state = { result: { text: "이번 주 일정입니다." } };
    expect(DAY_ANSWER_STEP.applies(state, { mode: "chat", turnFacts: {} })).toBe(false);
    expect(DAY_ANSWER_STEP.applies(state, { mode: "chat", turnFacts: { weekLead: lead } })).toBe(true);
    expect(DAY_ANSWER_STEP.run(state, { turnFacts: { weekLead: lead } }).result.text).toBe("이번 주(12월 13일(일)~12월 19일(토)) 일정입니다.");
  });
});
