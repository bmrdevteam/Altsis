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

test("보드 할 일은 마감 빠른 것, 그다음 오래 기다린 제출 차례로 온다(2026-12-11 6차 측정)", async () => {
  const items = [
    { kind: "grade", boardTitle: "우주정거장", formTitle: "쿼터 보고서", submittedAt: "2026-12-10T01:37:00Z" },
    { kind: "grade", boardTitle: "나의 보드", formTitle: "역할 토론", submittedAt: "2026-11-25T08:15:00Z" },
    { kind: "unsubmitted", boardTitle: "학년", formTitle: "체험학습 신청", closeAt: "2026-12-15T09:00:00Z" },
  ];
  const out = await getMyTodos.handler(
    {
      academyId: "a",
      seasonId: "s",
      user: { _id: "u" },
      school: { _id: "sc" },
      deps: { getSchoolTodosForUser: async () => ({ items }), getCourseTodosForUser: async () => ({ items: [] }) },
    },
    {}
  );
  expect(out.items.map((item) => item.form)).toEqual(["체험학습 신청", "역할 토론", "쿼터 보고서"]);
  expect(out.summary).toContain("마감이 가까운 것, 그다음 제출된 지 오래된 것 차례");
});
