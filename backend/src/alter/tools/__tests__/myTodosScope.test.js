import getMyTodos from "../defs/getMyTodos.tool.js";
import { mustSayLines, stated } from "../../core/counts.js";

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
    expect(out.summary).toContain("채점 양식 1개");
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
  expect(out.summary).toContain("마감 순으로, 그다음 가장 오래 기다린 것부터");
});

test("채점은 가장 오래 기다린 제출로 차례를 잰다(최근 제출 하나로 오래 밀린 양식이 뒤로 가지 않게)", async () => {
  const items = [
    { kind: "grade", boardTitle: "우주정거장", formTitle: "쿼터 보고서", submittedAt: "2026-12-01T01:00:00Z", oldestSubmittedAt: "2026-12-01T01:00:00Z" },
    { kind: "grade", boardTitle: "나의 보드", formTitle: "역할 토론", submittedAt: "2026-12-10T08:00:00Z", oldestSubmittedAt: "2026-11-20T08:00:00Z" },
  ];
  const out = await getMyTodos.handler(
    { academyId: "a", seasonId: "s", user: { _id: "u" }, school: { _id: "sc" }, now: "2026-12-11T00:00:00Z", deps: { getSchoolTodosForUser: async () => ({ items }), getCourseTodosForUser: async () => ({ items: [] }) } },
    {}
  );
  expect(out.items.map((item) => item.form)).toEqual(["역할 토론", "쿼터 보고서"]);
  expect(out.items[0].waitingSince).toBe("2026-11-20 17:00");
});

describe("보드 할 일의 뜻이 드러나는 건수", () => {
  const items = [
    { kind: "grade", boardTitle: "나의 보드", formTitle: "역할 토론", pendingCount: 2, progress: "2", submittedAt: "2026-11-25T08:15:00Z" },
    { kind: "grade", boardTitle: "우주정거장", formTitle: "쿼터 보고서", pendingCount: 4, progress: "4", submittedAt: "2026-12-10T01:37:00Z" },
    { kind: "approve", boardTitle: "결재함", formTitle: "체험학습", progress: "1/3" },
  ];
  const deps = {
    getSchoolTodosForUser: async () => ({ items }),
    getCourseTodosForUser: async () => ({ items: [{ kind: "evaluation", syllabusTitle: "문학", evalStatus: "평가중" }] }),
  };

  test("진행 값 대신 채점할 제출·결재 단계로 내보내고, 종류별로 센다(2026-12-11 7차: '진행 2', '보드 2건')", async () => {
    const out = await getMyTodos.handler({ academyId: "a", seasonId: "s", user: { _id: "u" }, school: { _id: "sc" }, now: "2026-12-11T00:00:00Z", deps }, {});
    expect(out.items.map((item) => item.detail)).toEqual(["채점할 제출 2건", "채점할 제출 4건", "결재 1/3단계", undefined]);
    expect(out.items.some((item) => "progress" in item)).toBe(false);
    expect(out.summary.startsWith("채점 양식 2개(제출 6건) · 결재 1건 · 수업 평가 1건")).toBe(true);
    expect(out.display).toBe("채점 양식 2개(제출 6건) · 결재 1건 · 수업 평가 1건");
    expect(mustSayLines(out.mustSay)).toEqual([
      "채점할 제출: 6건(양식 2개)",
      "나의 보드 — 역할 토론: 채점할 제출 2건, 11월 25일(수) 제출부터 기다림",
      "우주정거장 — 쿼터 보고서: 채점할 제출 4건, 12월 10일(목) 제출부터 기다림",
    ]);
  });

  test("급한 차례 목록은 코드가 날짜와 함께 번호로 만든다(2026-12-11 9차: 근거 없는 '마감이 가까운', 번호 깨짐)", async () => {
    const out = await getMyTodos.handler({ academyId: "a", seasonId: "s", user: { _id: "u" }, school: { _id: "sc" }, now: "2026-12-11T00:00:00Z", deps }, {});
    expect(out.ordered).toBe(
      [
        "1. 채점: 「나의 보드」 「역할 토론」 채점할 제출 2건, 11월 25일(수) 제출부터 기다림",
        "2. 채점: 「우주정거장」 「쿼터 보고서」 채점할 제출 4건, 12월 10일(목) 제출부터 기다림",
        "3. 결재: 「결재함」 「체험학습」 결재 1/3단계",
        "4. 수업 평가 입력 1개 수업: 문학",
      ].join("\n")
    );
  });
});

test("채점은 양식 수와 제출 수를 따로 적는다(2026-12-11 8차: '채점할 제출 2건' 뒤에 2건·4건을 나열)", async () => {
  const { todoSummary } = await import("../defs/getMyTodos.tool.js");
  const board = [
    { kind: "grade", label: "채점", pending: 2 },
    { kind: "grade", label: "채점", pending: 4 },
    { kind: "approve", label: "결재" },
  ];
  expect(todoSummary(board, [{ label: "평가" }])).toBe("채점 양식 2개(제출 6건) · 결재 1건 · 수업 평가 1건");
});
