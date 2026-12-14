/**
 * Alter 감사 로그 읽기(#1098): 학원 관리자만, 지금 학원만, 한국 날짜 하루 단위, 질문 원문 없이.
 */
import tool, { auditRange } from "../defs/readAlterAudits.tool.js";
import { boardWorkFamilies } from "../../routing/rules/intent.js";

const rows = [
  { createdAt: "2026-12-14T13:20:00Z", userName: "관리자뮤즈", role: "admin", skillId: "manage_form", decision: "execute", reasonCode: "ALLOW", maskedQuery: "양식 만들어 줘", check: "ok" },
  { createdAt: "2026-12-14T13:10:00Z", userName: "관리자피클", role: "admin", skillId: "agent", kind: "answer", decision: "deny", reasonCode: "SCOPE_DENIED", maskedQuery: "다른 학교" },
  { createdAt: "2026-12-14T13:05:00Z", userName: "관리자뮤즈", role: "admin", skillId: "manage_registrations", decision: "propose", reasonCode: "ALLOW", check: "failed" },
  { createdAt: "2026-12-14T13:00:00Z", userName: "관리자뮤즈", decision: "view", reasonCode: "AUDIT_VIEW" },
];

const run = (user, args = {}) => {
  const calls = [];
  const ctx = {
    user,
    academyId: "acad1",
    deps: { viewAlterAudits: async (input) => (calls.push(input), { records: rows }) },
  };
  return tool.handler(ctx, args).then((out) => ({ out, calls }));
};

describe("read_alter_audits(#1098)", () => {
  test("학원 관리자는 지금 학원의 그날 기록을 이름·시각·작업·판정으로 받고, 질문 원문은 받지 않는다", async () => {
    const { out, calls } = await run({ _id: "u", auth: "admin" }, { day: "2026-12-14" });
    expect(calls[0]).toMatchObject({ academyId: "acad1", queryAcademyId: "acad1", from: "2026-12-13T15:00:00.000Z", to: "2026-12-14T14:59:59.999Z" });
    expect(out.total).toBe(3);
    expect(out.counts).toEqual({ 실행: 1, 거절: 1, 제안: 1 });
    expect(out.rows[0]).toBe("12-14 22:20 · 관리자뮤즈 · admin · manage_form · 실행 · ALLOW · 저장 확인 ok");
    expect(JSON.stringify(out)).not.toContain("양식 만들어 줘");
    expect(out.summary).toContain("Alter 감사 기록 3건");
  });

  test("거르기: 거절, 쓰기, 저장 확인 안 됨", async () => {
    expect((await run({ auth: "admin" }, { filter: "deny" })).out.total).toBe(1);
    expect((await run({ auth: "admin" }, { filter: "write" })).out.total).toBe(2);
    expect((await run({ auth: "admin" }, { filter: "unconfirmed" })).out.rows[0]).toContain("manage_registrations");
  });

  test("학원 관리자가 아니면 읽지 않는다", async () => {
    for (const auth of ["manager", "member", ""]) {
      const { out, calls } = await run({ auth });
      expect(out.error).toContain("학원 관리자만");
      expect(calls).toHaveLength(0);
    }
  });

  test("날짜가 없으면 한국 시각 오늘", () => {
    const range = auditRange({}, new Date("2026-12-14T16:30:00Z"));
    expect(range.label).toBe("2026-12-15");
    expect(range.from.toISOString()).toBe("2026-12-14T15:00:00.000Z");
  });

  test("감사 로그를 물으면 이 도구 갈래가 열린다", () => {
    expect(boardWorkFamilies({ message: "오늘 관리자 작업 감사 로그를 확인해줘" })).toContain("audit");
    expect(boardWorkFamilies({ message: "Alter 작업 감사 로그에서 최근 관리자 작업 기록을 조회해줘" })).toContain("audit");
    expect(boardWorkFamilies({ message: "내일 일정 알려 줘" })).not.toContain("audit");
  });
});
