/**
 * 날짜 칸 제한(요일·고를 수 있는 시간). 골든은 서버 시간대(서울)의 현지 시각으로 셈하던 때의 출력이다.
 */
import fs from "node:fs";
import path from "node:path";
import { answerError, dateRuleError } from "../../src/services/responseAnswers.js";
import { SERVER_ZONES, useServerZone } from "./_serverZones.js";

const golden = JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", "dateRuleError.golden.json"), "utf8"));
const NY = "America/New_York";
/** 골든은 문장 열쇠(dateNotAvailableNow)로 떴고, 응답의 code는 같은 이름의 대문자 꼴이다. */
const camel = (code) => code.toLowerCase().replace(/_(.)/g, (_, letter) => letter.toUpperCase());
const codeOf = (validation, value, now, zone) => {
  const error = dateRuleError({ label: "날", validation }, value, new Date(now), zone);
  return error ? camel(error.code) : null;
};

describe.each(SERVER_ZONES)("서버 시간대 %s", (serverZone) => {
  useServerZone(serverZone);

  test("서울: 골든과 같다", () => {
    expect(golden.rules.length).toBe(400);
    golden.rules.forEach(([validation, value, now, expected], index) => {
      expect([index, codeOf(validation, value, now)]).toEqual([index, expected]);
      expect(codeOf(validation, value, now, "Asia/Seoul")).toBe(expected);
    });
  });

  test("뉴욕: 고를 수 있는 시간은 뉴욕 벽시계다", () => {
    // 12월 24일 칸: 전날 08:00부터 당일 17:00까지(뉴욕) = 12-23T13:00Z ~ 12-24T22:00Z
    const validation = { availableFrom: "08:00", availableUntil: "17:00" };
    expect(codeOf(validation, "2026-12-24", "2026-12-23T12:59:00Z", NY)).toBe("dateNotAvailableNow");
    expect(codeOf(validation, "2026-12-24", "2026-12-23T13:00:00Z", NY)).toBeNull();
    expect(codeOf(validation, "2026-12-24", "2026-12-24T22:00:00Z", NY)).toBeNull();
    expect(codeOf(validation, "2026-12-24", "2026-12-24T22:01:00Z", NY)).toBe("dateNotAvailableNow");
    // 같은 순간을 서울로 보면 이미 닫혔다(서울 12월 24일 17:00 = 08:00Z).
    expect(codeOf(validation, "2026-12-24", "2026-12-24T22:00:00Z")).toBe("dateNotAvailableNow");
    // 서머타임이 시작되는 날에도 벽시계 08:00이다(EDT, 12:00Z).
    expect(codeOf({ ...validation, availableFromDays: 0 }, "2026-03-08", "2026-03-08T11:59:00Z", NY)).toBe("dateNotAvailableNow");
    expect(codeOf({ ...validation, availableFromDays: 0 }, "2026-03-08", "2026-03-08T12:00:00Z", NY)).toBeNull();
  });

  test("요일은 날짜 글의 요일이다(시간대와 무관)", () => {
    for (const zone of [undefined, NY, "Pacific/Auckland"]) {
      expect(codeOf({ allowedDays: [1, 2, 3, 4, 5] }, "2026-08-02", "2026-08-01T00:00:00Z", zone)).toBe("dateWeekdayNotAllowed");
      expect(codeOf({ allowedDays: [1, 2, 3, 4, 5] }, "2026-08-20", "2026-08-01T00:00:00Z", zone)).toBeNull();
    }
  });
});

describe("답 검사는 조건과 같은 시계(clock)로 날짜 제한을 본다", () => {
  const form = { fields: [{ _id: "d1", label: "날", type: "date", permission: "respondent", validation: { availableFrom: "08:00", availableUntil: "17:00" } }] };
  const check = async (clock) => (await answerError(form, { d1: "2026-12-24" }, { answers: { d1: "2026-12-24" }, clock }))?.code ?? null;

  test("clock의 시각과 시간대를 쓴다", async () => {
    const now = new Date("2026-12-24T22:00:00Z"); // 뉴욕 17:00(열림), 서울 12월 25일 07:00(닫힘)
    expect(await check({ now, timeZone: "America/New_York" })).toBeNull();
    expect(await check({ now, timeZone: "Asia/Seoul" })).toBe("DATE_NOT_AVAILABLE_NOW");
    expect(await check({ now })).toBe("DATE_NOT_AVAILABLE_NOW"); // 시간대가 없고 학원도 모르면 서울
  });
});
