import { DAY_ANSWER_STEP, fillDayBrief, withBriefClosing, withFirstLine } from "../dayBriefFill.js";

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

describe("조언 답의 먼저 할 한 가지(daybrief r10·r12 db-first-step)", () => {
  const line = "먼저 과학실 시약 점검부터 하세요. 오늘 08:20에 시각이 걸린 일이라 가장 먼저 다가옵니다.";
  test("옮기지 않았으면 차례 목록 바로 앞에 넣는다", () => {
    const answer = "바쁘시겠어요.\n\n1. 오늘 08:20 리마인더: 과학실 시약 점검\n2. 빈 시간 09:50~10:40(50분)에 겹친 일정 정리";
    expect(withFirstLine(answer, line)).toBe(
      `바쁘시겠어요.\n\n${line}\n1. 오늘 08:20 리마인더: 과학실 시약 점검\n2. 빈 시간 09:50~10:40(50분)에 겹친 일정 정리`,
    );
  });
  test("이미 옮겼으면(띄어쓰기·줄바꿈이 달라도) 그대로, 목록이 없으면 끝에", () => {
    const copied = `먼저 과학실 시약 점검부터 하세요.\n오늘 08:20에 시각이 걸린 일이라 가장 먼저 다가옵니다.\n1. 시약 점검`;
    expect(withFirstLine(copied, line)).toBe(copied);
    expect(withFirstLine("오늘은 일이 많지 않아요.", line)).toBe(`오늘은 일이 많지 않아요.\n\n${line}`);
  });
  test("옮기고도 끝에 같은 일을 또 권하면 그 끝 줄을 뺀다(r14 db-first-step), 다른 일을 권한 끝 줄은 둔다", () => {
    const name = "과학실 시약 점검";
    const answer = `${line}\n1. 오늘 08:20 리마인더: 과학실 시약 점검\n2. 겹친 일정 정리\n\n먼저 과학실 시약 점검부터 챙겨 보세요.`;
    expect(withFirstLine(answer, line, name)).toBe(`${line}\n1. 오늘 08:20 리마인더: 과학실 시약 점검\n2. 겹친 일정 정리`);
    const other = `${line}\n1. 시약 점검\n\n겹친 일정도 오늘 안에 정리해 두세요.`;
    expect(withFirstLine(other, line, name)).toBe(other);
    const atEnd = `1. 오늘 08:20 리마인더: 과학실 시약 점검\n\n${line}`;
    expect(withFirstLine(atEnd, line, name)).toBe(atEnd);
  });
  test("목록 뒤에 첫 줄과 같은 말로 다시 권하면 끝이든 가운데든 뺀다(db44 db2-priority)", () => {
    const name = "과학실 시약 점검";
    const list = "1. **08:20 과학실 시약 점검** (리마인더)\n2. 겹친 일정 정리";
    const rest = "그 밖에 챙길 일은 시험 시간표 확인입니다.";
    const want = `${line}\n${list}\n\n${rest}`;
    expect(withFirstLine(`${line}\n${list}\n\n${rest}\n\n먼저 과학실 시약 점검부터 하세요.`, line, name)).toBe(want);
    expect(withFirstLine(`${line}\n${list}\n\n먼저 **08:20 과학실 시약 점검**부터 하세요.\n\n${rest}`, line, name)).toBe(want);
    const other = `${line}\n${list}\n\n먼저 상담 시간 겹침부터 확인해도 됩니다.\n\n${rest}`;
    expect(withFirstLine(other, line, name)).toBe(other);
    expect(withFirstLine(`${line}\n${list}\n\n먼저 **과학실 시약 점검**부터 하세요. 08:20에 걸어 둔 일입니다.\n\n${rest}`, line, name)).toBe(want);
  });
  test("day-answer 단계가 조언 턴에도 돈다", () => {
    const env = { mode: "chat", turnFacts: { dayAdvice: { firstLine: line } } };
    const text = "1. 시약 점검";
    expect(DAY_ANSWER_STEP.applies({ result: { text } }, env)).toBe(true);
    expect(DAY_ANSWER_STEP.run({ result: { text } }, env).result.text).toBe(`${line}\n1. 시약 점검`);
    expect(DAY_ANSWER_STEP.run({ result: { text, confirmation: {} } }, env).result.text).toBe(text);
  });
});

describe("정리 답 끝 줄은 코드가 지은 먼저 할 한 가지로(daybrief2 r10)", () => {
  const closing = "먼저 교차 양식 마감 전 확인부터 하세요. 12월 24일(목) 안에 끝낼 일 가운데 가장 앞입니다.";
  const body = "**12월 24일(목) 일정**\n- 09:50~10:35 과학 탐구(수업)\n\n**챙길 것**\n- 마감 전 확인: 「교차 양식」 12월 24일(목) 23:59 마감, 아직 비공개";
  test("모델이 쓴 끝 줄을 바꾸고, 끝 줄이 없으면 붙인다", () => {
    expect(withBriefClosing(`${body}\n\n오후 1:10 일정부터 먼저 조정해 보세요.`, brief, closing)).toBe(`${body}\n\n${closing}`);
    expect(withBriefClosing(body, brief, closing)).toBe(`${body}\n\n${closing}`);
    expect(withBriefClosing(`${body}\n\n지도안을 써 드릴까요?`, brief, closing)).toBe(`${body}\n\n지도안을 써 드릴까요?\n\n${closing}`);
  });
  test("이미 같은 줄이면, 또 본문을 옮기지 않은 짧은 답이면 그대로", () => {
    expect(withBriefClosing(`${body}\n\n${closing}`, brief, closing)).toBe(`${body}\n\n${closing}`);
    expect(withBriefClosing("12월 24일 수업은 1개입니다.", brief, closing)).toBe("12월 24일 수업은 1개입니다.");
  });
  // #1943: 12월 24일에 할 일이 없는데 끝 문장이 기간 밖 12월 26일 마감을 「먼저」로 권했다.
  test("기간 안에 할 일이 없으면 기간 뒤 일을 권한 문장만 빼고 「없다」는 줄을 붙인다", () => {
    const empty = "**12월 24일(목) 일정**\n- 일정 없음\n\n**다가오는 일**\n- 12월 26일(토) 양식 마감";
    const none = "12월 24일(목)에는 먼저 챙길 일이 따로 없습니다.";
    const said = `${empty}\n\n빈 시간은 09:05~12:10(185분)입니다. 먼저 12월 26일(토)에 마감되는 「양식 마감」을 챙기세요.`;
    expect(withBriefClosing(said, empty, none, ["양식 마감"])).toBe(`${empty}\n\n빈 시간은 09:05~12:10(185분)입니다.\n\n${none}`);
  });
  // db42 db2-tuesday·day42 work-priorities: 같은 말이 두 번 나오거나, 바로 앞에서 권한 일과 어긋났다.
  test("뺄 문장이 없으면 「없다」는 줄을 덧붙이지 않는다", () => {
    const empty = "**이번 주 일정**\n- 12월 28일(월) 시험 감독 배정(학교)";
    const none = "12월 27일(일)~1월 2일(토)에는 먼저 챙길 일이 따로 없습니다.";
    for (const tail of ["먼저 이번 주에는 챙길 일이 따로 없습니다.", "먼저 12월 28일(월) 시험 감독 배정을 확인해 두세요.", "빈 시간은 09:05~12:10(185분)입니다."])
      expect(withBriefClosing(`${empty}\n\n${tail}`, empty, none, ["양식 마감"])).toBe(`${empty}\n\n${tail}`);
  });
  test("day-answer 단계가 정리 턴의 끝 줄을 맞춘다", () => {
    const env = { mode: "chat", turnFacts: { dayBrief: brief, dayClosing: closing } };
    expect(DAY_ANSWER_STEP.run({ result: { text: `${body}\n\n끝 줄` } }, env).result.text).toMatch(new RegExp(`${closing.slice(0, 10)}`));
  });
});
