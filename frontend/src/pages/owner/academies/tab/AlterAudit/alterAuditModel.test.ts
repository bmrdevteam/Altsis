import {
  auditQuery,
  checkLabel,
  dayInput,
  decisionLabel,
  filterAudits,
  groupAuditsByDay,
  groupAuditsByTask,
  matchesPreset,
  percent,
  reasonLabel,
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

  test("스킬 id와 사유 코드를 화면 말로 적는다", () => {
    expect(skillLabel("document-draft")).toBe("문서 초안");
    expect(skillLabel("syllabus-draft")).toBe("수업 계획 초안");
    expect(skillLabel("document-review")).toBe("문서 점검");
    expect(skillLabel("agent")).toBe("에이전트");
    // 판정을 되풀이하는 코드는 보이지 않는다
    expect(reasonLabel({ decision: "execute", reasonCode: "ALLOW" })).toBe("");
    expect(reasonLabel({ decision: "propose", reasonCode: "before_execute" })).toBe("");
    expect(reasonLabel({ decision: "deny", reasonCode: "ROLE_DENIED" })).toBe("권한 없음");
    expect(reasonLabel({ decision: "deny", reasonCode: "MCP_LIMIT" })).toBe("MCP_LIMIT");
    expect(reasonLabel({ decision: "shadow", reasonCode: "SKILL_DIFF" })).toBe("SKILL_DIFF");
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

  test("filters by read, write, deny and unconfirmed saves (#879)", () => {
    const rows = [
      { createdAt: "1", decision: "allow", kind: "read", skillId: "get_calendar" },
      { createdAt: "2", decision: "execute", kind: "write", skillId: "write_post", check: "failed" },
      { createdAt: "3", decision: "deny", kind: "write", skillId: "manage_board" },
      { createdAt: "4", decision: "execute", kind: "write", skillId: "create_activity", check: "ok" },
    ];
    const pick = (kind: string) => filterAudits(rows, { decision: "", text: "", kind }).map((row) => row.createdAt);
    expect(pick("")).toEqual(["1", "2", "3", "4"]);
    expect(pick("read")).toEqual(["1"]);
    expect(pick("write")).toEqual(["2", "3", "4"]);
    expect(pick("deny")).toEqual(["3"]);
    expect(pick("unconfirmed")).toEqual(["2"]);
    expect(checkLabel("failed")).toBe("확인 안 됨");
    expect(checkLabel("error")).toBe("확인 못 함");
    expect(checkLabel("ok")).toBe("확인됨");
    expect(checkLabel("none")).toBe("");
    expect(decisionLabel("recheck")).toBe("다시 확인");
  });

  test("groups planned steps by task, newest task first, steps in order (#879)", () => {
    const at = (h: number) => new Date(2026, 11, 14, h).toISOString();
    const tasks = groupAuditsByTask([
      { createdAt: at(15), taskId: "b", stepId: "1" },
      { createdAt: at(14), taskId: "a", stepId: "2" },
      { createdAt: at(13), taskId: "b", stepId: "0" },
      { createdAt: at(12) },
      { createdAt: at(11), taskId: "a", stepId: "0" },
    ]);
    expect(tasks.map((task) => [task.taskId, task.rows.map((row) => row.stepId)])).toEqual([
      ["b", ["0", "1"]],
      ["a", ["0", "2"]],
    ]);
    expect(groupAuditsByTask([{ createdAt: at(1) }])).toEqual([]);
  });
});
