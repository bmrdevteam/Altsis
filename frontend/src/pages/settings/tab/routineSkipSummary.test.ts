import i18n from "i18n";
import { SKIP_SENTENCES, shownRoutineSummary } from "./routineSkipSummary";

describe("예약을 건너뛴 까닭", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 저장된 글 그대로, ko 사전도 같은 글자", () => {
    for (const sentence of SKIP_SENTENCES) expect(shownRoutineSummary(sentence)).toBe(sentence);
    expect(i18n.t("settings:routine.skip.aiOff")).toBe("AI가 꺼져 있어 건너뛰었습니다.");
    expect(i18n.t("settings:routine.skip.conditions")).toBe("실행 조건이 맞지 않아 건너뛰었습니다.");
    expect(shownRoutineSummary(undefined)).toBe("");
  });

  test("영어 화면은 고정 문장만 사전의 글로, 그 밖은 그대로", async () => {
    await i18n.changeLanguage("en");
    for (const sentence of SKIP_SENTENCES) expect(shownRoutineSummary(sentence)).not.toMatch(/[가-힣]/);
    expect(shownRoutineSummary("AI가 꺼져 있어 건너뛰었습니다.")).toBe("Skipped because AI is turned off.");
    expect(shownRoutineSummary("오늘 낼 과제 2건을 정리했습니다.")).toBe("오늘 낼 과제 2건을 정리했습니다.");
  });
});
