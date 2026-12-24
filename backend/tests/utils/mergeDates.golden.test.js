/**
 * 문서 병합의 date 파이프, 시간표 날짜 읽기, 파일 이름 시각. 골든은 서버 시간대(서울)의 현지 시각으로 셈하던 때의 출력이다.
 */
import fs from "node:fs";
import path from "node:path";
import { renderMerge } from "../../src/utils/mergeEngine.js";
import { coerceFieldValueFromCsv, parseDateOnly } from "../../src/utils/timetableSlots.js";
import { backupStamp, compactStamp } from "../../src/utils/zonedStamp.js";
import { SERVER_ZONES, useServerZone } from "../services/_serverZones.js";

const read = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, "__fixtures__", name), "utf8"));
const golden = read("mergeDates.golden.json");
const stamps = read("zonedStamp.golden.json");
const NY = "America/New_York";
const fields = [{ _id: "f1", label: "날짜", type: "date" }, { _id: "f2", label: "시각", type: "text" }];
/** 시간대가 없는 자유 꼴 글(「Dec 24, 2026 23:30」)은 예전부터 서버 시간대로 읽는다 — 골든은 서울 서버에서만 견준다. */
const zoneFree = (text) => typeof text !== "string" || /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(text) || !/\d/.test(text);
/** parseDateOnly의 마지막 폴백 가운데 오프셋이 붙은 글만 서버 시간대에 기댄다. */
const offsetText = (text) => typeof text === "string" && /GMT|Z$/.test(text) && !/^\d{4}-/.test(text);

describe.each(SERVER_ZONES)("서버 시간대 %s", (serverZone) => {
  useServerZone(serverZone);

  test("서울: date 파이프가 골든과 같다", () => {
    let compared = 0;
    for (const [body, rows, expected] of golden.merges) {
      if (serverZone !== "Asia/Seoul" && !zoneFree(rows[0].data.f1)) continue;
      compared += 1;
      expect(renderMerge(body, rows, fields).content).toBe(expected);
      expect(renderMerge(body, rows, fields, { zone: "Asia/Seoul" }).content).toBe(expected);
    }
    expect(compared).toBeGreaterThan(80);
  });

  test("서울: 날짜 읽기가 골든과 같다", () => {
    let compared = 0;
    for (const [value, year, expected] of golden.parses) {
      if (serverZone !== "Asia/Seoul" && offsetText(value)) continue;
      compared += 1;
      const input = typeof value === "object" && value ? new Date(value.$date) : value;
      expect([value, parseDateOnly(input, year)?.toISOString() ?? null]).toEqual([value, expected]);
    }
    expect(compared).toBeGreaterThan(120);
  });

  test("서울: 파일 이름 시각이 골든과 같다", () => {
    expect(stamps.stamps.length).toBeGreaterThan(100);
    for (const [iso, compact, backup] of stamps.stamps) {
      expect(compactStamp(new Date(iso))).toBe(compact);
      expect(backupStamp(Date.parse(iso))).toBe(backup);
      expect(backupStamp(new Date(iso), "Asia/Seoul")).toBe(backup);
    }
  });

  test("뉴욕: 순간은 뉴욕 벽시계로, 날짜만 담은 값은 그 날짜로 쓴다", () => {
    const body = "{{날짜|date:YYYY-MM-DD HH:mm}} / {{시각|date:YY.MM.DD HH:mm:ss}} / {{날짜|date}}";
    const row = (f1, f2) => [{ data: { f1, f2 } }];
    expect(renderMerge(body, row("2026-12-24T03:30:00.000Z", "2026-07-04T16:05:09.000Z"), fields, { zone: NY }).content).toBe(
      "2026-12-23 22:30 / 26.07.04 12:05:09 / 2026-12-23"
    );
    // 날짜 칸의 값(「2026-12-24」)은 뉴욕에서도 12월 24일이다(전날로 밀리지 않는다).
    expect(renderMerge("{{날짜|date}} {{날짜|date:MM/DD}}", row("2026-12-24", ""), fields, { zone: NY }).content).toBe("2026-12-24 12/24");
    expect(compactStamp(new Date("2026-12-24T03:30:15.000Z"), NY)).toBe("20261223223015");
    expect(backupStamp(new Date("2026-07-04T16:05:09.045Z"), NY)).toBe("2026-07-04_12:05:09.045");
    expect(parseDateOnly(new Date("2026-12-24T03:30:00.000Z"), undefined, NY).toISOString()).toBe("2026-12-23T00:00:00.000Z");
    expect(parseDateOnly(new Date("2026-12-24T00:00:00.000Z"), undefined, NY).toISOString()).toBe("2026-12-24T00:00:00.000Z");
  });

  test("해가 빠진 날짜는 학교 시간대의 올해로 채운다", () => {
    jest.useFakeTimers({ now: new Date("2026-12-31T16:00:00.000Z") }); // 서울은 2027년 1월 1일 01:00, 뉴욕은 2026년 12월 31일 11:00
    try {
      expect(coerceFieldValueFromCsv("08. 12. (수)", { type: "date" })).toBe("2027-08-12");
      expect(coerceFieldValueFromCsv("08. 12. (수)", { type: "date" }, NY)).toBe("2026-08-12");
      expect(coerceFieldValueFromCsv("08. 12. (수), 08. 19.", { type: "multiDate" }, NY)).toEqual(["2026-08-12", "2026-08-19"]);
      expect(parseDateOnly("01. 02.", null).toISOString()).toBe("2027-01-02T00:00:00.000Z");
    } finally {
      jest.useRealTimers();
    }
  });
});
