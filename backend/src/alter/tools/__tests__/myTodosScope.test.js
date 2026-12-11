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
  test("범위는 순서만 정하고 다른 쪽 할 일을 빼지 않는다(2026-12-11 실측: 보드 제출을 '범위 밖'이라 함)", async () => {
    const calls = [];
    const out = await getMyTodos.handler(ctx(calls), { scope: "course" });
    expect(calls.sort()).toEqual(["course", "school"]);
    expect(out.boardCount).toBe(1);
    expect(out.summary).toContain("보드 1건");
    expect(out.items[0].source).toBe("course");
    expect(out.items.some((item) => item.source === "board")).toBe(true);
    expect(out.hiddenByScope).toBeUndefined();
  });

  test("범위 없이 부르면 보드가 먼저다", async () => {
    const out = await getMyTodos.handler(ctx([]), {});
    expect(out.items[0].source).toBe("board");
    expect(out.items).toHaveLength(2);
  });
});
