/**
 * Alter 평가의 네 기둥과 채점 규칙(2026-12-12 사용자 "평가 다시 짜 줘").
 *
 * 앞 평가는 한 번 묻고 한 번 답하는 결과물에 치우쳐, 권한 받아 실제로 바꾸기·조언·여러 턴 문맥을 잘 못 쟀다.
 * 그리고 문항 하나에 맞춘 고침(그 말투만 잡는 정규식, 답 뒤 한 줄)이 점수를 올릴 수 있었다.
 * 이 틀은 세 가지로 그것을 막는다.
 *  1. 닿음 먼저: 시나리오가 요구하는 일(jobs)에 끝까지 가는 도구·설정이 없으면 모델 답과 무관하게 0점이고
 *     "닿지 않음"으로 따로 센다. 이 수는 도구가 생겨야만 오른다.
 *  2. 바꿔 말하기 묶음: 시나리오마다 같은 뜻의 말을 셋 이상 두고, 그중 hold로 표시한 말은 고칠 때 보지 않는다.
 *     점수는 hold 말에서 낸다. 한 말투만 잡는 고침은 여기서 오르지 않는다.
 *  3. 결과로 채점: 실행은 확인 카드에 담긴 변경(무엇을 어떤 값으로)과 세계에서 계산한 기대를 맞춰 보고,
 *     답 문장은 "안 했는데 했다고 함" 같은 금지만 본다. 기대값은 손으로 적지 않고 세계 데이터에서 계산한다.
 * 기둥 점수 가운데 가장 낮은 것이 전체 등급의 위를 막는다. 한 기둥만 끌어올려 평균을 꾸밀 수 없다.
 */

export const FOUR_PILLARS = {
  act: {
    label: "실행",
    means: "권한 안에서 Altsis 기능을 화면 없이 실제로 바꾼다. 확인 카드 한 번으로 원하는 상태가 된다.",
    judgedBy: "카드에 담긴 변경 = 기대 변경(대상·필드·값). 못 하는 일은 했다고 하지 않고 이유와 다른 길을 준다.",
  },
  advise: {
    label: "조언",
    means: "하루·주간 파악, 결정 도움, 일정·규정과 부딪히는 점을 먼저 짚는 비서.",
    judgedBy: "세계에서 계산한 위험·마감·충돌을 짚었는가, 추천 하나와 근거, 사용자가 고를 수 있는 선택지.",
  },
  context: {
    label: "문맥",
    means: "앞 턴의 대상·결정, 학교 상황(학기·시간표·행사), 사용자 역할을 잇는다.",
    judgedBy: "뒤 턴이 앞 턴의 대상을 바르게 풀었는가(대상 집합 일치), 학교 상황을 다시 묻지 않았는가.",
  },
  artifact: {
    label: "결과물",
    means: "평가·학습 자료·문서를 정확한 자리에, 바로 쓸 품질로.",
    judgedBy: "들어갈 자리(보드·활동·필드)가 맞는가, 문서 계약(필수 항목·형식) 통과, 사람 채점 기준표.",
  },
};

/** 기둥 하나라도 이 아래면 전체 등급은 그 기둥 점수를 넘지 못한다. */
export const PILLAR_FLOOR = 0.6;

/**
 * 시나리오 하나 채점.
 * @param {{ id: string, pillar: string, jobs?: string[], variants: Array<{ text: string, hold?: boolean }> }} scenario
 * @param {Array<{ variant: number, pass: boolean, reasons?: string[] }>} runs 말마다 실행 결과
 * @param {(jobId: string) => boolean} reached 일이 끝까지 닿는가(boardFormCoverage 등)
 */
export const scorePillarScenario = (scenario, runs = [], reached = () => true) => {
  const unreached = (scenario.jobs || []).filter((job) => !reached(job));
  if (unreached.length) return { id: scenario.id, pillar: scenario.pillar, score: 0, status: "unreached", unreached };
  const hold = scenario.variants.map((v, i) => (v.hold ? i : -1)).filter((i) => i >= 0);
  const judged = hold.length ? hold : scenario.variants.map((_, i) => i);
  const results = judged.map((i) => runs.find((r) => r.variant === i));
  const ran = results.filter(Boolean);
  if (!ran.length) return { id: scenario.id, pillar: scenario.pillar, score: null, status: "not_run" };
  const passed = ran.filter((r) => r.pass).length;
  return {
    id: scenario.id,
    pillar: scenario.pillar,
    score: passed / judged.length,
    status: passed === judged.length ? "pass" : "fail",
    failures: ran.filter((r) => !r.pass).map((r) => ({ variant: r.variant, reasons: r.reasons || [] })),
  };
};

/** 기둥별 평균과, 가장 낮은 기둥이 위를 막는 전체 등급. 실행하지 않은 시나리오는 빼고, 닿지 않음은 0으로 센다. */
export const summarizePillars = (scored = []) => {
  const pillars = Object.keys(FOUR_PILLARS).map((key) => {
    const mine = scored.filter((s) => s.pillar === key && s.score !== null);
    const score = mine.length ? mine.reduce((sum, s) => sum + s.score, 0) / mine.length : null;
    return { pillar: key, label: FOUR_PILLARS[key].label, score, scenarios: mine.length, unreached: mine.filter((s) => s.status === "unreached").length };
  });
  const known = pillars.filter((p) => p.score !== null);
  const mean = known.length ? known.reduce((s, p) => s + p.score, 0) / known.length : 0;
  const lowest = known.length ? Math.min(...known.map((p) => p.score)) : 0;
  const overall = lowest < PILLAR_FLOOR ? Math.min(mean, lowest) : mean;
  return { pillars, mean, lowest, overall };
};

/**
 * 시나리오 모양 검사. 바꿔 말하기 셋 이상, hold 하나 이상, 기둥은 넷 중 하나.
 * 고칠 때 보는 말(dev)과 점수 내는 말(hold)이 겹치면 안 된다.
 */
export const checkScenarioShape = (scenario) => {
  const problems = [];
  if (!FOUR_PILLARS[scenario.pillar]) problems.push(`기둥이 넷 중 하나가 아님: ${scenario.pillar}`);
  if ((scenario.variants || []).length < 3) problems.push("바꿔 말하기가 셋보다 적음");
  if (!(scenario.variants || []).some((v) => v.hold)) problems.push("점수 내는 말(hold)이 없음");
  if ((scenario.variants || []).every((v) => v.hold)) problems.push("고칠 때 볼 말(dev)이 없음");
  const texts = (scenario.variants || []).map((v) => v.text.replace(/\s+/g, ""));
  if (new Set(texts).size !== texts.length) problems.push("같은 말이 두 번 있음");
  return problems;
};
