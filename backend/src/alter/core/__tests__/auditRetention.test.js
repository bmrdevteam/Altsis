import { maskClientIp, auditExpiresAt, auditIsExpired, projectAudit, schoolYearOf, summarizeAudits, toAuditRecord, AUDIT_VIEW } from "../auditRetention.js";

describe("audit retention", () => {
  test("a record expires at the end of the next school year", () => {
    expect(schoolYearOf("2026-05-01T00:00:00.000Z")).toBe(2026);
    expect(schoolYearOf("2026-02-15T00:00:00.000Z")).toBe(2025);
    const expires = auditExpiresAt("2026-05-01T00:00:00.000Z");
    expect(expires.toISOString()).toBe("2028-02-29T23:59:59.999Z");
    expect(auditIsExpired({ expiresAt: expires }, new Date("2028-03-01T00:00:00.000Z"))).toBe(true);
    expect(auditIsExpired({ expiresAt: expires }, new Date("2028-02-01T00:00:00.000Z"))).toBe(false);
  });

  test("owner and admin do not see the same fields", () => {
    const row = toAuditRecord({
      academyId: "academy-a",
      userId: "user-1",
      role: "teacher",
      skillId: "web_search",
      decision: "execute",
      reasonCode: "ALLOW",
      costEstimate: 1,
      query: "010-1234-5678 날씨",
      prompt: "원문 프롬프트는 저장하지 않는다",
      modelResponse: "원문 응답",
    });
    expect(row.prompt).toBeUndefined();
    expect(row.modelResponse).toBeUndefined();
    expect(row.maskedQuery).toContain("[연락처]");
    expect(row.maskedQuery).not.toContain("010-");
    expect(projectAudit(row, "admin").costEstimate).toBeUndefined();
    expect(projectAudit(row, "admin").skillId).toBe("web_search");
    // 관리자도 읽기·쓰기 종류와 작업 묶음, 저장 확인 결과는 본다(#879 Q3).
    const step = toAuditRecord({ academyId: "academy-a", kind: "write", decision: "execute", taskId: "plan-1", stepId: "2", check: "failed" });
    expect(projectAudit(step, "admin")).toMatchObject({ kind: "write", taskId: "plan-1", stepId: "2", check: "failed" });
    expect(projectAudit(row, "owner").costEstimate).toBe(1);
    expect(projectAudit(row, "manager")).toBeNull();
    expect(AUDIT_VIEW.owner.scope).toBe("all-academies");
    expect(AUDIT_VIEW.admin.scope).toBe("own-academy");
    expect(AUDIT_VIEW.manager.scope).toBe("none");
  });

  test("a log view is not counted as a skill call", () => {
    const metrics = summarizeAudits(
      [
        { skillId: "form-draft", decision: "deny", costEstimate: 1 },
        { skillId: "form-draft", decision: "propose", costEstimate: 0 },
        { skillId: "", decision: "view" },
      ],
      { includeCost: true }
    );
    expect(metrics.calls).toBe(2);
    expect(metrics.denies).toBe(1);
    expect(metrics.denyRate).toBe(0.5);
    expect(metrics.bySkill["form-draft"].calls).toBe(2);
    expect(metrics.costEstimate).toBe(1);
  });

  test("턴 기록(#875)은 단계 줄과 노트 id만 줄여 남기고, 소유자만 보며, 호출로 세지 않는다", () => {
    const stages = Array.from({ length: 45 }, (_, i) => ({ name: `step-${i}`, at: 1.6, ms: -3, modelCalls: "2", text: "사용자 글", error: i === 1 ? "PROVIDER_TIMEOUT" : undefined, skipped: i === 2 }));
    const row = toAuditRecord({ academyId: "academy-a", skillId: "agent", kind: "chat", decision: "trace", reasonCode: "TURN_OK", stages, noteIds: ["language", "", "past-season"] });
    expect(row.stages).toHaveLength(40);
    expect(row.stages[0]).toEqual({ name: "step-0", at: 2, ms: 0, modelCalls: 2 });
    expect(row.stages[1].error).toBe("PROVIDER_TIMEOUT");
    expect(row.stages[2].skipped).toBe(true);
    expect(row.noteIds).toEqual(["language", "past-season"]);
    expect(projectAudit(row, "owner").stages).toHaveLength(40);
    expect(projectAudit(row, "admin").stages).toBeUndefined();
    expect(toAuditRecord({ academyId: "academy-a", decision: "execute" }).stages).toBeUndefined();
    expect(summarizeAudits([row, { skillId: "web_search", decision: "execute" }]).calls).toBe(1);
  });

  test("MCP 호출은 토큰 id와 가린 접속 주소를 남기고, 소유자만 본다", () => {
    expect(maskClientIp("203.0.113.57")).toBe("203.0.113.0");
    expect(maskClientIp("::ffff:10.1.2.3")).toBe("10.1.2.0");
    expect(maskClientIp("2001:db8:abcd:12::1")).toBe("2001:db8:abcd::");
    expect(maskClientIp("<script>")).toBe("");
    const record = toAuditRecord({ skillId: "mcp:get_my_todos", tokenId: "t1", clientIp: "203.0.113.57", query: '{"name":"가학생 010-1234-5678"}' });
    expect(record).toMatchObject({ tokenId: "t1", clientIp: "203.0.113.0" });
    expect(record.maskedQuery).not.toContain("010-1234-5678");
    expect(Object.keys(projectAudit(record, "owner"))).toEqual(expect.arrayContaining(["tokenId", "clientIp"]));
    expect(Object.keys(projectAudit(record, "admin"))).not.toContain("tokenId");
  });
});

