/**
 * 규칙 라우터: 모델을 부르기 전에 코드가 정하는 것만 낸다(#862).
 *  - skill: 규칙으로 바로 넘기는 스킬(skills/intent.js dispatchSkillForMessage). 없으면 "agent"(모델이 고름).
 *  - families: 이번 턴에 싣는 업무 갈래(boardWorkFamilies). 빠지면 모델이 그 일을 할 도구가 없다.
 *  - action: 스킬로 넘기면 그 스킬의 동작(초안·그림은 write, 점검은 read). 넘기지 않으면 "defer"(모델 몫).
 */

import { boardWorkFamilies, dispatchSkillForMessage } from "../../skills/intent.js";

/** 규칙으로 넘겨도 쓰지 않는 스킬(검토 결과만 보여 줌). 나머지 스킬은 초안·그림 카드를 낸다. */
export const READ_SKILLS = Object.freeze(new Set(["document-review"]));

export const rulesRouter = (one) => {
  const skill = dispatchSkillForMessage(one.message, null) || "agent";
  const families = boardWorkFamilies({
    message: one.message,
    history: one.history,
    pageContext: one.pageType ? { pageType: one.pageType } : null,
  });
  const action = skill === "agent" ? "defer" : READ_SKILLS.has(skill) ? "read" : "write";
  return { skill, families, action, tokens: null };
};
