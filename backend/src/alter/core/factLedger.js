/**
 * 한 턴 동안 도구가 확정한 「답이 지킬 수와 값」(core/counts의 mustSay)을 모아 두고 답과 대조한다(계획 4단계).
 * 실행 고리(services/alterAgentProtocol.js)는 도구 결과를 note로 넘기고, 답을 끝내기 전에 check만 부른다.
 *
 * - 도구마다 마지막 호출의 사실만 남긴다. 같은 도구를 좁혀 다시 부르면(전체 수업 → 한 수업) 앞선 넓은 합계는
 *   답의 범위가 아니다(2026-12-11 하루 평가: 2학년 과학만 물었는데 내 수업 전체 합계 79개가 답 끝에 붙음).
 * - 꼭 말할 사실(missing)과 말하면 맞아야 할 부분 수(wrong, 반별 인원 등)를 따로 본다.
 * - 코드가 답 끝에 붙이지 않는다. 빠뜨리면 모델이 답 안에 넣어 다시 쓴다(2026-12-12: 코드가 붙인 「다가오는 일」 줄).
 */
import { factLineOf, factsLeftOut, wrongParts } from "./answerFacts.js";
import { mustSayChecks, partChecks } from "./counts.js";

/** @param {{ skip?: () => boolean }} options skip이 참이면 대조하지 않는다(카드·초안·영어 턴). */
export const createFactLedger = ({ skip = () => false } = {}) => {
  const facts = new Map();
  const parts = new Map();
  const groups = () => [...facts.values()].filter((rows) => rows.length);
  return {
    /** 도구 결과(또는 턴 앞 읽기 "_preload")의 mustSay를 그 도구의 사실로 둔다. */
    note: (tool, mustSay) => {
      facts.set(tool, mustSayChecks(mustSay));
      parts.set(tool, partChecks(mustSay));
    },
    /** 결과에 싣는 사실 줄(answerFacts)과 도구별 묶음(answerFactGroups). */
    snapshot: () => {
      const rows = groups();
      return rows.length ? { answerFacts: rows.flat().map(factLineOf), answerFactGroups: rows.map((group) => group.map(factLineOf)) } : {};
    },
    /** 돌려보낼 것이 없으면 null, 있으면 { missing, wrong }(빠진 사실 줄, 틀린 부분 수). */
    check: (answer) => {
      if (skip()) return null;
      const missing = factsLeftOut(answer, groups());
      const wrong = wrongParts(answer, [...parts.values()].flat());
      return missing.length || wrong.length ? { missing, wrong } : null;
    },
  };
};
