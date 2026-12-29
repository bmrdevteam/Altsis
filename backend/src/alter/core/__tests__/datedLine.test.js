import { anchorEnglishRelativeDates } from "../enDates.js";
import { anchorRelativeDates } from "../koDates.js";
import { onDatedLine } from "../datedLine.js";

const now = new Date("2026-12-26T03:00:00Z");
const anchor = (text) => anchorRelativeDates(text, { now, dayWords: true }).text;

describe("날짜 적힌 기록 줄의 내일·오늘(#2885)", () => {
  test("줄의 날짜를 기준으로 한 말이라 지금 날짜를 붙이지 않는다", () => {
    for (const line of [
      "12/21(월) B: 3교시에도 지각. 내일부터 기록표를 써 보기로 함.",
      "- 12월 25일(금) B: 오늘은 지각하지 않음.",
      "| 2026. 12. 21.(월) | 내일부터 기록표 | 다음 주 금요일 확인 |",
      "### 12월 21일(월)\n- 지각함\n- 내일부터 기록표를 씀",
    ]) expect(anchor(line)).toBe(line);
    expect(anchorEnglishRelativeDates("12/21 B was late. Starts a log tomorrow.", { now, dayWords: true }).text).toBe("12/21 B was late. Starts a log tomorrow.");
  });
  test("날짜로 시작하지 않는 안내문은 전처럼 붙인다", () => {
    expect(anchor("내일까지 신청서를 내 주세요.")).toBe("내일(12월 27일 일요일)까지 신청서를 내 주세요.");
    expect(anchor("12/21(월) B: 내일부터 기록함.\n\n내일 다시 확인합니다.")).toContain("\n\n내일(12월 27일 일요일) 다시");
    expect(onDatedLine("일시: 12월 28일\n내일", 14)).toBe(false);
  });
});
