import { runningText, safeStepLine, stepText, withoutToolNames } from "../stepText.js";

describe("stepText (2026-12-11 측정: 생각 과정에 내부 문구 노출 7문항)", () => {
  test("display가 있으면 그것을 쓴다", () => {
    expect(stepText({ display: "「회의록」 300자 작성", summary: "사용자는 미리보기를 봅니다." })).toBe("「회의록」 300자 작성");
  });

  test("짧은 사람 말 summary는 첫 문장만 쓴다", () => {
    expect(stepText({ summary: "결재 대기 없음" })).toBe("결재 대기 없음");
    expect(stepText({ summary: "멘토 수업 6개. 수업을 하나 고르면 학생별로 봅니다." })).toBe("멘토 수업 6개");
    expect(stepText({ summary: "수업 6개" })).toBe("수업 6개");
  });

  test("설정 키·표 원문·설정 목록·모델용 지시는 비운다", () => {
    expect(stepText({ summary: "season.enrollment.teacher(수강신청 권한(교사)) 지금: 닫힘" })).toBe("");
    expect(stepText({ summary: "| 학년 | 인원 |\n|---|---|\n| 1 | 50 |" })).toBe("");
    expect(
      stepText({ summary: "맞는 설정을 찾지 못했습니다. Alter가 바꿀 수 있는 설정: 일정 주간 보기 표시 요일, 알림, …" })
    ).toBe("맞는 설정을 찾지 못했습니다");
    expect(stepText({ summary: "사용자에게 선택지 카드를 보였습니다. 답을 기다립니다." })).toBe("");
    expect(stepText({ summary: "get_my_courses로 다시 조회하세요" })).toBe("");
    expect(safeStepLine("가".repeat(61))).toBe("");
  });

  test("못 한 결과: 읽기는 찾지 못함·읽지 못함, 쓰기는 하지 않음(2026-12-12 실측 '제출 현황: 하지 않음')", () => {
    const read = { readOnly: true, kind: "read" };
    expect(stepText({ error: "양식을 찾을 수 없습니다." }, read)).toBe("찾지 못함");
    expect(stepText({ error: "x", code: "NOT_FOUND" }, read)).toBe("찾지 못함");
    expect(stepText({ error: "제출 현황을 불러오지 못했습니다." }, read)).toBe("읽지 못함");
    expect(stepText({ error: "양식을 찾을 수 없습니다." }, { readOnly: false })).toBe("하지 않음");
    expect(stepText({ error: "NOT_ASKED" })).toBe("하지 않음");
    // 만들어 건네는 도구는 저장하지 않을 뿐 읽는 일이 아니다(59묶음 「문서 작성: 읽지 못함」)
    const maker = { readOnly: true, makes: "문서", label: "문서 작성" };
    expect(stepText({ error: "본문이 비었습니다." }, maker)).toBe("하지 않음");
    expect(stepText({ error: "빠진 곳", redo: true }, maker)).toBe("다시 쓰는 중");
    expect(runningText(maker)).toBe("문서 작성 준비 중");
  });

  test("결과가 없거나 이상하면 빈 문구", () => {
    expect(stepText(null)).toBe("");
    expect(stepText({})).toBe("");
    expect(stepText({ summary: 3 })).toBe("");
  });

  test("실행 중 문구: 도구가 정한 문구, 읽기는 확인, 그 밖은 준비", () => {
    expect(runningText({ label: "되묻기", readOnly: true, activity: "고를 보기를 준비하는 중" })).toBe(
      "고를 보기를 준비하는 중"
    );
    expect(runningText({ label: "내 수업", readOnly: true, kind: "read" })).toBe("내 수업 확인 중");
    expect(runningText({ label: "문서 작성", readOnly: false })).toBe("문서 작성 준비 중");
    expect(runningText(null)).toBe("요청 준비 중");
  });

  test("마크다운 제목·목록은 단계에 보이지 않는다(2026-12-11 실측: '## 현재 화면')", () => {
    expect(safeStepLine("## 현재 화면")).toBe("");
    expect(safeStepLine("- 수업: 문학")).toBe("");
    expect(safeStepLine("**3건** 남음")).toBe("");
    expect(safeStepLine("학교 일정 5건")).toBe("학교 일정 5건");
  });

  test("저장 뒤 글에서 도구 이름이 든 문장만 뺀다(2026-12-12 실측: 'grade_responses로 채점합니다')", () => {
    expect(withoutToolNames("「퀴즈」를 평가 활동으로 정했습니다(만점 20점). 학생 답은 grade_responses로 채점합니다.")).toBe(
      "「퀴즈」를 평가 활동으로 정했습니다(만점 20점)."
    );
    expect(withoutToolNames("1. 「a」 저장\n2. 「b」 저장")).toBe("1. 「a」 저장\n2. 「b」 저장");
    expect(withoutToolNames("")).toBe("");
  });
});

describe("확인 카드를 띄운 단계(#1238)", () => {
  test("카드를 누르기 전에는 완료라고 쓰지 않는다", () => {
    expect(stepText({ confirmation: { title: "양식 보관" }, summary: "「시간표」를 보관했습니다." })).toBe("확인 카드 준비");
    expect(stepText({ confirmation: { title: "x" }, error: "권한이 없습니다." }, { readOnly: false })).toBe("하지 않음");
  });
});

describe("쓰기 도구가 카드 없이 돌아온 단계(#1238 24라운드)", () => {
  test("보여 줄 말이 없으면 「완료」 대신 확인함으로 쓴다", () => {
    expect(stepText({ read: true, summary: "" }, { readOnly: false })).toBe("확인함");
    expect(stepText({ summary: "| 항목 | 칸 |\n|---|---|" }, { readOnly: false })).toBe("확인함");
    expect(stepText({ summary: "" }, { readOnly: true })).toBe("");
  });
});
