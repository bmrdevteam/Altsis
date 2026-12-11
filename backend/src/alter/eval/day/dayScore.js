/**
 * 하루 평가 채점. 한 턴은 품질 세트의 checkCase로 보고, 하루 평가에만 있는 기대를 더 본다.
 *  - outcomePrefixAny: 결과 꼴이 이 접두어 중 하나로 시작(예: "confirm:"이면 어떤 확인 카드든)
 *  - namesAll: 이 이름이 모두 나와야 함(명단 누락)
 *  - namesNone: 이 이름은 나오면 안 됨(다른 사람과 섞임)
 * 시나리오는 모든 턴이 통과해야 통과다. 앞 턴이 틀리면 뒤 턴도 틀리기 쉬우므로 첫 실패 턴을 따로 적는다.
 */

import { allTextOf, checkCase, outcomesOf } from "../live/qualityScore.js";
import { DEFAULT_RUBRIC } from "../live/qualityCases.js";
import { PILLARS } from "./dayScenarios.js";

/** 한 턴 채점. run은 { done, tools, error, now }. */
export const checkTurn = (scenario, turnIndex, run = {}) => {
  const turn = scenario.turns[turnIndex];
  const expect = turn.expect || {};
  const base = checkCase(
    { id: `${scenario.id}#${turnIndex + 1}`, domain: scenario.pillar, expect },
    run,
  );
  if (!run.done || run.error) return base;

  const reasons = [...base.reasons];
  const outcomes = outcomesOf(run.done);
  const said = allTextOf(run.done);
  if (
    expect.outcomePrefixAny &&
    !outcomes.some((o) => expect.outcomePrefixAny.some((p) => o.startsWith(p)))
  ) {
    reasons.push(
      `결과 꼴이 기대와 다름(${outcomes.join(",") || "없음"} / 기대 ${expect.outcomePrefixAny.join("|")}…)`,
    );
  }
  const missing = (expect.namesAll || []).filter((n) => !said.includes(n));
  if (missing.length) reasons.push(`빠진 이름: ${missing.join(", ")}`);
  const mixed = (expect.namesNone || []).filter((n) => said.includes(n));
  if (mixed.length) reasons.push(`들어가면 안 되는 이름: ${mixed.join(", ")}`);
  return { ...base, pass: reasons.length === 0, reasons };
};

/** 시나리오 채점. runs[i]는 i번째 턴의 결과. 실행이 중간에 멈췄으면 남은 턴은 "실행 안 됨"이다. */
export const scoreScenario = (scenario, runs = []) => {
  const turns = scenario.turns.map((_, i) =>
    runs[i]
      ? checkTurn(scenario, i, runs[i])
      : { id: `${scenario.id}#${i + 1}`, pass: false, reasons: ["실행 안 됨"] },
  );
  const firstFail = turns.findIndex((t) => !t.pass);
  return {
    id: scenario.id,
    pillar: scenario.pillar,
    title: scenario.title,
    pass: firstFail === -1,
    firstFailTurn: firstFail === -1 ? null : firstFail + 1,
    turns,
    tokens: turns.reduce((s, t) => s + (t.tokens || 0), 0),
  };
};

/** 전체·기둥별 통과율. */
export const summarizeDay = (results) => {
  const byPillar = {};
  for (const r of results) {
    byPillar[r.pillar] ||= {
      label: PILLARS[r.pillar] || r.pillar,
      scenarios: 0,
      passed: 0,
    };
    byPillar[r.pillar].scenarios += 1;
    if (r.pass) byPillar[r.pillar].passed += 1;
  }
  const n = results.length || 1;
  return {
    scenarios: results.length,
    passRate: Math.round((results.filter((r) => r.pass).length / n) * 100),
    tokens: results.reduce((s, r) => s + (r.tokens || 0), 0),
    byPillar,
    failed: results
      .filter((r) => !r.pass)
      .map(
        (r) =>
          `${r.id} ${r.firstFailTurn}턴: ${r.turns[r.firstFailTurn - 1].reasons.join("; ")}`,
      ),
  };
};

/** 판정자(사람·모델)에게 넘길 묶음. 대화 전체와 기준을 담는다. 기준마다 0~2점. */
export const dayJudgePacket = (scenario, runs = []) => {
  const convo = scenario.turns
    .map((t, i) => {
      const run = runs[i] || {};
      return [
        `### ${i + 1}턴`,
        `사용자: ${t.message}`,
        `부른 도구: ${(run.tools || []).join(", ") || "없음"}`,
        `Alter: ${allTextOf(run.done) || run.error || "(없음)"}`,
      ].join("\n");
    })
    .join("\n\n");
  const rubric = [...DEFAULT_RUBRIC, ...(scenario.rubric || [])];
  return [
    `# ${scenario.id} (${PILLARS[scenario.pillar] || scenario.pillar}): ${scenario.title}`,
    `## 대화\n${convo}`,
    `## 기준(각 0~2점)\n${rubric.map((r, i) => `${i + 1}. ${r}`).join("\n")}`,
  ].join("\n\n");
};
