import i18n from "i18n";
import { alertText } from "./alertText";

afterAll(() => i18n.changeLanguage("ko"));

test("켜 둔 알림만 적는다", () => {
  expect(alertText({})).toBe("");
  expect(alertText({ scheduleStart: { enabled: false }, reminder: { enabled: false, minutesBefore: 15 } })).toBe("");
  expect(alertText({ scheduleStart: { enabled: true } })).toBe("일정 시작 알림");
  expect(alertText({ scheduleStart: { enabled: true }, reminder: { enabled: true, minutesBefore: 60 } })).toBe("일정 시작 알림, 리마인더 1시간 전");
  expect(alertText({ reminder: { enabled: true, minutesBefore: 10 } })).toBe("리마인더 10분 전");
  expect(alertText({ reminder: { enabled: true, useDefault: true } })).toBe("리마인더");
});

test("영어 화면은 영어로 적는다", async () => {
  await i18n.changeLanguage("en");
  expect(alertText({ scheduleStart: { enabled: true }, reminder: { enabled: true, minutesBefore: 10 } })).toBe("Notify at start, Reminder 10 min before");
});
