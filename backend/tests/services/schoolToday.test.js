/**
 * 「오늘」은 학교 시간대의 날짜다. 예전에는 UTC 날짜(`toISOString().slice(0, 10)`)라 한국 0~9시에 어제가 됐다.
 *  - 현재 학기 등록 고르기(services/boards.js pickCurrentRegistration)
 *  - 양식 조건의 자동 값(services/altForms.js _system_date·_system_time·_system_day) — 날짜·시각·요일이 같은 기준
 * 서버 프로세스의 시간대(TZ)가 무엇이든 답이 같아야 하고, 9시 이후의 답은 예전 식과 같아야 한다.
 * 화면 쪽 짝은 frontend/src/pages/boards/altBoard/systemVariables.test.ts — 기대값을 같은 글자로 둔다.
 */
import { fakeModels } from "../helpers/fakeModels.js";
import { conditionClock, evaluateCondition, isFieldVisible } from "../../src/services/altForms.js";
import { loadSchoolTimeZone } from "../../src/services/academyTimeZone.js";
import { loadUserSeasonRoles, pickCurrentRegistration } from "../../src/services/boards.js";
import { boardAccessJudge } from "../../src/services/boardAccess.js";
import { visibleAnswers } from "../../src/services/responseAnswers.js";
import { collectRespondentFieldData } from "../../src/services/sheetRowDraft.js";
import * as models from "../../src/models/index.js";

jest.mock("../../src/models/index.js", () => require("../helpers/fakeModels.js").mockModelsModule(["Registration"]));

const NY = "America/New_York";
const SEOUL = "Asia/Seoul";
/** 예전 식. 9시 이후에는 새 식과 같아야 한다. */
const utcDay = (now) => now.toISOString().slice(0, 10);
const kst = (stamp) => new Date(`${stamp}+09:00`);

// 학기 경계: 지난 학기는 3월 1일(일)까지, 새 학기는 3월 2일(월)부터.
const last = { _id: "a", season: "s-last", role: "student", period: { start: "2025-09-01", end: "2026-03-01" } };
const current = { _id: "b", season: "s-now", role: "teacher", period: { start: "2026-03-02", end: "2026-08-31" } };
const pick = (now, zone) => pickCurrentRegistration([last, current], now, zone).season;

const dateIs = (value, clock) => evaluateCondition({ fieldId: "_system_date", operator: "equals", value }, {}, clock);
const timeIs = (value, clock) => evaluateCondition({ fieldId: "_system_time", operator: "equals", value }, {}, clock);
const dayIs = (value, clock) => evaluateCondition({ fieldId: "_system_day", operator: "equals", value }, {}, clock);

describe.each(["UTC", SEOUL, NY])("서버 시간대 %s", (serverZone) => {
  const before = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = serverZone;
  });
  afterAll(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  describe("현재 학기 등록", () => {
    test("새 학기 첫날 새벽(한국 0:30)에 이미 새 학기다 — 예전에는 9시까지 지난 학기였다", () => {
      const dawn = kst("2026-03-02T00:30:00");
      expect(utcDay(dawn)).toBe("2026-03-01"); // 예전 식의 「오늘」
      expect(pick(dawn)).toBe("s-now");
      expect(pick(dawn, SEOUL)).toBe("s-now");
      expect(pick(kst("2026-03-02T08:30:00"))).toBe("s-now");
    });

    test("9시 이후는 예전과 같다", () => {
      expect(pick(kst("2026-03-02T09:30:00"))).toBe("s-now");
      expect(pick(kst("2026-03-01T09:30:00"))).toBe("s-last");
      expect(pick(kst("2026-03-01T23:59:59"))).toBe("s-last");
    });

    test("전날 밤까지는 지난 학기, 자정부터 새 학기", () => {
      expect(pick(kst("2026-03-01T23:59:59"))).toBe("s-last");
      expect(pick(kst("2026-03-02T00:00:00"))).toBe("s-now");
    });

    test("학기 마지막 날은 밤까지 그 학기다(끝난 다음 날 새벽에는 다음 학기가 없으면 가장 늦은 학기)", () => {
      const only = [{ _id: "a", season: "s-last", role: "student", period: { start: "2025-09-01", end: "2026-03-01" } }];
      expect(pickCurrentRegistration(only, kst("2026-03-01T23:30:00")).season).toBe("s-last");
      expect(pickCurrentRegistration(only, kst("2026-03-02T00:30:00")).season).toBe("s-last");
    });

    test("학원이 뉴욕을 저장했으면 뉴욕의 날짜로 가른다", () => {
      expect(pick(kst("2026-03-02T00:30:00"), NY)).toBe("s-last"); // 뉴욕 3월 1일 10:30
      expect(pick(new Date("2026-03-02T04:59:59Z"), NY)).toBe("s-last"); // 뉴욕 3월 1일 23:59
      expect(pick(new Date("2026-03-02T05:00:00Z"), NY)).toBe("s-now"); // 뉴욕 3월 2일 0:00
    });
  });

  describe("양식 조건의 자동 값", () => {
    test("한국 새벽 0:30: 날짜·시각·요일이 모두 한국의 3월 2일 월요일 0:30이다", () => {
      const clock = { now: kst("2026-03-02T00:30:00") };
      expect(dateIs("2026-03-02", clock)).toBe(true);
      expect(dateIs("2026-03-01", clock)).toBe(false);
      expect(timeIs("00:30", clock)).toBe(true);
      expect(dayIs("월", clock)).toBe(true);
      expect(dateIs("2026-03-02", { ...clock, timeZone: SEOUL })).toBe(true);
    });

    test("한국 8:30은 오늘, 9:30은 예전과 같다", () => {
      expect(dateIs("2026-03-02", { now: kst("2026-03-02T08:30:00") })).toBe(true);
      expect(timeIs("08:30", { now: kst("2026-03-02T08:30:00") })).toBe(true);
      const day = kst("2026-03-02T09:30:00");
      expect(dateIs(utcDay(day), { now: day })).toBe(true);
      expect(timeIs("09:30", { now: day })).toBe(true);
      expect(dayIs("월", { now: day })).toBe(true);
    });

    test("9시부터 자정까지는 날짜가 예전 식과 같다", () => {
      for (const date of ["2026-03-02", "2026-12-31", "2028-02-29"]) {
        for (let hour = 9; hour < 24; hour += 1) {
          const now = kst(`${date}T${String(hour).padStart(2, "0")}:15:00`);
          expect(dateIs(utcDay(now), { now })).toBe(true);
          expect(dateIs(date, { now })).toBe(true);
        }
      }
    });

    test("학원이 뉴욕을 저장했으면 셋 다 뉴욕의 값이다", () => {
      const clock = { now: kst("2026-03-02T00:30:00"), timeZone: NY };
      expect(dateIs("2026-03-01", clock)).toBe(true);
      expect(timeIs("10:30", clock)).toBe(true);
      expect(dayIs("일", clock)).toBe(true);
    });

    test("날짜 견주기(before·after)와 칸 숨기기도 같은 시계를 쓴다", () => {
      const field = {
        _id: "f1",
        permission: "respondent",
        displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: "_system_date", operator: "equals", value: "2026-03-02" }] },
      };
      const dawn = { now: kst("2026-03-02T00:30:00") };
      const eve = { now: kst("2026-03-01T23:30:00") };
      expect(isFieldVisible(field, {}, dawn)).toBe(true);
      expect(isFieldVisible(field, {}, eve)).toBe(false);
      expect(visibleAnswers([field], { f1: "답" }, dawn)).toEqual({ f1: "답" });
      expect(visibleAnswers([field], { f1: "답" }, eve)).toEqual({ f1: null });
      expect(collectRespondentFieldData({ fields: [field] }, { f1: "답" }, dawn).data).toEqual({ f1: "답" });
      expect(collectRespondentFieldData({ fields: [field] }, { f1: "답" }, eve).data).toEqual({ f1: null });
    });
  });
});

describe("학원의 시간대 읽기", () => {
  test("저장한 학원은 그 시간대, 저장하지 않았거나 틀린 값이면 서울", async () => {
    expect(await loadSchoolTimeZone("a1", { findAcademy: async () => ({ timezone: NY }) })).toBe(NY);
    expect(await loadSchoolTimeZone("a1", { findAcademy: async () => ({}) })).toBe(SEOUL);
    expect(await loadSchoolTimeZone("a1", { findAcademy: async () => null })).toBe(SEOUL);
    expect(await loadSchoolTimeZone("a1", { findAcademy: async () => ({ timezone: "KST" }) })).toBe(SEOUL);
    expect(await loadSchoolTimeZone("", { findAcademy: async () => ({ timezone: NY }) })).toBe(SEOUL);
  });

  test("읽다가 실패하면 서울로 돌아간다(판정을 막지 않는다)", async () => {
    const failing = async () => {
      throw new Error("db down");
    };
    expect(await loadSchoolTimeZone("a1", { findAcademy: failing })).toBe(SEOUL);
  });
});

describe("학원 문서에서 읽은 시간대로 가른다", () => {
  const user = { _id: "u1", userId: "user1", auth: "member", schools: [{ school: "school1", schoolId: "S1" }] };
  const systemForm = {
    fields: [{ displayCondition: { enabled: true, conditions: [{ fieldId: "_system_day", operator: "equals", value: "월" }] } }],
  };
  const plainForm = { fields: [{ displayCondition: { enabled: true, conditions: [{ fieldId: "f0", operator: "equals", value: "예" }] } }, {}] };
  let findOne;

  beforeEach(() => {
    fakeModels.reset();
    fakeModels.put("Registration", { ...last, user: user._id, schoolId: "S1", isActivated: true }, { ...current, user: user._id, schoolId: "S1", isActivated: true });
    fakeModels.put("Academy", { academyId: "ny", timezone: NY });
    findOne = jest.spyOn(models.Academy, "findOne");
    jest.useFakeTimers({ now: kst("2026-03-02T00:30:00") });
  });
  afterEach(() => {
    jest.useRealTimers();
    findOne.mockRestore();
  });

  test("한국 학원(시간대 저장 안 함)은 새 학기 첫날 0:30에 새 학기 역할, 뉴욕 학원은 아직 지난 학기 역할", async () => {
    expect((await loadUserSeasonRoles("kr", "S1", user)).currentRole).toBe("teacher");
    expect((await loadUserSeasonRoles("ny", "S1", user)).currentRole).toBe("student");
  });

  test("여러 학교의 보드를 이어 판정해도 학원은 한 번만 읽는다", async () => {
    const judge = boardAccessJudge("ny", user);
    const open = { groups: { manager: true, teacher: true, student: true }, users: [] };
    const first = await judge({ _id: "b1", school: "school1", schoolId: "S1", isActive: true, members: open });
    await judge({ _id: "b2", school: "school2", schoolId: "S2", isActive: true, members: open });
    await judge({ _id: "b3", school: "school1", schoolId: "S1", isActive: true, members: open });
    expect(first.role).toBe("student");
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  test("자동 값을 쓰는 조건이 있는 양식만 학원을 읽는다", async () => {
    expect(await conditionClock("ny", plainForm)).toEqual({ now: kst("2026-03-02T00:30:00") });
    expect(findOne).not.toHaveBeenCalled();
    expect(await conditionClock("ny", systemForm)).toEqual({ now: kst("2026-03-02T00:30:00"), timeZone: NY });
    expect(await conditionClock("kr", systemForm)).toEqual({ now: kst("2026-03-02T00:30:00"), timeZone: SEOUL });
    expect(findOne).toHaveBeenCalledTimes(2);
  });
});
