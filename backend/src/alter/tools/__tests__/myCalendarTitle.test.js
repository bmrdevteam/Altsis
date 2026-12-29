import getMyCalendar from "../defs/getMyCalendar.tool.js";
import { markTruncated, titleFilter } from "../lib/schoolCalendar.js";

const event = (id, title, day) => ({ _id: id, scope: "personal", user: "u1", title, start: new Date(`2026-12-${day}T00:00:00Z`), end: new Date(`2026-12-${day}T01:00:00Z`), sourceType: "manual" });

describe("제목으로 일정 찾기와 잘린 목록(#802)", () => {
  test("제목 조건은 띄어쓰기·대괄호와 상관없이 맞고, 다른 제목은 빼낸다", () => {
    const re = new RegExp(titleFilter("[Muse 시험] 점검").title.$regex, "i");
    expect(re.test("[Muse 시험] 점검")).toBe(true);
    expect(re.test("[muse시험]  점검")).toBe(true);
    expect(re.test("[Muse 시험] 두번째 점검")).toBe(false);
    expect(titleFilter("  ")).toEqual({});
  });

  test("title을 넘겨 찾고, 잘린 목록이면 없다고 하지 말라고 적는다", async () => {
    const seen = [];
    const ctx = {
      academyId: "a",
      user: { _id: "u1", auth: "owner" },
      school: { _id: "s1" },
      role: "teacher",
      listPersonalEvents: async (_a, _u, _s, _e, options) => {
        seen.push(options);
        return markTruncated([event("e1", "[Muse 시험] 점검", "13")], !options?.title);
      },
      listSchoolEvents: async () => [],
    };
    const all = await getMyCalendar.handler(ctx, { start: "2026-12-01", end: "2026-12-31" });
    expect(all.truncated).toBe(true);
    expect(all.summary).toMatch(/앞쪽 일부만 읽었습니다/);
    expect(all.summary).toMatch(/없다고 하지 말고/);
    const found = await getMyCalendar.handler(ctx, { start: "2026-12-01", end: "2026-12-31", title: "[Muse 시험] 점검" });
    expect(seen.at(-1)).toEqual({ title: "[Muse 시험] 점검" });
    expect(found.truncated).toBeUndefined();
    expect(found.summary).toMatch(/^「\[Muse 시험\] 점검」 제목으로 찾은 일정 1건/);
    expect(found.events[0].id).toBe("e1");
  });
});

describe("#912 이름만 준 일정은 넓은 기간을 제목으로 찾는다", () => {
  const ctx = (seen) => ({
    academyId: "a",
    user: { _id: "u1", auth: "owner" },
    school: { _id: "s1" },
    role: "teacher",
    listPersonalEvents: async (_a, _u, s, e, options) => {
      seen.push({ s, e, options });
      return [event("e9", "Alter 수정 테스트", "15")];
    },
    listSchoolEvents: async () => [],
  });

  test("title이 있으면 92일을 넘는 기간도 찾는다", async () => {
    const seen = [];
    const out = await getMyCalendar.handler(ctx(seen), { start: "2026-06-13", end: "2027-06-13", title: "Alter 수정 테스트" });
    expect(out.error).toBeUndefined();
    expect(out.events[0].id).toBe("e9");
    expect(seen[0].options).toEqual({ title: "Alter 수정 테스트" });
  });

  test("title 없이 92일을 넘기면 제목으로 찾으라고 알려 준다", async () => {
    const seen = [];
    const out = await getMyCalendar.handler(ctx(seen), { start: "2026-06-13", end: "2027-06-13" });
    expect(out.error).toMatch(/title을 넣으면 366일까지/);
    expect(seen).toHaveLength(0);
  });

  test("제목으로도 1년을 넘기면 좁히라고 한다", async () => {
    const out = await getMyCalendar.handler(ctx([]), { start: "2025-01-01", end: "2027-06-13", title: "Alter" });
    expect(out.error).toMatch(/366일 이내/);
  });
});
