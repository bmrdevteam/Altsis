import { docNote, docSpec, withSelfName } from "../docContracts.js";
import { issueDateLabel } from "../koDates.js";

// 2026-12-12(토) 01시 KST
const SAT = new Date("2026-12-11T16:00:00Z");
const WED = new Date("2026-12-09T01:00:00Z");
const TRIP = "12월 21일(월)에 2학년 생태 체험학습(국립생태원) 가는 가정통신문 써 줘. 오전 9시 학교 출발, 오후 4시 도착 예정이고 점심은 도시락 지참이야";

describe("행사 가정통신문", () => {
  test("발행일은 쓰는 날 그대로(주말이어도 옮기지 않음, #728)", () => {
    expect(issueDateLabel(SAT)).toBe("2026년 12월 12일(토)");
    expect(issueDateLabel(WED)).toBe("2026년 12월 9일(수)");
  });

  test("쓰기 전 노트가 행사 항목과 발행일을 알린다", () => {
    const note = docNote(TRIP, SAT);
    expect(note).toMatch(/준비물·복장/);
    expect(note).toMatch(/안전·유의 사항/);
    expect(note).toMatch(/하루 일정 순서/);
    expect(note).toMatch(/발행일은 2026년 12월 12일\(토\)/);
    expect(note).toMatch(/지어내지 않습니다/);
  });

  test("행사가 아닌 가정통신문에는 행사 항목을 요구하지 않는다", () => {
    const note = docNote("겨울방학 생활 안내 가정통신문 써 줘", SAT);
    expect(note).not.toMatch(/준비물·복장/);
    expect(note).toMatch(/발행일은/);
  });

  test("얇은 초안은 빠진 항목이 잡히고 갖춘 초안은 통과한다", () => {
    const thin = "12월 21일(월) 국립생태원으로 생태 체험학습을 갑니다. 오전 9시 출발, 오후 4시 도착 예정입니다. 세부 준비 사항은 추후 안내하겠습니다.";
    expect(docSpec({ title: "생태 체험학습 안내", request: TRIP, content: thin }).missing).toEqual(
      expect.arrayContaining(["장소와 대상", expect.stringContaining("준비물·복장"), "안전·유의 사항"])
    );
    const full = [
      "발행일: 2026년 12월 14일(월)",
      "- 장소: 국립생태원 / 대상: 2학년 전체",
      "- 일정: 09:00 학교 출발 → 오전 전시관 관람 → 점심(도시락) → 오후 체험 활동 → 16:00 학교 도착 예정",
      "- 준비물: 도시락, 물, 편한 운동화",
      "- 안전: 인솔 교사 지시에 따릅니다.",
    ].join("\n");
    expect(docSpec({ title: "생태 체험학습 안내", request: TRIP, content: full }).missing).toEqual([]);
  });
});

describe("문서 꼴로 옮기는 말", () => {
  it("메모를 회의록으로 정리해 달라는 말도 회의록 계약을 받는다", () => {
    expect(docNote("아래 메모 회의록으로 정리해 줘")).toContain("회의록");
  });
});

describe("기록 문서", () => {
  it("회의록 요청은 메모의 맡은 일을 빼지 않는다는 기준을 받는다", () => {
    expect(docNote("아래 메모 회의록으로 정리해 줘")).toContain("맡은 사람이 있는 일은 모두 할 일 표");
    expect(docNote("가정통신문 써 줘")).not.toContain("할 일 표");
  });
});

describe("회의록 일시(2026-12-12 실측: '오늘 협의회 메모'에서 일시 줄이 빠짐)", () => {
  const { withMeetingDate } = require("../docContracts.js");
  const sat = new Date("2026-12-11T17:40:00Z");
  const request = "오늘 2학년 협의회 메모야. 회의록으로 정리해 줘. 참석 나, 선생님01 / 기말 성적 입력은 다음주 수요일까지";
  test("요청이 말한 회의 날로 일시 줄을 참석자 앞에 넣는다", () => {
    const text = "# 2학년 협의회 회의록\n- **참석자:** 나, 선생님01\n## 결정";
    expect(withMeetingDate({ text, title: "2학년 협의회 회의록", request, now: sat })).toBe(
      "# 2학년 협의회 회의록\n- **일시:** 2026년 12월 12일(토)\n- **참석자:** 나, 선생님01\n## 결정"
    );
  });
  test("일시 값이 '정보 없음'이거나 비었으면 회의 날로 채운다", () => {
    const text = "# 회의록\n- **일시:** 정보 없음\n- **장소:** 정보 없음";
    expect(withMeetingDate({ text, title: "회의록", request, now: sat })).toBe(
      "# 회의록\n- **일시:** 2026년 12월 12일(토)\n- **장소:** 정보 없음"
    );
  });
  test("회의록 안내에 요청의 '오늘'로 정한 회의 날을 준다", () => {
    expect(docNote(request, sat)).toContain("회의 일시는 2026년 12월 12일(토)입니다(요청의 '오늘').");
  });
  test("일시가 있거나, 회의 날을 말하지 않았거나, 기록이 아니면 그대로", () => {
    const has = "# 회의록\n- **일시:** 2026년 12월 9일(수)\n- **참석자:** 나";
    expect(withMeetingDate({ text: has, title: "회의록", request, now: sat })).toBe(has);
    const none = "# 회의록\n- **참석자:** 나";
    expect(withMeetingDate({ text: none, title: "회의록", request: "협의회 메모 정리해 줘. 다음주 수요일까지 입력", now: sat })).toBe(none);
    expect(withMeetingDate({ text: none, title: "가정통신문", request, now: sat })).toBe(none);
  });
});

describe("withSelfName", () => {
  const request = "오늘 협의회 메모야. 회의록으로 정리해 줘. 참석 나, 선생님01 / 미제출 학생은 내가 개별 연락";
  const text = [
    "# 2학년 협의회 회의록",
    "- **참석자:** 나, 선생님01, 선생님02",
    "- 생태계 보고서 미제출 학생에게 내가 개별 연락하기로 함.",
    "",
    "| 할 일 | 담당 | 기한 |",
    "| --- | --- | --- |",
    "| 버스 예약 | 선생님01 | 미정 |",
    "| 개별 연락 | 나 | 미정 |",
  ].join("\n");

  test("참석 줄·담당 칸·'내가' 문장에 사용자 이름을 넣는다", () => {
    const out = withSelfName({ text, title: "2학년 협의회 회의록", request, name: "조은길" });
    expect(out).toContain("- **참석자:** 조은길, 선생님01, 선생님02");
    expect(out).toContain("조은길 선생님이 개별 연락하기로 함");
    expect(out).toContain("| 개별 연락 | 조은길 | 미정 |");
    expect(out).toContain("| 버스 예약 | 선생님01 | 미정 |");
  });

  test("기록이 아니거나 이름이 없거나 요청에 '나'가 없으면 그대로", () => {
    expect(withSelfName({ text, title: "가정통신문", request, name: "조은길" })).toBe(text);
    expect(withSelfName({ text, title: "협의회 회의록", request, name: "" })).toBe(text);
    expect(withSelfName({ text, title: "협의회 회의록", request: "협의회 회의록 정리해 줘", name: "조은길" })).toBe(text);
  });
});
