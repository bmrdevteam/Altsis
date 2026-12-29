import { getTool } from "../../../tools/registry.js";
import { getSetting } from "../../../tools/lib/settingsCatalog.js";
import { EVENT_WRITE_REACH } from "../../../tools/lib/eventAccess.js";
import { SCHEDULE_JOBS, scheduleCoverage } from "../scheduleCapabilities.js";

/** zod 객체 입력의 칸 이름(.strict()·.refine()로 감싼 것도 연다). */
const fieldsOf = (name) => {
  let schema = getTool(name)?.input;
  for (let i = 0; i < 4 && schema && !schema.shape; i += 1) schema = schema._def?.schema || schema._def?.innerType;
  return schema?.shape ? Object.keys(schema.shape) : [];
};

export const scheduleProbe = {
  hasTool: (name) => Boolean(getTool(name)),
  hasField: (tool, field) => fieldsOf(tool).includes(field),
  hasReach: (tool, reach) => (EVENT_WRITE_REACH[tool] || []).includes(reach),
  hasSetting: (id) => Boolean(getSetting(id)),
};

describe("일정·시간표 일 목록", () => {
  it("끝까지 가는 길은 실제 도구·칸·설정만 가리키고, 지금 닿는 수를 기록한다", () => {
    const coverage = scheduleCoverage(scheduleProbe);
    expect(coverage.errors).toEqual([]);
    expect(new Set(SCHEDULE_JOBS.map((j) => j.id)).size).toBe(SCHEDULE_JOBS.length);
    // 이 수는 도구가 실제로 일을 할 수 있게 될 때만 바뀐다(바뀌면 여기도 고친다).
    // 2026-12-12 시작 14/35 → 일정 쓰기를 화면 폼만큼 넓혀(여러 날·반복·알림·캘린더·학교 일정, 반복·학교 일정 고치기·지우기) 23/35.
    // 2026-12-12 #762: 반복 일정의 한 회차만 고치기·지우기(occurrence)를 더해 25/37.
    expect(`${coverage.done}/${coverage.total}`).toBe("25/37");
    const write = coverage.byArea.find((a) => a.area === "write");
    // 학교 전체 알림은 사람에게 닿는 전송이라 Alter가 열지 않는다(카드에 보내지 않는다고 적는다).
    expect(write.missing).toEqual(["write.schoolNotify"]);
  });
});
