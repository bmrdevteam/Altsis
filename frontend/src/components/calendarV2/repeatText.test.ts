import i18n from "i18n";
import { repeatText } from "./repeatText";

afterEach(() => i18n.changeLanguage("ko"));

test("반복 종류·요일·끝나는 날을 한 줄로 적고, 반복이 아니면 비운다", async () => {
  const weekly = { recurrenceType: "weekly" as const, recurrenceDays: [1, 3], recurrenceEndDate: "2027-02-26" };
  expect(repeatText(weekly)).toBe("매주 월, 수 · 2027. 2. 26.까지");
  expect(repeatText({ recurrenceType: "daily", recurrenceDays: [1] })).toBe("매일");
  expect(repeatText({ recurrenceType: "none", recurrenceEndDate: "2027-02-26" })).toBe("");
  await i18n.changeLanguage("en");
  expect(repeatText(weekly)).toBe("Weekly Mon, Wed · until 2/26/2027");
});
