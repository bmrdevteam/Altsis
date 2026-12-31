import {
  aiOnFromSeasons,
  isSchoolAiOn,
  keepSchoolAiOn,
  newSchoolAi,
  schoolAiSwitch,
  schoolsAiOn,
  withSchoolAi,
} from "../../src/services/schoolAi.js";

const season = (enabled, fields = {}) => ({ school: "a", isActivated: true, aiSettings: { enabled }, ...fields });

describe("학교 단위로 정하지 않은 학교의 켜짐(예전 학기 값)", () => {
  test("활성 학기 가운데 하나라도 켜져 있으면 켜짐", () => {
    expect(aiOnFromSeasons([season(false), season(true)])).toBe(true);
    expect(aiOnFromSeasons([season(false), season(undefined)])).toBe(false);
  });

  test("지난 학기에만 켜져 있으면 꺼짐", () => {
    expect(aiOnFromSeasons([season(true, { isActivated: false }), season(false)])).toBe(false);
  });

  test("활성 학기가 없으면 가장 최근 학기를 따르고, 학기가 없으면 꺼짐", () => {
    const old = (enabled, start) => season(enabled, { isActivated: false, period: { start } });
    expect(aiOnFromSeasons([old(true, "2026-09-01"), old(false, "2026-03-01")])).toBe(true);
    expect(aiOnFromSeasons([old(false, "2026-09-01"), old(true, "2026-03-01")])).toBe(false);
    expect(aiOnFromSeasons([])).toBe(false);
  });
});

describe("학교의 켜짐", () => {
  const deps = (seasons) => ({ listSeasons: jest.fn(async () => seasons) });

  test("학교 단위로 정한 학교는 학교 값만 보고 학기를 읽지 않는다", async () => {
    const read = deps([season(false)]);
    expect(await isSchoolAiOn("x", { _id: "a", ...schoolAiSwitch(true) }, read)).toBe(true);
    expect(await isSchoolAiOn("x", { _id: "a", ...schoolAiSwitch(false) }, read)).toBe(false);
    expect(read.listSeasons).not.toHaveBeenCalled();
  });

  test("학교에서 끈 것은 학기가 켜져 있어도 꺼짐이고, 학교를 모르면 꺼짐이다", async () => {
    expect(await isSchoolAiOn("x", { _id: "a", aiEnabled: false }, deps([season(true)]))).toBe(false);
    expect(await isSchoolAiOn("x", null, deps([season(true)]))).toBe(false);
  });

  test("여러 학교를 한 번에 읽어도 다른 학교의 학기가 섞이지 않는다", async () => {
    const read = deps([season(true, { school: "b" }), season(false)]);
    const on = await schoolsAiOn("x", [{ _id: "a" }, { _id: "b" }, { _id: "c" }, { _id: "d", aiBySchool: true }], read);
    expect(Object.fromEntries(on)).toEqual({ a: false, b: true, c: false, d: true });
    expect(read.listSeasons).toHaveBeenCalledWith("x", ["a", "b", "c"]);
  });

  test("응답의 aiEnabled는 실제 켜짐이다", async () => {
    const school = { _id: "a", schoolName: "가", aiEnabled: true };
    expect(await withSchoolAi("x", school, deps([season(false)]))).toEqual({ ...school, aiEnabled: false });
  });
});

test("학기를 바꾸기 전에, 학기 값으로 켜져 있던 학교만 켜짐을 학교 값으로 굳힌다", async () => {
  const keep = async (school, seasons) => {
    const written = [];
    await keepSchoolAiOn("x", "a", { readSchool: async () => school, listSeasons: async () => seasons, writeSchool: async (value) => written.push(value) });
    return written;
  };
  expect(await keep({ _id: "a", aiEnabled: true }, [season(true)])).toEqual([schoolAiSwitch(true)]);
  expect(await keep({ _id: "a", aiEnabled: true }, [season(false)])).toEqual([]);
  expect(await keep({ _id: "a", aiEnabled: false }, [season(true)])).toEqual([]);
  expect(await keep(null, [season(true)])).toEqual([]);
});

test("새 학교는 학교의 AI도 학생의 활동 챗봇도 꺼진 채 시작한다", () => {
  expect(newSchoolAi()).toEqual({ ...schoolAiSwitch(false), aiConfig: { permission: { formChat: false } } });
});
