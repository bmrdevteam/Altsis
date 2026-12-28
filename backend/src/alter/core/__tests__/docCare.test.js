const { blankSections, withLaterInPlace, withoutInlineAnswers, withoutLookupTalk, withoutOwnTitle } = require("../docCare.js");
const { unitSumsNote, wrongUnitSums } = require("../unitSums.js");
const { weekdaySpanNote } = require("../weekdaySpan.js");
const { personalLetterNote } = require("../answerCare.js");

describe("문서 손질", () => {
  const quiz = "## 확인 문제\n\n**1. 누가 했나요?**\n- 보기: 가, 나\n- 정답: 가\n\n**2. 언제인가요?**\n- **정답:** 1884년\n\n## 확인 문제 정답 (교사용)\n\n1. 가\n2. 1884년";
  it("교사용 정답이 끝에 있으면 문제 밑 정답을 뺀다", () => {
    const out = withoutInlineAnswers(quiz);
    expect(out).toContain("- 보기: 가, 나");
    expect(out).not.toContain("정답: 가");
    expect(out).not.toContain("**정답:** 1884년");
    expect(out).toMatch(/교사용\)\n\n1\. 가\n2\. 1884년$/);
  });
  const only = quiz.split("## 확인 문제 정답")[0];
  it("끝에 정답이 없으면 문제 밑 정답을 모아 끝의 교사용 자리로 옮긴다", () => {
    expect(withoutInlineAnswers(only)).toBe("## 확인 문제\n\n**1. 누가 했나요?**\n- 보기: 가, 나\n\n**2. 언제인가요?**\n\n## 정답 (교사용)\n\n1. 가\n2. 1884년");
    expect(withoutInlineAnswers("1. 어느 나라인가요?\n   (정답: 일본)\n2. 까닭은?\n   - 정답 예: 군대가 왔기 때문")).toContain("1. 일본\n2. 군대가 왔기 때문");
  });
  it("수업안·채점 기준이거나 번호로 짝을 못 지으면 옮기지 않는다", () => {
    for (const text of [`## 1차시\n${only}`, `${only}\n- 채점 기준: 5점`, "정답: 가\n정답: 나", "1. 가?\n정답: 가"]) expect(withoutInlineAnswers(text)).toBe(text);
  });
  it("끝의 정답이 모자라면 그대로 둔다", () => {
    expect(withoutInlineAnswers(`${only}## 정답 (교사용)\n\n위 참고`)).toBe(`${only}## 정답 (교사용)\n\n위 참고`);
  });
  it("찾아본 사정만 빼고 나머지 문장은 남긴다", () => {
    expect(withoutLookupTalk("6. 공식 기준이 있으면 먼저 따릅니다. 이번 자료에서는 관련 학교 지침을 찾지 못했습니다.")).toBe("6. 공식 기준이 있으면 먼저 따릅니다.");
    expect(withoutLookupTalk("**작성 근거:** 교사 관찰 (학교 기록에는 해당 학생 정보가 확인되지 않아, 관찰을 기준으로 함)")).toBe("**작성 근거:** 교사 관찰");
    expect(withoutLookupTalk("가\n- 학교 자료에서 처리 기준을 찾지 못했습니다.\n나")).toBe("가\n나");
  });
  it("학생에게 하는 지도와 사용자가 적어 준 말은 둔다", () => {
    for (const line of ["- 확인되지 않은 수치는 쓰지 않습니다.", "| 자료에서 | 찾지 못함 |"]) expect(withoutLookupTalk(line)).toBe(line);
    const said = "자료에서 답을 찾지 못하면 손을 듭니다.";
    expect(withoutLookupTalk(said, said)).toBe(said);
  });
  it("항목 전체가 빈 것만 찾는다", () => {
    expect(blankSections("## 5. 경과\n- 들음\n\n## 6. 향후 조치\n- (추후 작성)\n\n## 확인\n- 작성자: ____")).toEqual(["6. 향후 조치"]);
    expect(blankSections("## 문의\n- 연락처: (추후 안내)")).toEqual([]);
  });
  it("앞으로의 조치는 이름표를 달거나 작성자 줄이 뒤에 있어도 빈 것으로 본다", () => {
    expect(blankSections("## 4. 향후 조치\n\n(추후 기재)\n\n---\n작성자: 나린 교사")).toEqual(["4. 향후 조치"]);
    expect(blankSections("## 3. 이후\n- 한 일: 얼음찜질\n- 재발 방지 계획: (추후 안내)")).toEqual(["재발 방지 계획"]);
    expect(blankSections("## 4. 향후 조치\n- 회복 경과: (추후 안내)\n- 활동 제한 여부: (추후 안내)")).toEqual(["4. 향후 조치"]);
    expect(blankSections("## 5. 향후 조치\n\n- (추후 안내: 세부 조치 계획 기재 필요)")).toEqual(["5. 향후 조치"]);
    expect(blankSections("| 재발 방지 대책 | (추후 안내) |")).toEqual(["재발 방지 대책"]);
    expect(blankSections("## 4. 향후 조치\n- (제안) 준비 운동을 늘림\n- 면담 날짜: (추후 안내)")).toEqual([]);
  });
});

describe("배치표 줄 합계", () => {
  const table = (rows) => `| 차량 | 탑승 학생 | 인솔 교사 | 합계 |\n|---|---|---|---|\n${rows.join("\n")}`;
  const right = "| 1호차 | 1반 27명, 3반 9명 | 1반 2명 | 38명 |";
  it("더한 값이 다른 줄을 찾는다", () => {
    const wrong = wrongUnitSums(table([right, "| 2호차 | 3반 19명, 2반 8명 | 3반 2명 | 38명 |", "| 3호차 | 2반 18명, 4반 25명 | 2반 2명, 4반 2명 | 38명 |"]));
    expect(wrong.map((one) => one.sum)).toEqual([29, 47]);
    expect(unitSumsNote(wrong)).toContain("2호차");
  });
  it("맞는 표와 더하는 표가 아닌 것은 둔다", () => {
    expect(wrongUnitSums(table([right]))).toEqual([]);
    expect(wrongUnitSums("| 반 | 정원 | 신청 | 합계 |\n|---|---|---|---|\n| 1반 | 30명 | 20명 | 20명 |\n| 2반 | 30명 | 25명 | 25명 |")).toEqual([]);
  });
});

describe("되풀이되는 요일", () => {
  const now = new Date("2026-12-28T03:00:00Z");
  it("기간의 날을 세고 따로 말한 날을 뺀 수를 준다", () => {
    const note = weekdaySpanNote("2027년 3월 8일부터 4월 16일까지 매주 월·수·금 수학 수업이 있어. 3월 19일은 학교 행사, 4월 5일은 재량휴업일이라 못 해.", now);
    expect(note).toContain("모두 18번");
    expect(note).toContain("16번 남습니다");
    expect(note).toContain("4월 16일(금)");
  });
  it("기간이나 요일이 없으면 말하지 않는다", () => {
    expect(weekdaySpanNote("매주 월요일 회의 잡아 줘", now)).toBe("");
    expect(weekdaySpanNote("3월 8일부터 4월 16일까지 매주 회의", now)).toBe("");
  });
});

it("한 사람에게 보낼 글에만 보내는 이를 알린다", () => {
  expect(personalLetterNote("가온이 어머니께 보낼 글로 써 줘")).toContain("학교장");
  expect(personalLetterNote("가정통신문 써 줘")).toBe("");
});

describe("「(추후 안내)」는 나중에 알려 줄 값에만", () => {
  it("다 쓴 문장 끝에서는 뺀다", () => {
    expect(withLaterInPlace("경위서", "1. 보고: 관련 부서에 보고함. (추후 안내)")).toBe("1. 보고: 관련 부서에 보고함.");
    expect(withLaterInPlace("업무 계획", "1. (추후 입력)")).toBe("1. (추후 입력)");
    expect(withLaterInPlace("안내문", "- 인솔 교사 (추후 배정)")).toBe("- 인솔 교사 (추후 배정)");
  });
  it("끝난 회의의 일시는 적을 자리로, 다음 회의는 그대로", () => {
    const text = "**일시:** (추후 안내)\n| 장소 | (추후 안내) |\n\n## 다음 회의\n- **일시:** (추후 안내)";
    expect(withLaterInPlace("3월 회의록", text)).toBe("**일시:** (기입 필요)\n| 장소 | (기입 필요) |\n\n## 다음 회의\n- **일시:** (추후 안내)");
    expect(withLaterInPlace("학부모 안내문", text)).toBe(text);
  });
  it("시험지의 시험 시간은 적을 자리", () => {
    expect(withLaterInPlace("중3 사회 지필평가 문항", "- 시험 시간: (추후 안내)")).toBe("- 시험 시간: (기입 필요)");
    expect(withLaterInPlace("현장체험학습 안내", "- 집합 시간: (추후 안내)")).toBe("- 집합 시간: (추후 안내)");
  });
  it("결재 칸은 어느 문서든 적을 자리", () => {
    expect(withLaterInPlace("구매 요청서", "- 결재: (추후 안내)\n- 장소: (추후 안내)")).toBe("- 결재: (기입 필요)\n- 장소: (추후 안내)");
    expect(blankSections(withLaterInPlace("경위서", "- 향후 조치: (추후 안내)"))).toEqual(["향후 조치"]);
  });
  it("자기를 선생님이라 적지 않는다", () => {
    expect(withoutOwnTitle("**작성자:** 가온 선생님\n가온 선생님 드림\n가온 선생님께 드립니다", "가온")).toBe("**작성자:** 가온\n가온 드림\n가온 선생님께 드립니다");
    expect(withoutOwnTitle("나린 선생님 드림", "")).toBe("나린 선생님 드림");
  });
});

test("끝날 없이 시작일·요일·차시만 말한 수업도 날짜를 코드로 편다(ch-15a)", () => {
  const now = new Date("2026-12-29T01:00:00Z");
  const note = weekdaySpanNote("시간표가 바뀌어서 월·금 수업이 됐어. 2027년 3월 29일부터 다시 잡고 7차시로 줄여 줘. 5일은 여전히 쉬어.", now);
  expect(note).toContain("4월 2일(금), 4월 5일(월), 4월 9일(금)");
  expect(note).toContain("7번");
  for (const said of ["3월 29일부터 7차시로 짜 줘", "월·금 수업이야. 7차시로 줄여 줘", "3월 29일부터 월·금에 청소해"]) expect(weekdaySpanNote(said, now)).toBe("");
});
