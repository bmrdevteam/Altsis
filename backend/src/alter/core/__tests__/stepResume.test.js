import { buildPlan } from "../stepPlan.js";
import { CLAIM_STALE_MS, claimNext, finishTurn, inProgress, isServerWriteTurn, recordCard, resumeMessage, savedTarget, serverWriteTurn } from "../stepResume.js";

const own = "공지 글 쓰고 다시 보여 주고 공개로 바꿔 줘";
const kinds = { show_post: "read", write_post: "write" };
const makePlan = (now) =>
  buildPlan({
    steps: [
      { tool: "show_post", purpose: "저장한 글 보여 주기", quote: "다시 보여 주고" },
      { tool: "write_post", purpose: "공개로 바꾸기", quote: "공개로 바꿔 줘" },
    ],
    own,
    toolKind: (name) => kinds[name] || null,
    now,
  }).plan;

describe("남은 단계 이어 하기(#866 2차)", () => {
  const now = Date.parse("2026-12-13T10:00:00Z");

  it("저장 대상은 종류와 id만 받는다", () => {
    expect(savedTarget({ kind: "post", id: "a".repeat(24), title: "x" })).toEqual({ kind: "post", id: "a".repeat(24) });
    expect(savedTarget({ kind: "post", id: "../x" })).toBeNull();
    expect(savedTarget({ kind: "Post!", id: "a" })).toBeNull();
    expect(savedTarget(null)).toBeNull();
  });

  it("처음 카드가 저장되면 대상을 남기고, 단계를 맡으면 다른 턴은 기다린다", () => {
    const saved = recordCard(makePlan(now), { ok: true, saved: { kind: "post", id: "p1" } });
    expect(saved.saved).toEqual({ kind: "post", id: "p1" });
    const first = claimNext(saved, now);
    expect(first.step.n).toBe(1);
    expect(first.expected).toEqual({ planId: saved.id, resumes: 0 });
    expect(first.plan).toMatchObject({ resumes: 1, current: 1 });
    expect(inProgress(first.plan, now + 1000)).toBe(true);
    expect(claimNext(first.plan, now + 1000)).toBeNull();
    // 이어 한 턴이 멈춰 오래 지나면 같은 단계를 다시 맡을 수 있다.
    expect(claimNext(first.plan, now + CLAIM_STALE_MS + 1).step.n).toBe(1);
  });

  it("카드 없이 끝난 읽기 단계는 완료, 카드를 못 낸 쓰기 단계는 실패로 닫는다", () => {
    const claimed = claimNext(makePlan(now), now).plan;
    const read = finishTurn(claimed, 1, { issued: false, ok: true });
    expect(read.steps[0].status).toBe("done");
    expect(read.current).toBeUndefined();
    const second = claimNext(read, now).plan;
    const failed = finishTurn(second, 2, { issued: false, ok: true });
    expect(failed.steps[1].status).toBe("failed");
    expect(failed.state).toBe("closed");
    // 카드를 냈으면 카드를 누를 때 적는다.
    expect(finishTurn(second, 2, { issued: true, ok: true })).toBe(second);
  });

  it("이어 한 턴의 카드를 누르면 그 단계를 적고, 실패면 뒤 단계를 건너뛴다", () => {
    const claimed = claimNext(makePlan(now), now).plan;
    const done = recordCard(claimed, { n: 1, ok: true, saved: { kind: "post", id: "p2" } });
    expect(done.steps[0].status).toBe("done");
    expect(done.saved).toEqual({ kind: "post", id: "p2" });
    expect(done.current).toBeUndefined();
    const failed = recordCard(claimed, { n: 1, ok: false });
    expect(failed.steps.map((one) => one.status)).toEqual(["failed", "skipped"]);
  });

  it("메시지는 저장해 둔 값으로만 만든다", () => {
    const plan = recordCard(makePlan(now), { ok: true, saved: { kind: "post", id: "p1" } });
    const { step } = claimNext(plan, now);
    const text = resumeMessage({ request: "공지 글 쓰고 다시 보여 주고 공개로 바꿔 줘\n붙여 넣은 글", plan, step });
    expect(text).toContain("1/2");
    expect(text).toContain('"다시 보여 주고"(show_post)');
    expect(text).toContain("post id p1");
    expect(text).not.toContain("붙여 넣은 글");
  });

  it("이어 하는 턴의 쓰기 상태는 서버가 만든 것만 인정한다", () => {
    const turn = serverWriteTurn({ cardId: "c".repeat(32), n: 1 });
    expect(isServerWriteTurn(turn)).toBe(true);
    expect(isServerWriteTurn(JSON.parse(JSON.stringify(turn)))).toBe(false);
    expect(isServerWriteTurn({ issued: false, planRef: { cardId: "x", n: 1 } })).toBe(false);
  });
});
