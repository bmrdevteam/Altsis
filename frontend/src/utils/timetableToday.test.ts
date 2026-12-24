/**
 * 시간표의 「이번 주」는 화면 시각의 오늘로 잡는다(UTC 날짜가 아니다).
 * 한국 월요일 새벽(0~9시)은 UTC로 아직 일요일이라, 전에는 지난주가 열렸다.
 */
import { setSchoolTimeSetting } from "i18n/schoolTime";
import { useBrowserZone } from "i18n/testing/fixtures/browserZone";
import { buildWeekGrid } from "./timetableSlots";

beforeAll(() => {
  jest.useFakeTimers();
});
afterAll(() => {
  jest.useRealTimers();
});
afterEach(() => setSchoolTimeSetting(null));

describe("서울 브라우저", () => {
  useBrowserZone("Asia/Seoul");

  test("월요일 새벽 1시에는 이번 주(12/21~)가 열린다", () => {
    jest.setSystemTime(new Date("2026-12-20T16:00:00.000Z"));
    expect(buildWeekGrid([], [], null).weekStart).toBe("2026-12-21");
  });

  test("낮에는 전과 같다", () => {
    jest.setSystemTime(new Date("2026-12-23T03:00:00.000Z"));
    expect(buildWeekGrid([], [], null).weekStart).toBe("2026-12-21");
  });
});

describe("뉴욕 브라우저", () => {
  useBrowserZone("America/New_York");

  test("일요일 저녁 8시(UTC 월요일)에는 아직 지난주다", () => {
    jest.setSystemTime(new Date("2026-12-21T01:00:00.000Z"));
    expect(buildWeekGrid([], [], null).weekStart).toBe("2026-12-14");
  });

  test("서울로 저장한 학원은 학교의 오늘(월요일)을 따른다", () => {
    setSchoolTimeSetting({ timezone: "Asia/Seoul" });
    jest.setSystemTime(new Date("2026-12-21T01:00:00.000Z"));
    expect(buildWeekGrid([], [], null).weekStart).toBe("2026-12-21");
  });
});
