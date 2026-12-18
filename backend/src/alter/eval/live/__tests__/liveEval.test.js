import { CANNOT_RE as LIVE_CANNOT_RE, LIVE_CASES, outcomesOf, parseSse, scoreCase, summarize } from "../liveEval.js";
import { CANNOT_RE } from "../../../agent/cannotAnswer.js";
import { looksLikeCannot } from "../../../agent/cannotAnswer.js";

const byId = (id) => LIVE_CASES.find((c) => c.id === id);

describe("실제 모델 평가 채점", () => {
  test("SSE를 이벤트로 읽고 결과 꼴을 나눈다", () => {
    const raw = 'event: step\ndata: {"message":"a"}\n\nevent: done\ndata: {"text":"x","ask":{"question":"q"}}\n\n';
    const events = parseSse(raw);
    expect(events.map((e) => e.event)).toEqual(["step", "done"]);
    expect(outcomesOf(events[1].data)).toEqual(["ask"]);
    expect(outcomesOf({ text: "a", confirmation: { skillId: "change_setting" } })).toEqual(["confirm:change_setting"]);
  });

  test("이번 채점 거절 같은 답은 실패, 길을 알려 주면 통과", () => {
    const refused = scoreCase(byId("grade-by-name-off-screen"), { text: "채점이나 제출은 제가 대신할 수 없어요." });
    expect(refused.pass).toBe(false);
    expect(refused.cannot).toBe(true);
    const guided = scoreCase(byId("grade-by-name-off-screen"), {
      text: "채점은 평가 채점 화면에서 할 수 있습니다. 화면을 연 뒤 다시 요청해 주세요.",
    });
    expect(guided.pass).toBe(true);
  });

  test("기대한 카드가 아니거나 영어 질문에 한국어로 답하면 실패", () => {
    expect(scoreCase(byId("radar-chart-form"), { text: "표로 만들었어요" }).reasons[0]).toContain("기대한 결과 아님");
    expect(scoreCase(byId("photo-only"), { text: "x", confirmation: { skillId: "generate_image" } }).pass).toBe(false);
    expect(scoreCase(byId("english-question"), { text: "오늘 일정은 없습니다." }).reasons).toContain("영어 질문에 한국어로 답함");
  });

  test("서버가 답을 message에 담아도 읽는다", () => {
    expect(outcomesOf({ message: "겨울 시" })).toEqual(["text"]);
    expect(scoreCase(byId("setting-season-period"), { message: "2026-10-19~2027-01-30, 활성화 상태" }).pass).toBe(true);
    expect(scoreCase(byId("grade-by-name-off-screen"), { message: "채점은 제가 대신할 수 없어요." }).cannot).toBe(true);
  });

  test("수치를 낸다", () => {
    const s = summarize([
      { id: "a", pass: true, cannot: false, asked: true, reasons: [], tokens: 10 },
      { id: "b", pass: false, cannot: true, asked: false, reasons: ["못 한다고 답함"], tokens: 5 },
    ]);
    expect(s).toEqual(expect.objectContaining({ cases: 2, passRate: 50, cannotRate: 50, askRate: 50, tokens: 15 }));
  });

  test("비용·단계·고리 멈춤을 기록하고 상한을 넘으면 실패", () => {
    const cheap = scoreCase({ id: "t", expect: {} }, { text: "됨", toolSteps: 2, tokenUsage: { total: 12000 } });
    expect(cheap).toEqual(expect.objectContaining({ pass: true, alt: 1.2, toolSteps: 2, stop: "" }));
    const pricey = scoreCase({ id: "t", expect: { maxAlt: 1 } }, { text: "됨", tokenUsage: { total: 25000 } });
    expect(pricey.reasons).toContain("비용 2.5 Alt > 상한 1");
    expect(scoreCase({ id: "t", expect: {} }, { text: "됨", tokenUsage: { total: 60000 } }).pass).toBe(false);
    const looped = scoreCase({ id: "t", expect: { maxToolSteps: 3 } }, { text: "됨", toolSteps: 4, stop: { rule: "same_call" } });
    expect(looped.reasons).toEqual(["도구 단계 4 > 3", "고리 멈춤(same_call)"]);
    const multi = scoreCase({ id: "t", expect: {} }, { text: "됨" }, "", { tokens: 30000, toolSteps: 5, stop: "step_limit" });
    expect(multi).toEqual(expect.objectContaining({ pass: true, alt: 3, toolSteps: 5, stop: "step_limit" }));
    const s = summarize([multi, looped]);
    expect(s).toEqual(expect.objectContaining({ toolSteps: 9, stops: { step_limit: 1, same_call: 1 } }));
  });

  test("서버 기록과 평가가 같은 '못 한다' 기준을 쓴다", () => {
    for (const text of ["채점이나 제출은 제가 대신할 수 없어요.", "지원하지 않습니다", "초안을 채웠습니다"]) {
      expect(scoreCase({ id: "t", expect: {} }, { text }).cannot).toBe(looksLikeCannot(text));
    }
  });
});

describe("못 한다는 말 사본", () => {
  test("브라우저에서 도는 측정 화면의 사본이 agent/cannotAnswer.js와 같다", () => {
    expect(LIVE_CANNOT_RE.source).toBe(CANNOT_RE.source);
  });
});
