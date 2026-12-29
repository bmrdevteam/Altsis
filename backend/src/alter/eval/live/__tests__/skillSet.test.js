import { EVAL_CASE_SETS } from "../cases/index.js";
import { FAMILIES } from "../cases/baseline.js";
import { checkCase, draftTextOf } from "../qualityScore.js";

const skill = EVAL_CASE_SETS.skill.cases;
const agent = EVAL_CASE_SETS["skill-agent"].cases;

describe("스킬 측정 묶음(계획 5단계)", () => {
  test("묶음마다 다른 묶음과 같은 꼴({ scoring, cases })이다(측정 서버가 file.cases를 읽는다)", () => {
    for (const [name, set] of Object.entries(EVAL_CASE_SETS)) expect([name, Array.isArray(set?.cases)]).toEqual([name, true]);
  });

  test("스킬마다 4문제(넉넉 2·모자람 1·다듬기 1)부터(이슈에서 온 문제는 더함), id가 겹치지 않고 비용 상한과 기준표가 있다", () => {
    const bySkill = {};
    for (const c of skill) {
      bySkill[c.skill] = (bySkill[c.skill] || 0) + 1;
      expect([c.id, Number.isFinite(c.expect?.maxAlt), Boolean(c.rubric?.must?.length), Boolean(FAMILIES[c.family])]).toEqual([c.id, true, true, true]);
      expect(c.context?.pageType).toBeTruthy();
    }
    expect(Object.values(bySkill).every((n) => n >= 4)).toBe(true);
    expect(new Set(skill.map((c) => c.id)).size).toBe(skill.length);
    expect(skill.filter((c) => c.id.endsWith("-thin")).length).toBe(Object.keys(bySkill).length);
  });

  test("같은 문제를 에이전트로 보내는 묶음은 id·모드만 다르다", () => {
    expect(agent).toHaveLength(skill.length);
    expect(agent.every((c, i) => c.skill === "agent" && c.id === `${skill[i].id}-ag` && c.message === skill[i].message)).toBe(true);
  });

  test("초안에 요청·화면에 없는 값은 실패, 준 값은 통과", () => {
    const c = skill.find((one) => one.id === "sk-resp-purchase");
    const done = (text) => ({ message: "응답 초안을 만들었어요", draft: { kind: "form-response", byField: { "f-doc": text } } });
    expect(checkCase(c, { done: done("비커 20개 구입, 금액 186,000원"), tokens: 1000 }).pass).toBe(true);
    // 오늘 날짜는 준 값으로 보므로 기준 시각을 박는다(12월 27일에 돌리면 떨어졌다).
    const bad = checkCase(c, { done: done("비커 20개 구입, 금액 186,000원, 납품 12월 27일"), tokens: 1000, now: new Date("2026-12-21T03:00:00Z") });
    expect(bad.reasons.join(" ")).toContain("12월 27일");
    expect(draftTextOf({ kind: "document", title: "t", content: "본문" })).toBe("t\n본문");
  });
});
