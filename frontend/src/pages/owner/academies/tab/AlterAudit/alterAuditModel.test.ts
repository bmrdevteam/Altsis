import {
  auditQuery,
  dayInput,
  decisionLabel,
  filterAudits,
  groupAuditsByDay,
  matchesPreset,
  percent,
  skillLabel,
  skillRows,
} from "./alterAuditModel";

describe("alter audit model", () => {
  test("labels", () => {
    expect(decisionLabel("deny")).toBe("거절");
    expect(decisionLabel("partial")).toBe("일부만 답함");
    expect(decisionLabel("weird")).toBe("weird");
    expect(decisionLabel()).toBe("-");
    expect(skillLabel("mcp:get_my_todos")).toBe("외부 AI · 내 할 일");
    expect(skillLabel("web_search")).toBe("웹 검색");
    expect(skillLabel("custom:abc")).toBe("custom:abc");
    expect(percent(0.256)).toBe("26%");
  });

  test("query drops empty values and covers the whole last day", () => {
    expect(auditQuery({})).toEqual({});
    const q = auditQuery({ academyId: "a1", fromDay: "2026-12-01", toDay: "2026-12-09" });
    expect(q.academyId).toBe("a1");
    expect(new Date(q.from as string).getTime()).toBe(new Date(2026, 11, 1).getTime());
    expect(new Date(q.to as string).getTime()).toBe(new Date(2026, 11, 10).getTime() - 1);
    expect(auditQuery({ fromDay: "12/01" })).toEqual({});
    expect(dayInput(7, new Date(2026, 11, 9, 15))).toBe("2026-12-02");
  });

  test("filter hides view rows unless asked and matches names", () => {
    const rows = [
      { createdAt: "1", decision: "execute", userName: "김교사", skillId: "web_search" },
      { createdAt: "2", decision: "view", userId: "admin" },
      { createdAt: "3", decision: "deny", skillId: "mcp:get_calendar", reasonCode: "FLAG_OFF" },
    ];
    expect(filterAudits(rows, { decision: "", text: "" })).toHaveLength(2);
    expect(filterAudits(rows, { decision: "view", text: "" })).toHaveLength(1);
    expect(filterAudits(rows, { decision: "", text: "김" })).toHaveLength(1);
    expect(filterAudits(rows, { decision: "", text: "flag" })).toHaveLength(1);
    expect(skillRows({ b: { calls: 1, denies: 0, denyRate: 0 }, a: { calls: 3, denies: 1, denyRate: 0.3 } })[0].id).toBe("a");
  });

  test("router shadow rows stay out of the default list (#871)", () => {
    const rows = [
      { createdAt: "1", decision: "execute", skillId: "web_search" },
      { createdAt: "2", decision: "shadow", skillId: "model-router", reasonCode: "SKILL_DIFF" },
    ];
    expect(filterAudits(rows, { decision: "", text: "" })).toHaveLength(1);
    expect(filterAudits(rows, { decision: "shadow", text: "" })).toHaveLength(1);
    expect(decisionLabel("shadow")).toBe("라우터 비교");
  });

  test("groups consecutive rows by local day and keeps order", () => {
    const at = (d: number, h: number) => new Date(2026, 11, d, h).toISOString();
    const groups = groupAuditsByDay([
      { createdAt: at(10, 15) },
      { createdAt: at(10, 9) },
      { createdAt: at(9, 20) },
      { createdAt: "bad" },
    ]);
    expect(groups.map((g) => [g.day, g.rows.length])).toEqual([
      ["2026-12-10", 2],
      ["2026-12-09", 1],
      ["날짜 없음", 1],
    ]);
    expect(groupAuditsByDay([])).toEqual([]);
  });

  test("preset matches only the exact range ending today", () => {
    const now = new Date(2026, 11, 10, 12);
    expect(matchesPreset("2026-12-04", "2026-12-10", 7, now)).toBe(true);
    expect(matchesPreset("2026-12-10", "2026-12-10", 1, now)).toBe(true);
    expect(matchesPreset("2026-12-04", "2026-12-09", 7, now)).toBe(false);
  });
});
