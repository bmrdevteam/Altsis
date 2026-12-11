import getMyTodos from "../defs/getMyTodos.tool.js";

const ctx = (calls) => ({
  academyId: "a",
  seasonId: "s",
  user: { _id: "u" },
  school: { _id: "sc" },
  deps: {
    getSchoolTodosForUser: async () => {
      calls.push("school");
      return { items: [{ kind: "grade", title: "독서 퀴즈", form: { title: "독서 퀴즈" } }] };
    },
    getCourseTodosForUser: async () => {
      calls.push("course");
      return { items: [{ kind: "evaluation", classTitle: "문학", title: "문학 평가" }] };
    },
  },
});

describe("내 할 일 범위", () => {
  test("범위를 좁혀도 건수는 둘 다 세고, 뺀 쪽은 0건이 아니라 뺐다고 알린다(2026-12-11 실측)", async () => {
    const calls = [];
    const out = await getMyTodos.handler(ctx(calls), { scope: "course" });
    expect(calls.sort()).toEqual(["course", "school"]);
    expect(out.boardCount).toBe(1);
    expect(out.summary).toContain("보드 1건");
    expect(out.items.every((item) => item.source !== "board")).toBe(true);
    expect(out.hiddenByScope).toContain("보드 할 일 1건");
  });

  test("전체 범위에는 뺀 것이 없다", async () => {
    const out = await getMyTodos.handler(ctx([]), {});
    expect(out.hiddenByScope).toBeUndefined();
    expect(out.boardCount + out.courseCount).toBeGreaterThanOrEqual(1);
  });
});
