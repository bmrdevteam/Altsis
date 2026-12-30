/**
 * Alter 감사 로그 읽기(#1098): 학원 관리자만, 지금 학원만, 한국 날짜 하루 단위, 질문 원문 없이.
 */
import tool, { auditRange } from "../defs/readAlterAudits.tool.js";

const rows = [
  { createdAt: "2026-12-14T13:20:00Z", userName: "관리자뮤즈", role: "admin", skillId: "manage_form", decision: "execute", reasonCode: "ALLOW", maskedQuery: "양식 만들어 줘", check: "ok" },
  { createdAt: "2026-12-14T13:10:00Z", userName: "관리자피클", role: "admin", skillId: "agent", kind: "answer", decision: "deny", reasonCode: "SCOPE_DENIED", maskedQuery: "다른 학교" },
  { createdAt: "2026-12-14T13:05:00Z", userName: "관리자뮤즈", role: "admin", skillId: "manage_registrations", decision: "propose", reasonCode: "ALLOW", check: "failed" },
  { createdAt: "2026-12-14T13:00:00Z", userName: "관리자뮤즈", decision: "view", reasonCode: "AUDIT_VIEW" },
];

const confirmRows = [
  { createdAt: "2026-12-14T13:30:00Z", userName: "관리자뮤즈", skillId: "manage_form", stage: "write", state: "pending" },
  { createdAt: "2026-12-14T12:30:00Z", userName: "관리자피클", skillId: "manage_course", stage: "write", state: "consumed" },
  { createdAt: "2026-12-14T11:30:00Z", userName: "관리자피클", skillId: "manage_course", stage: "write", state: "expired" },
];

const run = (user, args = {}, confirmations = async () => ({ records: confirmRows, all: confirmRows, pending: confirmRows.slice(0, 1) })) => {
  const calls = [];
  const ctx = {
    user,
    academyId: "acad1",
    deps: { viewAlterAudits: async (input) => (calls.push(input), { records: rows }), viewAlterConfirmations: confirmations },
  };
  return tool.handler(ctx, args).then((out) => ({ out, calls }));
};

describe("read_alter_audits(#1098)", () => {
  test("학원 관리자는 지금 학원의 그날 기록을 이름·시각·작업·판정으로 받고, 질문 원문은 받지 않는다", async () => {
    const { out, calls } = await run({ _id: "u", auth: "admin" }, { day: "2026-12-14" });
    expect(calls[0]).toMatchObject({ academyId: "acad1", queryAcademyId: "acad1", from: "2026-12-13T15:00:00.000Z", to: "2026-12-14T14:59:59.999Z" });
    expect(out.total).toBe(3);
    expect(out.counts).toEqual({ 실행: 1, 거절: 1, 제안: 1 });
    expect(out.rows[0]).toBe("12-14 22:20 · 관리자뮤즈 · admin · 관리자 양식 · 실행 · ALLOW · 저장 확인 ok");
    expect(JSON.stringify(out)).not.toContain("양식 만들어 줘");
    expect(out.summary).toContain("Alter 감사 기록 3건");
  });

  test("확인 요청(확인 카드)을 상태별 건수·지금 대기 중·최근 목록으로 함께 받는다(#1098 재검증)", async () => {
    const { out } = await run({ auth: "admin" }, { day: "2026-12-14" });
    expect(out.confirmations).toMatchObject({ total: 3, counts: { "대기 중": 1, 승인: 1, "기한 지남": 1 }, pendingNow: 1 });
    expect(out.confirmations.pendingRows[0]).toBe("12-14 22:30 · 관리자뮤즈 · manage_form · write · 대기 중");
    expect(out.summary).toContain("확인 요청(확인 카드) 2026-12-14: 3건(대기 중 1, 승인 1, 기한 지남 1). 날짜와 상관없이 지금 대기 중인 확인 요청 1건.");
  });

  test("확인 요청을 못 읽으면 없다고 하지 않는다", async () => {
    const { out } = await run({ auth: "admin" }, {}, async () => {
      throw new Error("db");
    });
    expect(out.confirmations).toEqual({ unread: true });
    expect(out.summary).toContain("확인 요청 기록은 읽지 못했습니다");
  });

  test("거르기: 거절, 쓰기, 저장 확인 안 됨", async () => {
    expect((await run({ auth: "admin" }, { filter: "deny" })).out.total).toBe(1);
    expect((await run({ auth: "admin" }, { filter: "write" })).out.total).toBe(2);
    expect((await run({ auth: "admin" }, { filter: "unconfirmed" })).out.rows[0]).toContain("학기 등록");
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

  test("학원 관리자 채팅 턴에만 싣는다", () => {
    expect(tool.include({ mode: "chat", auditReader: true })).toBe(true);
    expect(tool.include({ mode: "chat" })).toBe(false);
    expect(tool.include({ mode: "schedule", auditReader: true })).toBe(false);
    expect(tool.include({ includeTriggerTool: true, auditReader: true })).toBe(false);
  });
});

describe("확인 카드 상태(#1098)", () => {
  const now = new Date("2026-12-14T13:00:00Z");
  test("취소·승인·기한 지남·대기 중", async () => {
    const { confirmationState } = await import("../../../services/alterConfirmations.js");
    expect(confirmationState({ status: "cancelled" }, now)).toBe("cancelled");
    expect(confirmationState({ status: "cancelled", closedBy: "revised" }, now)).toBe("revised");
    expect(confirmationState({ consumed: true, status: "pending" }, now)).toBe("consumed");
    expect(confirmationState({ status: "pending", expiresAt: "2026-12-14T12:00:00Z" }, now)).toBe("expired");
    expect(confirmationState({ status: "pending", expiresAt: "2026-12-14T14:00:00Z" }, now)).toBe("pending");
  });
});

describe("감사 로그 총계는 기간 전체를 센 값(#1924)", () => {
  test("목록이 최근 기록만 있어도 총계·판정별 수는 tally로, 열린 카드는 따로 센 수로", async () => {
    const ctx = {
      user: { _id: "u", auth: "admin" },
      academyId: "acad1",
      deps: {
        viewAlterAudits: async (input) => {
          expect(input).toMatchObject({ skipViews: true, tally: true });
          return { records: rows.slice(0, 2), tally: { execute: 165, propose: 26, deny: 2 } };
        },
        viewAlterConfirmations: async () => ({ records: confirmRows, all: confirmRows, pending: confirmRows.slice(0, 1), pendingTotal: 52 }),
      },
    };
    const out = await tool.handler(ctx, { day: "2026-12-14" });
    expect(out.total).toBe(193);
    expect(out.counts).toEqual({ 실행: 165, 제안: 26, 거절: 2 });
    expect(out.confirmations.pendingNow).toBe(52);
    const writes = await tool.handler(ctx, { day: "2026-12-14", filter: "write" });
    expect(writes.total).toBe(191);
  });

  test("내 기록만(mine)은 내 userId로 거르고 총계도 나로 센다, 총계에 기준 시각과 늘어난 까닭을 밝힌다(#1924)", async () => {
    const seen = [];
    const ctx = {
      user: { _id: "me", auth: "admin" },
      academyId: "acad1",
      deps: {
        viewAlterAudits: async (input) => (seen.push(input), { records: [{ ...rows[0], userId: "me" }, { ...rows[1], userId: "other" }], tally: { execute: 13 } }),
        viewAlterConfirmations: async () => ({ records: [], all: [], pending: [] }),
      },
    };
    const out = await tool.handler(ctx, { day: "2026-12-14", mine: true });
    expect(seen[0].tallyUserId).toBe("me");
    expect(out.rows).toHaveLength(1);
    expect(out.total).toBe(13);
    expect(out.summary).toMatch(/내 Alter 감사 기록 13건/);
    expect(out.summary).toMatch(/앞 답이 틀린 것이 아님/);
  });
});
