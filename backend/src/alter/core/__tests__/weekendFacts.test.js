import { dateNotes, pastDueNote, pastPlanDays, weekendNote, withWeekendFact } from "../weekendFacts.js";
import { weekendDates } from "../koDates.js";

// 2026-12-11(금) 한국 시간 낮
const now = new Date("2026-12-11T03:00:00Z");

describe("주말 날짜 짚기(2026-12-11 5차 측정)", () => {
  test("글 속 앞으로의 토·일요일만 적힌 차례대로 찾는다", () => {
    const text = "상담 기간: 12월 15일(화)~12월 19일(토)\n신청 기한: 12월 12일(토)까지\n지난 12월 6일(일) 회의";
    expect(weekendDates(text, now).map((d) => d.label)).toEqual(["12월 19일(토)", "12월 12일(토)"]);
    expect(weekendDates("2026년 12월 13일 (일) 08:00", now).map((d) => d.label)).toEqual(["12월 13일(일)"]);
    expect(weekendDates("12/14(월)", now)).toEqual([]);
  });

  test("글의 주말 날짜를 한 줄로 짚는다", () => {
    const content = "신청 기한: 12월 12일(토)까지\n상담: 12월 15일(화)~12월 19일(토)";
    expect(weekendNote({ message: "상담 주간 안내 써 줘. 12월 15일부터 19일까지", texts: [content], now })).toBe(
      "주말에 잡힌 날짜가 있어요: 12월 12일(토), 12월 19일(토). 의도한 날짜인지 확인해 주세요."
    );
  });

  test("주말을 말했거나 글이 이미 주말을 말하면, 평일만 있으면 짚지 않는다", () => {
    expect(weekendNote({ message: "토요일 오후 3시에 넣어 줘", texts: ["2026년 12월 12일 (토) 15:00"], now })).toBe("");
    expect(weekendNote({ message: "주간 계획표", texts: ["주말 학습 계획 12/19(토)"], now })).toBe("");
    expect(weekendNote({ message: "x", texts: ["2026년 12월 14일 (월) 09:00"], now })).toBe("");
  });

  test("요청이 가리킨 오늘이 주말이면 묻지 않는다(내일은 짚는다, #728)", () => {
    const sat = new Date("2026-12-11T18:26:00Z"); // KST 12월 12일(토) 03:26
    const record = "# 협의회 회의록\n- **일시:** 2026년 12월 12일(토)\n- 다음 회의: 12월 18일(금)";
    expect(weekendNote({ message: "오늘 2학년 협의회 메모야. 회의록으로 정리해 줘", texts: [record], now: sat })).toBe("");
    expect(weekendNote({ message: "내일 오후 3시에 상담 넣어 줘", texts: ["2026년 12월 13일 (일) 15:00"], now: sat })).toMatch(/12월 13일\(일\)/);
    const issued = new Date("2026-12-12T03:00:00Z");
    expect(weekendNote({ message: "기말고사 안내문 써 줘", texts: ["발행일: 2026년 12월 12일(토)\n기말고사 안내입니다."], now: issued })).toBe("");
  });
});

test("새 문서에 이미 지난 기한이 있으면 짚는다(2026-12-26 스킬 6차 sk-doc-notice)", () => {
  const note = (text) => pastDueNote({ texts: [text], now });
  expect(note("신청 기한: **12월 10일(목)까지**")).toBe("이미 지난 기한이 있어요: 12월 10일(목). 맞는 날짜인지 확인해 주세요.");
  expect(note("2026년 12월 10일(목) 17:00까지 제출")).toMatch(/12월 10일\(목\)/);
  // 오늘까지, 앞날, 지난 회의 날짜, 오래전 일은 짚지 않는다.
  for (const text of ["12월 11일(금)까지", "12월 18일(금)까지", "12월 10일(목) 회의에서 정함", "2026년 3월 6일(금)까지 받은 신청"]) expect(note(text)).toBe("");
  expect(dateNotes({ message: "", texts: ["12월 10일(목)까지 신청, 12월 12일(토) 행사"], now })).toMatch(/주말에 .* 이미 지난 기한/);
});

describe("긴 기간의 처음과 끝은 주말이어도 되묻지 않는다(teacher22 tc-doc-merge)", () => {
  test("방학 기간은 넘어가고, 하루 행사와 짧은 기간은 짚는다", () => {
    const at = new Date("2026-12-28T03:00:00Z");
    const note = (text, message = "x") => weekendNote({ message, texts: [text], now: at });
    expect(note("| 겨울방학 | 2027년 1월 9일(토) ~ 2027년 2월 28일(일) |", "방학 1월 9일~2월 28일")).toBe("");
    expect(note("바자회: 2027년 1월 9일(토) 10:00 ~ 15:00")).toMatch(/1월 9일/);
    expect(note("캠프: 1월 9일(토) ~ 1월 11일(월)")).toMatch(/1월 9일/);
  });
});

describe("쓰기 카드에 싣는 주말 사실(계획 6단계, 예전 후처리 weekend-note)", () => {
  const plan = {
    summary: "개인 일정 「학부모 상담」 (2026년 12월 12일 (토) 15:00 ~ 16:00)을 추가합니다.",
    card: { fields: [], note: "" },
  };

  test("카드 요약과 표 아래 문단에 같이 적는다", () => {
    const out = withWeekendFact(plan, { message: "내일 오후 3시에 학부모 상담 일정 넣어 줘", now });
    expect(out.summary).toMatch(/주말에 잡힌 날짜가 있어요: 12월 12일\(토\)/);
    expect(out.card.note).toMatch(/12월 12일\(토\)/);
    expect(withWeekendFact(plan, { message: "토요일 3시 상담", now })).toBe(plan);
  });

  test("도구가 저장할 회차를 알려 주면 카드 글을 훑지 않는다", () => {
    const repeat = { summary: "개인 일정 「과학실 정리」 (2026년 12월 14일 (월) 16:00 ~ 16:30, 매주 월, 2027년 1월 31일 (일)까지)" };
    expect(withWeekendFact({ ...repeat, weekendDays: [] }, { message: "매주 월요일에 넣어 줘", now }).summary).toBe(repeat.summary);
    expect(withWeekendFact(repeat, { message: "매주 월요일에 넣어 줘", now }).summary).toMatch(/1월 31일\(일\)/);
  });

  test("읽기·오류·되돌리기 결과는 그대로 둔다", () => {
    for (const other of [{ ...plan, read: true }, { ...plan, error: "X" }, { ...plan, redo: true }, null]) {
      expect(withWeekendFact(other, { message: "내일", now })).toBe(other);
    }
  });
});

describe("행사에서 거꾸로 센 준비 일정(2026-12-27 teacher21 tc-doc-keep-values)", () => {
  const at = new Date("2026-12-28T01:00:00Z");
  const plan = (day, rows) => `- **일시**: ${day}, 출발 08:30\n\n| 시기 | 할 일 |\n|---|---|\n${rows.map((row) => `| ${row} | 준비 |`).join("\n")}`;
  const past = (content, title = "현장학습 준비 계획안") => pastPlanDays({ title, content, now: at });

  test("행사까지 남은 날보다 앞선 「N주 전」을 날짜와 함께 짚는다", () => {
    expect(past(plan("2027년 1월 14일(목)", ["**약 4주 전**", "약 3주 전", "약 2~3주 전", "약 1주 전", "3일 전", "전날"]))).toEqual(["약 4주 전(12월 17일(목))", "약 3주 전(12월 24일(목))"]);
  });

  test("목록 줄의 D-21도 본다(fix3253a)", () => {
    const content = "- **일시**: 2027년 1월 14일(목)\n\n1. **D-30 이상**: 체험 기관 섭외\n2. **D-21**: 가정통신문\n3. **D-14**: 버스 예약\n- 전날: 점검";
    expect(past(content)).toEqual(["D-30 이상(12월 15일(화))", "D-21(12월 24일(목))"]);
  });

  test("날짜가 충분히 멀거나 정해지지 않았거나 계획이 아니면 두지 않는다", () => {
    expect(past(plan("2027년 2월 25일(목)", ["4주 전", "1주 전"]))).toEqual([]);
    expect(past(plan("추후 안내", ["4주 전"]))).toEqual([]);
    expect(past(plan("2027년 1월 14일(목)", ["4주 전"]), "현장학습 안내문")).toEqual([]);
  });
});
