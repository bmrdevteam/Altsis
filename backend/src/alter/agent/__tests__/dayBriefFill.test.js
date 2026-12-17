import { DAY_ANSWER_STEP, fillDayBrief } from "../dayBriefFill.js";

const brief = [
  "**12월 24일(목) 일정**\n- 09:50~10:35 과학 탐구(수업)",
  "**챙길 것**\n- 마감 전 확인: 「교차 양식」 12월 24일(목) 23:59 마감, 아직 비공개",
  "**다가오는 일**\n- 12월 28일(월) 시험 감독 배정(학교)",
].join("\n\n");

describe("하루 정리 본문에서 빠진 칸 채우기(daybrief2 r9 db2-thursday)", () => {
  test("가운데 칸을 빼고 옮겼으면 제자리에 넣는다", () => {
    const answer = [
      "**12월 24일(목) 일정**",
      "- 09:50~10:35 과학 탐구(수업)",
      "",
      "**다가오는 일**",
      "- 12월 28일(월) 시험 감독 배정(학교)",
      "",
      "교차 양식 공개 여부를 먼저 확인해 보세요.",
    ].join("\n");
    expect(fillDayBrief(answer, brief)).toBe(
      [
        "**12월 24일(목) 일정**",
        "- 09:50~10:35 과학 탐구(수업)",
        "",
        "**챙길 것**",
        "- 마감 전 확인: 「교차 양식」 12월 24일(목) 23:59 마감, 아직 비공개",
        "",
        "**다가오는 일**",
        "- 12월 28일(월) 시험 감독 배정(학교)",
        "",
        "교차 양식 공개 여부를 먼저 확인해 보세요.",
      ].join("\n")
    );
  });

  test("마지막 칸이 빠지면 앞 칸 줄 뒤, 끝 권하는 줄 앞에 넣는다", () => {
    const answer = "오늘 정리입니다.\n\n**12월 24일(목) 일정**\n- 09:50~10:35 과학 탐구(수업)\n\n**챙길 것**\n- 마감 전 확인: 「교차 양식」 12월 24일(목) 23:59 마감, 아직 비공개\n\n먼저 공개 여부를 정하세요.";
    const out = fillDayBrief(answer, brief);
    expect(out).toContain("아직 비공개\n\n**다가오는 일**\n- 12월 28일(월) 시험 감독 배정(학교)\n\n먼저 공개 여부를 정하세요.");
  });

  test("본문을 옮기지 않은 짧은 답(첫 칸 머리 없음)은 그대로", () => {
    const answer = "오늘 마감은 「교차 양식」 하나입니다.";
    expect(fillDayBrief(answer, brief)).toBe(answer);
  });

  test("머리 꼴이 달라도(콜론·꾸밈 없음) 있는 칸으로 보고, 줄을 다른 칸에 옮겼으면 넣지 않는다", () => {
    const answer = "12월 24일(목) 일정:\n- 09:50~10:35 과학 탐구(수업)\n- 마감 전 확인: 「교차 양식」 12월 24일(목) 23:59 마감, 아직 비공개\n\n다가오는 일:\n- 12월 28일(월) 시험 감독 배정(학교)";
    expect(fillDayBrief(answer, brief)).toBe(answer);
  });
});

describe("day-answer 단계", () => {
  test("본문이 남은 턴에 칸을 채우고, 카드가 붙은 답은 두고 넘어간다", () => {
    const text = "**12월 24일(목) 일정**\n- 09:50~10:35 과학 탐구(수업)\n\n**다가오는 일**\n- 12월 28일(월) 시험 감독 배정(학교)";
    const env = { mode: "chat", turnFacts: { dayBrief: brief } };
    expect(DAY_ANSWER_STEP.applies({ result: { text } }, env)).toBe(true);
    expect(DAY_ANSWER_STEP.run({ result: { text } }, env).result.text).toContain("**챙길 것**");
    expect(DAY_ANSWER_STEP.run({ result: { text, ask: {} } }, env).result.text).toBe(text);
  });
});
