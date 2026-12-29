/**
 * 감사 로그 열람: 날짜 범위는 DB 조회에서 거르고(최근 200건 안에서만 거르지 않는다),
 * 기록한 사람의 이름을 붙이며, 읽을 수 없는 날짜는 거절한다. 메모리 Mongo로 실제 조회를 본다.
 */
import { AlterAuditLog } from "../../src/models/AlterAuditLog.js";
import { User } from "../../src/models/index.js";
import { AUDIT_PAGE_LIMIT, recordAlterAudit, viewAlterAudits } from "../../src/services/alterAudit.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const owner = { _id: "owner-1", auth: "owner" };
let teacher;

beforeAll(async () => {
  await startEvalMongo();
  teacher = await User(academyId).create({ userId: "audit1", userName: "감사교사", auth: "member", academyId });
});
afterAll(stopEvalMongo);
beforeEach(() => AlterAuditLog(academyId).deleteMany({}));

const days = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);

describe("audit view on a real store", () => {
  test("질문 글을 담을 칸이 없다", async () => {
    await AlterAuditLog(academyId).create({ expiresAt: days(-1), academyId, decision: "execute", query: "가학생 상담", maskedQuery: "가학생 상담" });
    expect(JSON.stringify(await AlterAuditLog(academyId).find({}).lean())).not.toContain("가학생");
  });

  test("the date range is applied in the query, not only to the newest rows", async () => {
    await recordAlterAudit({ academyId, userId: String(teacher._id), skillId: "old", decision: "execute", createdAt: days(20) });
    const recent = Array.from({ length: AUDIT_PAGE_LIMIT }, (_, i) => ({
      academyId,
      userId: "x",
      skillId: "new",
      decision: "execute",
      createdAt: days(1 + i / 1000),
    }));
    for (const row of recent) await recordAlterAudit(row);

    const old = await viewAlterAudits({
      user: owner,
      academyId,
      queryAcademyId: academyId,
      from: days(21).toISOString(),
      to: days(19).toISOString(),
    });
    expect(old.records.map((row) => row.skillId)).toEqual(["old"]);
    expect(old.records[0].userName).toBe("감사교사");
    expect(old.truncated).toBe(false);

    const all = await viewAlterAudits({ user: owner, academyId, queryAcademyId: academyId });
    expect(all.truncated).toBe(true);
    expect(all.records.length).toBeLessThanOrEqual(AUDIT_PAGE_LIMIT + 1);
    expect(all.records[0].skillId).not.toBe("old");
  });

  test("턴 기록은 따로 읽어 보통 기록의 최신 한도를 채우지 않는다(#875)", async () => {
    await recordAlterAudit({ academyId, userId: "x", skillId: "web_search", decision: "execute", createdAt: days(2) });
    for (let i = 0; i < AUDIT_PAGE_LIMIT; i += 1) {
      await recordAlterAudit({ academyId, userId: "x", skillId: "agent", kind: "chat", decision: "trace", stages: [{ name: "loop", ms: 10, modelCalls: 1 }], createdAt: days(1 - i / 10000) });
    }
    const plain = await viewAlterAudits({ user: owner, academyId, queryAcademyId: academyId });
    expect(plain.records.map((row) => row.skillId)).toEqual(["web_search"]);
    const traces = await viewAlterAudits({ user: owner, academyId, queryAcademyId: academyId, traces: true });
    expect(traces.records).toHaveLength(AUDIT_PAGE_LIMIT);
    expect(traces.records[0].stages[0]).toMatchObject({ name: "loop", modelCalls: 1 });
  });

  test("an unreadable date is refused", async () => {
    await expect(
      viewAlterAudits({ user: owner, academyId, queryAcademyId: academyId, from: "not-a-date" })
    ).rejects.toMatchObject({ status: 400 });
  });
});
