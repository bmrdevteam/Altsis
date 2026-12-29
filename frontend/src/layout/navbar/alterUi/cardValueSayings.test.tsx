import i18n from "i18n";
import { confirmSummary, confirmValue } from "./confirmLabels";
import { sayText } from "./say";

/**
 * 확인 카드의 시스템 값(반복·알림·리마인더 구분)과 채점 카드의 학생별·문항별 줄(서버 core/sayingCards.js의 say.value.*·say.grade.*·say.grading.*).
 * 한국어 화면은 서버 글 그대로이고, 영어 화면은 값의 종류로 그린다. 사용자 자료(이름·코멘트·루브릭 이름)는 그대로 끼운다.
 */
const HANGUL = /\p{Script=Hangul}/u;
const repeat = { key: "say.value.repeatWeekly", params: { daysSays: "read.weekday.mon,read.weekday.wed", dayTo: "2099-06-30" } };
const when = { key: "say.value.timeRange", params: { at: "2099-04-01T01:00:00.000Z", until: "2099-04-01T02:00:00.000Z" } };

describe("카드의 시스템 값과 채점 줄", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 서버 글 그대로다", () => {
    expect(confirmValue("매주 월·수, 2099년 6월 30일 (화)까지", repeat)).toBe("매주 월·수, 2099년 6월 30일 (화)까지");
    expect(confirmValue("리마인더 30분 전", { key: "say.value.remind30", params: {} })).toBe("리마인더 30분 전");
  });

  test("영어 화면: 반복·알림·리마인더 구분 값", async () => {
    await i18n.changeLanguage("en");
    expect(confirmValue("매주 월·수, 2099년 6월 30일 (화)까지", repeat)).toBe("Weekly on Mon, Wed, until Tue, Jun 30, 2099");
    const both = confirmValue("…, 매주 월·수, …까지", { parts: [when, repeat] });
    expect(both).toMatch(/Weekly on Mon, Wed, until Tue, Jun 30, 2099$/);
    expect(HANGUL.test(both)).toBe(false);
    expect(confirmValue("리마인더 30분 전", { key: "say.value.remind30", params: {} })).toBe("Reminder 30 minutes before");
    expect(confirmValue("일정 시작 알림(시작 시각), 리마인더 1시간 전", { parts: [{ key: "say.value.alertStart", params: {} }, { key: "say.value.remind60", params: {} }] })).toBe("Notify at start (start time) Reminder 1 hour before");
    expect(confirmValue("리마인더 지우기", { key: "say.value.reminderDelete", params: {} })).toBe("Delete reminder");
    // 일부만 옮긴 값은 원문 그대로 둔다(값은 일부만 그리면 뜻이 달라진다)
    expect(confirmValue("매주 월, 메모", { parts: [repeat], more: true })).toBe("매주 월, 메모");
  });

  test("영어 화면: 채점 초안 카드의 학생별 줄이 줄마다 그려지고 원문을 펼치지 않는다", async () => {
    await i18n.changeLanguage("en");
    const say = { parts: [
      { key: "say.summary.gradeDraft", params: { board: "2학년 과학", title: "광합성 탐구 보고서", n: 1 } },
      { key: "say.grade.student", params: { name: "엄다은" } },
      { key: "say.grade.score", params: { no: 1, score: 9, max: 10 } },
      { key: "say.grade.level", params: { no: 2, rubric: "논리", level: "중", points: 3 } },
      { key: "say.grade.comment", params: { text: "근거 한 가지 더" } },
    ] };
    const parts = confirmSummary("「2학년 과학」 보드의 … 채점합니다", say);
    expect(parts.original).toBeUndefined();
    expect(parts.text).toContain("\n— 엄다은: Q1 9/10 pts Q2 논리: 중 (3 pts) (comment: \"근거 한 가지 더\")");
    expect(sayText({ key: "say.grading.answer", params: { no: 1, q: "세포 소기관은?", answer: "엽록체", points: 1 } })).toBe("\nQ1 “세포 소기관은?”: answer 엽록체, 1 pts");
  });
});
