import { setSchoolTimeSetting } from "i18n/schoolTime";
import { alarmInstant, alarmLabel, alarmOf, firstAlarm } from "./noteTime";

const NOW = new Date("2027-03-12T03:00:00Z"); // 서울 낮 12시

describe("메모지의 알림 시각", () => {
  beforeEach(() => {
    setSchoolTimeSetting({ timezone: "Asia/Seoul" });
    jest.useFakeTimers().setSystemTime(NOW);
  });
  afterEach(() => {
    setSchoolTimeSetting(null);
    jest.useRealTimers();
  });

  test.each([
    ["2027-03-12T03:20:00Z", "20분 후", true],
    ["2027-03-12T07:00:00Z", "오후 4:00", false],
    ["2027-03-13T00:00:00Z", "내일 오전 9:00", false],
    ["2027-03-20T01:00:00Z", "3/20 오전 10:00", false],
    ["2027-03-11T01:00:00Z", "3/11 오전 10:00", true],
  ])("%s → %s", (at, text, late) => {
    expect(alarmLabel(at, NOW)).toEqual({ text, late });
  });

  test("처음 값은 내일 아침이고, 고친 것만 새 순간이 된다", () => {
    expect(firstAlarm(NOW)).toEqual({ date: "2027-03-13", time: "09:00" });
    const at = "2027-03-13T00:00:42.500Z";
    expect(alarmInstant(alarmOf(at), at)).toBe(at);
    expect(alarmInstant({ ...alarmOf(at), time: "09:05" }, at)).toBe("2027-03-13T00:05:00.000Z");
  });
});
