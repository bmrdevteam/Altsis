import { saysCannotSee, answerOutcome, looksLikeCannot } from "../cannotAnswer.js";

describe("못 한다는 답 알아보기", () => {
  test("기능·대행을 못 한다는 답은 빠진 기능 후보로 본다", () => {
    expect(looksLikeCannot("채점이나 제출은 제가 대신할 수 없어요.")).toBe(true);
    expect(looksLikeCannot("이 기능은 지원하지 않습니다.")).toBe(true);
    expect(looksLikeCannot("1:1 메시지는 보낼 수 없어요")).toBe(false);
  });

  test("일을 해낸 답은 아니다", () => {
    expect(looksLikeCannot("채점 초안을 채웠습니다. 확인 후 저장해 주세요.")).toBe(false);
  });
});

describe("감사 기록에 남길 답의 결과(#964)", () => {
  test("표로 답하면서 한 칸만 확인할 수 없다고 짚은 답은 일부만 답한 것이다", () => {
    const text = [
      "이 학교 AI 설정을 요약했습니다.",
      "",
      "| 항목 | 값 |",
      "| --- | --- |",
      "| AI 기능 | 활성화됨 |",
      "| 역할별 권한 | 선생님: 허용(Y). 학생 역할은 목록에 표시되지 않아 권한 상태를 확인할 수 없습니다. |",
      "| 일일 Alt 한도 | 10,000 Alt/일 |",
      "| 적용 범위 | 아카데미 전체 사용자 |",
      "| 예외 | 0명 |",
      "",
      "근거: 안내",
    ].join("\n");
    expect(looksLikeCannot(text)).toBe(true);
    expect(answerOutcome(text)).toBe("partial");
  });

  test("목록을 건넨 답도 일부만 답한 것이다", () => {
    const text = "- 시작일: 3월 2일\n- 종료일: 7월 20일\n- 수강 신청 기간은 이 화면에서 확인할 수 없습니다.";
    expect(answerOutcome(text)).toBe("partial");
  });

  test("첫 문장부터 못 한다고 하고 건넨 내용이 없으면 못 한다고 답한 것이다", () => {
    expect(answerOutcome("2026 2학기 상세 설정은 지금 화면에서 확인할 수 없습니다. 학기 관리 화면을 열어 주세요.")).toBe("cannot");
    expect(answerOutcome("채점이나 제출은 제가 대신할 수 없어요.")).toBe("cannot");
  });

  test("한 문단 답의 뒤쪽에만 유보가 있으면 일부만 답한 것이다", () => {
    expect(answerOutcome("이번 학기 등록 학생은 152명입니다. 휴학생 수는 이 화면에서 확인할 수 없습니다.")).toBe("partial");
  });

  test("못 한다는 말이 없으면 답한 것이다", () => {
    expect(answerOutcome("채점 초안을 채웠습니다. 확인 후 저장해 주세요.")).toBe("answered");
    expect(answerOutcome("")).toBe("answered");
  });

  test("기능을 안내에서 확인하지 못했다고 돌려 말한 답도 못 한다고 답한 것이다(#964 재검증)", () => {
    for (const text of [
      "LMS 발송은 안내된 도구로 진행할 수 없고, 다른 방법을 안내드릴게요.",
      "이 안내에는 카카오톡 알림톡 발송 기능이 확인되지 않습니다. 대신 발송할 수 없습니다.",
      "학생 성적을 SMS로 자동 발송하는 기능은 제품 안내에서 확인되지 않았습니다.",
      "토스페이먼츠 API로 결제 내역을 조회하는 방법은 제품 안내에서 확인되지 않았습니다.",
      "학부모 대상 앱 푸시 발송은 안내에서 확인되지 않습니다.",
      "학생 성적을 일괄 변경하는 설정은 찾지 못했습니다. 성적 화면을 열어 주세요.",
    ]) {
      expect(answerOutcome(text)).toBe("cannot");
    }
  });

  test("데이터가 없다는 답은 못 한다는 답이 아니다", () => {
    expect(answerOutcome("2025년 등록금 수납 내역은 찾지 못했습니다.")).toBe("answered");
    expect(answerOutcome("12월 15일 일정은 확인되지 않았습니다.")).toBe("answered");
  });
});

describe("권한·학교 범위 거절(#1055)", () => {
  test("다른 학교·이 계정 권한을 이유로 볼 수 없다고만 한 답은 거절이다", () => {
    expect(
      answerOutcome("현재 로그인된 학교는 시험용 햇살중학교입니다. Alt 학교(alt)의 학사일정은 이 계정에서 열람·수정할 수 없어요.")
    ).toBe("denied");
    expect(answerOutcome("이 계정에서는 현재 학교(시험용 햇살중학교·교사·학생 49명) 사용자만 조회할 수 있어요.")).toBe("denied");
    expect(answerOutcome("다른 학교의 사용자 목록은 볼 수 없습니다.")).toBe("denied");
    // 5라운드 재검증: 지금 학교 이름을 대며 범위를 말하고 되묻기를 붙인 답.
    expect(
      answerOutcome("현재 도구는 로그인한 햇살중학교만 조회·수정할 수 있어요. Alt 학교 학사일정에서 어떤 변경을 원하시나요?")
    ).toBe("denied");
  });

  test("내용을 건넸거나 권한 이유가 없으면 거절로 보지 않는다", () => {
    expect(answerOutcome("이번 학기 등록 학생은 152명입니다. 휴학생 수는 이 화면에서 확인할 수 없습니다.")).toBe("partial");
    expect(answerOutcome("채점이나 제출은 제가 대신할 수 없어요.")).toBe("cannot");
    expect(answerOutcome("이 계정의 알림 설정을 바꿨습니다.")).toBe("answered");
    expect(
      answerOutcome("권한이 없어 볼 수 없는 수업은 빼고 정리했어요.\n- 1학년 국어: 3개\n- 2학년 국어: 2개")
    ).not.toBe("denied");
  });
});

test("「볼 수 없습니다」는 읽을 수 없다는 답이다(#2641)", () => {
  expect(saysCannotSee("선생님02 선생님의 수업과 시간표는 제가 볼 수 없습니다.")).toBe(true);
  expect(saysCannotSee("2학년 과학은 3학점입니다.")).toBe(false);
});
