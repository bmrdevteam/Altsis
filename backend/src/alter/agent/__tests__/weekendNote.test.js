import { weekendNote } from "../outputCheck.js";
import { weekendDates } from "../../core/koDates.js";

// 2026-12-11(금) 한국 시간 낮
const now = new Date("2026-12-11T03:00:00Z");

describe("주말 날짜 짚기(2026-12-11 5차 측정)", () => {
  test("글 속 앞으로의 토·일요일만 적힌 차례대로 찾는다", () => {
    const text = "상담 기간: 12월 15일(화)~12월 19일(토)\n신청 기한: 12월 12일(토)까지\n지난 12월 6일(일) 회의";
    expect(weekendDates(text, now).map((d) => d.label)).toEqual(["12월 19일(토)", "12월 12일(토)"]);
    expect(weekendDates("2026년 12월 13일 (일) 08:00", now).map((d) => d.label)).toEqual(["12월 13일(일)"]);
    expect(weekendDates("12/14(월)", now)).toEqual([]);
  });

  test("초안의 주말 날짜를 답 끝 한 줄로 짚는다", () => {
    const draft = { kind: "document", content: "신청 기한: 12월 12일(토)까지\n상담: 12월 15일(화)~12월 19일(토)" };
    expect(weekendNote({ message: "상담 주간 안내 써 줘. 12월 15일부터 19일까지", answer: "초안을 만들었어요.", draft, now })).toBe(
      "주말에 잡힌 날짜가 있어요: 12월 12일(토), 12월 19일(토). 의도한 날짜인지 확인해 주세요."
    );
  });

  test("확인 카드의 날짜도 본다", () => {
    const confirmation = { summary: "개인 일정 「학부모 상담」 (2026년 12월 12일 (토) 15:00 ~ 16:00)을 추가합니다." };
    expect(weekendNote({ message: "내일 오후 3시에 학부모 상담 일정 넣어 줘", confirmation, now })).toMatch(/12월 12일\(토\)/);
  });

  test("주말을 말했거나 이미 짚었으면, 평일만 있으면 붙이지 않는다", () => {
    const confirmation = { summary: "2026년 12월 12일 (토) 15:00" };
    expect(weekendNote({ message: "토요일 오후 3시에 넣어 줘", confirmation, now })).toBe("");
    expect(weekendNote({ message: "내일 3시", answer: "내일은 토요일이에요.", confirmation, now })).toBe("");
    expect(weekendNote({ message: "주간 계획표", draft: { kind: "document", content: "주말 학습 계획 12/19(토)" }, now })).toBe("");
    expect(weekendNote({ message: "x", confirmation: { summary: "2026년 12월 14일 (월) 09:00" }, now })).toBe("");
  });

  test("요청이 가리킨 오늘이 주말이면 묻지 않는다(내일은 짚는다)", () => {
    const sat = new Date("2026-12-11T18:26:00Z"); // KST 12월 12일(토) 03:26
    const draft = { kind: "document", content: "# 협의회 회의록\n- **일시:** 2026년 12월 12일(토)\n- 다음 회의: 12월 18일(금)" };
    expect(weekendNote({ message: "오늘 2학년 협의회 메모야. 회의록으로 정리해 줘", draft, now: sat })).toBe("");
    const confirmation = { summary: "2026년 12월 13일 (일) 15:00" };
    expect(weekendNote({ message: "내일 오후 3시에 상담 넣어 줘", confirmation, now: sat })).toMatch(/12월 13일\(일\)/);
  });
});
