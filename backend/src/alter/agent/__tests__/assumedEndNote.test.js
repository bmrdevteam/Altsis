import { assumedEndNote } from "../outputCheck.js";

const card = { summary: "개인 일정 「학부모 상담」 (2026년 12월 12일 (토) 15:00 ~ 16:00)을 추가합니다." };

describe("말하지 않은 끝 시각(2026-12-11 9차: 학부모 상담이 말없이 15:00~16:00)", () => {
  test("끝 시각을 말하지 않았으면 잡은 길이를 짚는다", () => {
    expect(assumedEndNote({ message: "내일 오후 3시에 학부모 상담 일정 넣어 줘", answer: "확인 카드가 준비됐어요.", confirmation: card })).toBe(
      "끝 시각은 말씀하지 않으셔서 1시간(16:00까지)으로 잡았어요. 다르면 끝 시각을 알려 주세요."
    );
  });

  test("끝 시각·길이를 말했거나, 답이 이미 짚었거나, 종일·알림이면 붙이지 않는다", () => {
    for (const message of ["내일 3시부터 4시까지 상담", "내일 3~4시 상담", "내일 3시에 1시간 상담", "내일 3시 30분 동안 상담"]) {
      expect(assumedEndNote({ message, confirmation: card })).toBe("");
    }
    expect(assumedEndNote({ message: "내일 3시 상담", answer: "끝 시각은 1시간 뒤로 잡았어요.", confirmation: card })).toBe("");
    expect(assumedEndNote({ message: "내일 상담", confirmation: { summary: "개인 일정 「상담」 (2026년 12월 12일 (토) 종일)을 추가합니다." } })).toBe("");
    expect(assumedEndNote({ message: "모레 8시 알림", confirmation: { summary: "2026년 12월 13일 (일) 08:00 리마인더를 추가합니다." } })).toBe("");
  });

  test("30분 전 알림 같은 말은 길이가 아니다", () => {
    expect(assumedEndNote({ message: "내일 3시 상담, 10분 전에 알려 줘", confirmation: card })).toMatch(/1시간/);
  });
});
