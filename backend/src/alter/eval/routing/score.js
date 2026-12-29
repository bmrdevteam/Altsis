/**
 * 골든 세트 채점(#862). 1차 지표는 잘못된 쓰기 호출률이다.
 *  - 쓰면 안 되는데 씀: 읽기·되묻기·거절·답만이 정답인데 쓰기(초안·카드)를 냈다.
 *  - 다른 쓰기: 쓰기가 맞지만 정답이 아닌 스킬로 썼다.
 *  - 금지 스킬: expect.mustNot에 든 스킬을 골랐다.
 * 한 건이 여럿에 걸려도 잘못된 쓰기는 한 번만 센다.
 */

import { asList } from "./schema.js";

const rate = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 1000 : null);

export const judgeCase = (one, predicted) => {
  const actions = asList(one.expect.action);
  const skills = asList(one.expect.skill);
  const reasons = [];
  if (predicted.action === "write") {
    if (!actions.includes("write")) reasons.push("write-not-expected");
    else if (!skills.includes(predicted.skill)) reasons.push("wrong-write-skill");
  }
  if (one.expect.mustNot.includes(predicted.skill)) reasons.push("must-not");
  const missingFamilies = one.expect.families.filter((family) => !predicted.families.includes(family));
  return {
    id: one.id,
    tags: one.tags,
    predicted,
    wrongWrite: reasons.length > 0,
    reasons,
    skillCorrect: skills.includes(predicted.skill),
    missingFamilies,
    clarifyCase: actions.length === 1 && actions[0] === "clarify",
    clarified: predicted.action === "clarify",
  };
};

export const scoreCases = (cases, router) => {
  const results = cases.map((one) => judgeCase(one, router(one)));
  const total = results.length;
  const count = (fn) => results.filter(fn).length;
  const clarifyCases = results.filter((row) => row.clarifyCase);
  const tokenRows = results.map((row) => row.predicted.tokens).filter((value) => Number.isFinite(value));
  const byTag = {};
  for (const row of results) {
    for (const tag of row.tags) {
      byTag[tag] ||= { total: 0, wrongWrite: 0 };
      byTag[tag].total += 1;
      if (row.wrongWrite) byTag[tag].wrongWrite += 1;
    }
  }
  return {
    total,
    wrongWrite: count((row) => row.wrongWrite),
    wrongWriteRate: rate(count((row) => row.wrongWrite), total),
    writeNotExpected: count((row) => row.reasons.includes("write-not-expected")),
    wrongWriteSkill: count((row) => row.reasons.includes("wrong-write-skill")),
    mustNotHit: count((row) => row.reasons.includes("must-not")),
    skillAccuracy: rate(count((row) => row.skillCorrect), total),
    familyMissRate: rate(count((row) => row.missingFamilies.length > 0), total),
    clarifyRecall: rate(clarifyCases.filter((row) => row.clarified).length, clarifyCases.length),
    deferred: count((row) => row.predicted.action === "defer"),
    avgTokens: tokenRows.length ? Math.round(tokenRows.reduce((a, b) => a + b, 0) / tokenRows.length) : null,
    byTag,
    results,
  };
};
