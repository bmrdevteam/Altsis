/** 마감·열림 입력(datetime-local) ↔ 저장 값. 설문 마감과 양식 빌더의 열림·마감이 같은 화면 시각을 쓴다. */
import { formatFullDateTime, withSchoolZone } from "i18n/format";
import { setSchoolTimeSetting } from "i18n/schoolTime";
import { BROWSER_ZONES, useBrowserZone } from "i18n/testing/fixtures/browserZone";
import { INSTANTS } from "i18n/testing/fixtures/screenTimeCases";
import { fromLocalDatetimeString, toBuilderDatetimeLocal, toLocalDatetimeString } from "utils/activityDraft";
import { wallTextWithZone } from "components/calendarV2/calendarTime";
import { deadlineFromInput, deadlineInputValue } from "./surveyDeadline";

const WALLS = ["2026-12-30T18:00", "2026-03-08T09:00", "2026-11-01T09:00", "2026-01-01T00:00"];
const seen: Record<string, string> = {};

afterEach(() => setSchoolTimeSetting(null));

describe.each(BROWSER_ZONES)("브라우저 시간대 %s", (browserZone) => {
  useBrowserZone(browserZone);

  test("(가) 시간대를 저장하지 않은 학원은 전과 같다", () => {
    for (const iso of INSTANTS) {
      // 설문: 칸에는 브라우저 시각이 보인다(전에는 UTC 시각이라 한국에서 9시간 당겨져 보였다).
      expect(deadlineInputValue(iso)).toBe(new Date(Date.parse(iso) - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16));
      // 다시 저장해도 칸의 시각은 그대로다(서머타임으로 겹치는 한 시간만 순간이 앞쪽으로 간다 — 벽시계는 같다).
      expect(deadlineInputValue(deadlineFromInput(deadlineInputValue(iso)))).toBe(deadlineInputValue(iso));
      expect(withSchoolZone(formatFullDateTime(iso), iso)).toBe(new Date(iso).toLocaleString("ko-KR"));
    }
    for (const wall of WALLS) {
      expect(deadlineFromInput(wall)).toBe(new Date(wall).toISOString());
      // 적은 시각 → 저장 → 다시 연 칸: 같은 시각(다시 저장해도 마감이 움직이지 않는다).
      expect(deadlineInputValue(deadlineFromInput(wall))).toBe(wall);
      expect(deadlineFromInput(deadlineInputValue(deadlineFromInput(wall)))).toBe(deadlineFromInput(wall));
      expect(fromLocalDatetimeString(wall).toISOString()).toBe(new Date(wall).toISOString());
      expect(toLocalDatetimeString(new Date(wall))).toBe(wall);
    }
    expect(deadlineFromInput("")).toBeNull();
    expect(deadlineInputValue(null)).toBe("");
    expect(deadlineInputValue("읽을 수 없는 값")).toBe("");
    // 18:00을 적으면 18:00이 다시 보인다. 저장 값은 브라우저 시각으로 읽은 순간이다.
    const saved = deadlineFromInput("2026-12-30T18:00");
    expect(saved).toBe({ UTC: "2026-12-30T18:00:00.000Z", "Asia/Seoul": "2026-12-30T09:00:00.000Z", "America/New_York": "2026-12-30T23:00:00.000Z" }[browserZone]);
    expect(deadlineInputValue(saved)).toBe("2026-12-30T18:00");
    expect(wallTextWithZone("2026-12-30 18:00")).toBe("2026-12-30 18:00");
    expect(wallTextWithZone("2026-12-30")).toBe("2026-12-30");
  });

  test.each(["Asia/Seoul", "America/New_York"])("(나·다) %s로 저장한 학원: 적은 벽시계가 그대로 돌아온다", (zone) => {
    setSchoolTimeSetting({ timezone: zone });
    for (const wall of WALLS) {
      expect(deadlineInputValue(deadlineFromInput(wall))).toBe(wall);
      expect(toLocalDatetimeString(fromLocalDatetimeString(wall))).toBe(wall);
      expect(toBuilderDatetimeLocal(fromLocalDatetimeString(wall).toISOString())).toBe(wall);
    }
    seen[`${zone}@${browserZone}`] = JSON.stringify(WALLS.map((wall) => [deadlineFromInput(wall), formatFullDateTime(deadlineFromInput(wall)!)]));
  });

  test("(나) 서울로 저장한 학원: 학교 시각으로 저장하고, 브라우저가 다르면 약어를 붙인다", () => {
    setSchoolTimeSetting({ timezone: "Asia/Seoul" });
    expect(deadlineFromInput("2026-12-30T18:00")).toBe("2026-12-30T09:00:00.000Z");
    expect(fromLocalDatetimeString("2026-12-30T18:00").toISOString()).toBe("2026-12-30T09:00:00.000Z");
    const suffix = browserZone === "Asia/Seoul" ? "" : " KST";
    expect(wallTextWithZone("2026-12-30 18:00")).toBe(`2026-12-30 18:00${suffix}`);
    expect(wallTextWithZone("2026-12-30")).toBe("2026-12-30");
    expect(withSchoolZone("12/30 18:00", "2026-12-30T09:00:00.000Z")).toBe(`12/30 18:00${suffix}`);
  });

  test("(다) 뉴욕으로 저장한 학원: 전환 주의 마감 9시", () => {
    setSchoolTimeSetting({ timezone: "America/New_York" });
    expect(deadlineFromInput("2026-03-07T09:00")).toBe("2026-03-07T14:00:00.000Z");
    expect(deadlineFromInput("2026-03-08T09:00")).toBe("2026-03-08T13:00:00.000Z");
    expect(wallTextWithZone("2026-03-07 09:00")).toBe(`2026-03-07 09:00${browserZone === "America/New_York" ? "" : " EST"}`);
    expect(wallTextWithZone("2026-03-09 09:00")).toBe(`2026-03-09 09:00${browserZone === "America/New_York" ? "" : " EDT"}`);
  });
});

test("저장한 학원의 마감은 세 브라우저 시간대에서 같았다", () => {
  for (const zone of ["Asia/Seoul", "America/New_York"]) {
    expect(new Set(BROWSER_ZONES.map((browserZone) => seen[`${zone}@${browserZone}`])).size).toBe(1);
  }
});
