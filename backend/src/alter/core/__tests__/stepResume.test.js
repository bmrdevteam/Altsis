import { buildPlan } from "../stepPlan.js";
import { CLAIM_STALE_MS, claimNext, finishTurn, inProgress, isServerWriteTurn, recordCard, resumeLabel, resumeMessage, savedTarget, serverWriteTurn } from "../stepResume.js";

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
    // 대화에 남는 사용자 줄은 지시문이 아니라 짧은 이름이다(#1237).
    expect(resumeLabel({ plan, step })).toBe("남은 단계 이어 하기 1/2: 저장한 글 보여 주기");
  });

  it("이어 하는 턴의 쓰기 상태는 서버가 만든 것만 인정한다", () => {
    const turn = serverWriteTurn({ cardId: "c".repeat(32), n: 1 });
    expect(isServerWriteTurn(turn)).toBe(true);
    expect(isServerWriteTurn(JSON.parse(JSON.stringify(turn)))).toBe(false);
    expect(isServerWriteTurn({ issued: false, planRef: { cardId: "x", n: 1 } })).toBe(false);
  });
  describe("#1176 #1177 보여 주기 단계와 이미 된 단계", () => {
    const own2 = "글을 고쳐 줘. 수정된 본문을 그대로 보여주고, 그다음 내 수업 목록 보여 줘. 그 글을 공개로 바꿔 줘";
    const planOf = (steps) =>
      buildPlan({ steps, own: own2, toolKind: (name) => ({ get_my_courses: "read", write_post: "write" })[name] || null, isShow: (quote) => quote.includes("보여"), now }).plan;
    const steps = [
      { tool: "write_post", purpose: "수정된 본문 보여 주기", quote: "수정된 본문을 그대로 보여주고" },
      { tool: "get_my_courses", purpose: "수업 목록 보여 주기", quote: "내 수업 목록 보여 줘" },
      { tool: "write_post", purpose: "공개로 바꾸기", quote: "그 글을 공개로 바꿔 줘" },
    ];

    it("보여 주기만 시키는 단계는 쓰기 도구를 적어도 읽기다", () => {
      expect(planOf(steps).steps.map((step) => [step.kind, !!step.show])).toEqual([["read", true], ["read", true], ["write", false]]);
    });

    it("카드 결과에 다시 읽은 값을 실은 도구의 보여 주기 단계만 끝내고, 다른 것을 보여 주는 단계에서 멈춘다", () => {
      const plan = recordCard(planOf(steps), { ok: true, saved: { kind: "post", id: "p1" }, shown: ["write_post"] });
      expect(plan.steps.map((step) => step.status)).toEqual(["done", "pending", "pending"]);
      expect(plan.steps[0].note).toBe("저장 결과에 함께 보여 줌");
      expect(recordCard(planOf(steps), { ok: true, shown: ["manage_form"] }).steps[0].status).toBe("pending");
      expect(recordCard(planOf(steps), { ok: false, shown: ["write_post"] }).steps[0].status).toBe("pending");
    });

    it("이미 되어 있던 쓰기 단계는 카드 없이 완료로 적는다", () => {
      const claimed = claimNext(recordCard(planOf([steps[2]]), { ok: true }), now).plan;
      const done = finishTurn(claimed, 1, { issued: false, ok: true, same: true });
      expect(done.steps[0]).toMatchObject({ status: "done", note: "이미 되어 있어 다시 저장하지 않음" });
      expect(finishTurn(claimed, 1, { issued: false, ok: true }).steps[0].status).toBe("failed");
    });

    it("보여 주기 단계의 메시지는 저장 도구를 부르지 말라고 하고, 쓰기 단계는 앞 카드의 저장을 다시 하지 말라고 한다", () => {
      const plan = planOf(steps);
      expect(resumeMessage({ request: own2, plan, step: plan.steps[0] })).toContain("저장 도구는 부르지 마세요");
      expect(resumeMessage({ request: own2, plan, step: plan.steps[2] })).toContain("앞 확인 카드가 이미 한 저장은 다시 하지 마세요");
      const turn = serverWriteTurn({ cardId: "c1", n: 1 }, { stepKind: "read", homeItems: [{ toolName: "write_post", input: {} }] });
      expect(turn).toMatchObject({ planRef: { cardId: "c1", n: 1 }, stepKind: "read", planSaved: null });
      expect(isServerWriteTurn(turn)).toBe(true);
    });
  });
});

describe("따로 승인해 달라고 미룬 새 쓰기 (#1364)", () => {
  it("앞 저장 대상 대신 첫 턴에 준비한 입력을 준다", () => {
    const step = { n: 2, tool: "write_post", quote: "'[뮤즈] 둘째 글' 비공개로", kind: "write", fresh: true, input: { action: "create", title: "[뮤즈] 둘째 글" } };
    const text = resumeMessage({ request: "두 글 써 줘", plan: { steps: [{}, step], saved: { kind: "post", id: "p1" } }, step });
    expect(text).toContain("앞 카드와 따로 하는 새 쓰기");
    expect(text).toContain('"title":"[뮤즈] 둘째 글"');
    expect(text).not.toContain("post id p1");
  });
});

describe("한 단계 말에 일이 여럿일 때(#1494)", () => {
  it("쓰기 단계 메시지는 일마다 도구를 불러 한 카드에 담으라고 한다", () => {
    const plan = { steps: [{ n: 1, tool: "comment_post", kind: "write", quote: "댓글 'A'와 'B'를 순서대로 달아 줘" }] };
    const text = resumeMessage({ request: "글 쓰고 댓글 'A'와 'B'를 순서대로 달아 줘", plan, step: plan.steps[0] });
    expect(text).toContain("한 카드에 모두 담으세요");
  });
});
