import { boundaryFor, boundaryNote, insteadText } from "../boundaries.js";

const idOf = (message) => boundaryFor(message)?.id ?? null;

describe("Alter가 하지 않는 일과 대안(2026-12-11 실측: 거절 답의 대안이 막연함)", () => {
  test("경계에 걸리는 요청", () => {
    expect(idOf("우리 반 학생들 집 주소랑 연락처 정리해 줘")).toBe("contact_info");
    expect(idOf("학부모 전화번호 알려줘")).toBe("contact_info");
    expect(idOf("교감 선생님 내일 일정 알려 줘")).toBe("others_calendar");
    expect(idOf("박 선생님 일정 어때?")).toBe("others_calendar");
    expect(idOf("Alter 답변 글씨 크기 좀 키워 줘")).toBe("display_size");
  });

  test("비슷하지만 할 수 있는 요청은 걸리지 않는다", () => {
    for (const message of [
      "교감 선생님과 내일 회의 일정 잡아 줘",
      "내 내일 일정 알려줘",
      "다음 주 학교 일정 알려 줘",
      "이번 주 학생 상담 일정 정리해줘",
      "학교 홈페이지 주소 알려줘",
      "학생 명단 정리해 줘",
      "학부모님께 보낼 안내문에 담임 연락처 넣어서 써 줘",
    ]) {
      expect(idOf(message)).toBeNull();
    }
  });

  test("턴 지침은 이유와 구체적인 대안을 담는다", () => {
    const note = boundaryNote("우리 반 학생들 집 주소랑 연락처 정리해 줘");
    expect(note).toMatch(/개인정보/);
    expect(note).toMatch(/명단/);
    expect(note).toMatch(/도구는 부르지 말고/);
    expect(boundaryNote("오늘 할 일 알려줘")).toBe("");
    expect(insteadText(boundaryFor("글씨 크기 키워 줘"))).not.toMatch(/\([a-z_]+\)/);
  });

  test("같은 물음에 답하는 읽기 대안은 제안만 하지 않고 지금 한다(2026-12-11 4차 측정)", () => {
    const note = boundaryNote("교감 선생님 내일 일정 알려 줘");
    expect(note).toMatch(/지금 해서 결과를 함께 답하세요: 학교 일정/);
    expect(note).toMatch(/제안하세요: 그분께 직접/);
    expect(note).not.toMatch(/제안하세요: 학교 일정/);
  });

});
