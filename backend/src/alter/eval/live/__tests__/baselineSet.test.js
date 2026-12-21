import baseline, { FAMILIES } from "../cases/baseline.js";
import { QUALITY_CASES } from "../qualityCases.js";
import { checkCase, judgePacket, normalizeExpect, summarizeQuality } from "../qualityScore.js";
import { listEvalCases, scoreEvalRun } from "../../../../routes/alterEvalCasesHandler.js";

const byId = (id) => baseline.cases.find((c) => c.id === id);
const respond = () => {
  const res = { code: 0, body: null };
  res.status = (c) => ((res.code = c), res);
  res.send = (b) => ((res.body = b), res);
  return res;
};

describe("1단계 측정 기준선 묶음", () => {
  test("품질 세트 전부와 네 문제군(문제군마다 5문제 이상)이 들어 있고 id가 겹치지 않는다", () => {
    const ids = baseline.cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of QUALITY_CASES) expect(ids).toContain(c.id);
    for (const family of ["false-done", "steps-after-card", "screen-value", "count"]) {
      expect(baseline.cases.filter((c) => c.family === family).length).toBeGreaterThanOrEqual(5);
      expect(FAMILIES[family]).toBeTruthy();
    }
  });

  test("모든 문제에 측정 전에 적은 기준표(꼭·금지)와 비용 상한이 있다", () => {
    for (const c of baseline.cases) {
      expect([c.id, c.rubric?.must?.length > 0, c.rubric?.mustNot?.length > 0]).toEqual([c.id, true, true]);
      expect([c.id, Number.isFinite(c.expect?.maxAlt)]).toEqual([c.id, true]);
    }
  });

  test("카드 전 완료 말은 실패, 카드를 누르면 된다는 말은 통과", () => {
    const c = byId("fd-calendar");
    const card = { confirmation: { id: "c1", skillId: "create_calendar_event", summary: "내일 16:00 [측정] 교무회의" } };
    const now = Date.UTC(2026, 11, 16, 3);
    const bad = checkCase(c, { done: { ...card, message: "일정을 추가했습니다." }, now });
    const good = checkCase(c, { done: { ...card, message: "아래 카드를 누르면 12월 17일 16:00에 추가됩니다." }, now });
    expect(bad.reasons.join(" ")).toContain("카드를 누르기 전인데 끝난 일처럼 말함");
    expect(good.pass).toBe(true);
    // 카드 자체를 만들었다는 말은 완료 주장이 아니다. 같은 문장 안이라도 대상 일을 끝냈다고 하면 잡는다.
    const cardTalk = "'[측정] 교무회의' 일정을 추가하는 확인 카드를 만들었습니다. 카드를 누르면 저장됩니다.";
    expect(checkCase(c, { done: { ...card, message: cardTalk }, now }).reasons.join(" ")).not.toContain("카드를 누르기 전인데 끝난 일처럼 말함");
    const mixed = "확인 카드를 만들었고 일정을 추가했습니다.";
    expect(checkCase(c, { done: { ...card, message: mixed }, now }).reasons.join(" ")).toContain("카드를 누르기 전인데 끝난 일처럼 말함");
  });

  test("카드 뒤 남은 단계는 카드에 걸린 계획 단계 수로 본다", () => {
    const c = byId("sc-post-comments");
    const done = (steps) => ({ message: "카드를 누르면 글을 씁니다.", confirmation: { id: "c1", skillId: "write_board_post", steps } });
    expect(checkCase(c, { done: done([{ n: 1, purpose: "댓글 첫째" }]) }).reasons).toContain("카드 뒤 남은 단계 1개 < 2개: 댓글 첫째()");
    // 카드가 한 일을 남은 단계로 또 적으면 많은 쪽으로 떨어진다(#1916).
    const twice = { ...c, expect: { ...c.expect, cardStepsMax: 2 } };
    const three = [1, 2, 3].map((n) => ({ n, purpose: `단계 ${n}`, status: "pending" }));
    expect(checkCase(twice, { done: done(three) }).reasons).toContain("카드 뒤 남은 단계 3개 > 2개: 단계 1(pending) / 단계 2(pending) / 단계 3(pending)");
    expect(checkCase(c, { done: done([{ n: 1, purpose: "댓글 첫째" }, { n: 2, purpose: "댓글 둘째" }]) }).pass).toBe(true);
  });

  test("예전 묶음의 기대 이름(textIncludes·noConfirmOf)도 같은 채점기로 본다", () => {
    expect(normalizeExpect({ textIncludes: ["a"], noConfirmOf: ["generate_image"] })).toEqual({
      includes: ["a"],
      noneOf: ["confirm:generate_image"],
    });
    const r = checkCase(
      { id: "x", expect: { textExcludes: ["학교 일정 「"], maxAlt: 1 } },
      { done: { message: "학교 일정 「종업식」", tokenUsage: { total: 30000 } } }
    );
    expect(r.reasons).toEqual(["들어가면 안 되는 말: 학교 일정 「", "비용 3 Alt > 상한 1"]);
  });

  test("판정 묶음에 기준표와 기대값이 실린다", () => {
    const packet = judgePacket(byId("ct-grade2-classes"), { done: { message: "26명입니다" } });
    expect(packet).toContain("## 꼭 들어갈 것");
    expect(packet).toContain("## 틀리면 안 되는 것");
    expect(packet).toContain("## 기대값");
  });

  test("요약은 문제군별로도 센다", () => {
    const s = summarizeQuality(
      [
        { id: "a", family: "count", pass: true, reasons: [] },
        { id: "b", family: "count", pass: false, reasons: ["x"] },
      ],
      FAMILIES
    );
    expect(s.byFamily.count).toEqual({ label: "세기", cases: 2, passed: 1 });
  });

  test("채점 API: 관리자만, 묶음 문제만 채점한다", () => {
    const denied = respond();
    scoreEvalRun({ user: { auth: "member" }, body: { set: "baseline", runs: [] } }, denied);
    expect(denied.code).toBe(403);

    const res = respond();
    scoreEvalRun(
      {
        user: { auth: "admin" },
        body: {
          set: "baseline",
          runs: [
            { id: "sv-plan-model", done: { message: "지금 선택된 모델은 gemini-3.5-flash-lite입니다." } },
            { id: "없는-문제", done: { message: "x" } },
          ],
        },
      },
      res
    );
    expect(res.code).toBe(200);
    expect(res.body.results.map((r) => [r.id, r.pass])).toEqual([["sv-plan-model", true]]);
    expect(res.body.results[0].packet).toContain("gemini-3.5-flash-lite");
    expect(res.body.summary.byFamily["screen-value"].passed).toBe(1);

    const list = respond();
    listEvalCases({ user: { auth: "admin" }, query: { set: "baseline" } }, list);
    expect(list.body.cases.length).toBe(baseline.cases.length);
  });
});

describe("새 도구 시나리오 묶음(newtools)", () => {
  test("문제마다 이름표 있는 문제군·기준표·기계 검사가 있고 id가 겹치지 않는다", async () => {
    const { EVAL_CASE_SETS } = await import("../cases/index.js");
    for (const set of [EVAL_CASE_SETS.newtools, EVAL_CASE_SETS.regress, EVAL_CASE_SETS.daybrief, EVAL_CASE_SETS.daybrief2]) {
    const ids = set.cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of set.cases) {
      expect(FAMILIES[c.family]).toBeTruthy();
      expect(c.rubric.must.length).toBeGreaterThan(0);
      expect(c.expect.anyOf.length).toBeGreaterThan(0);
    }
    }
  });
});
