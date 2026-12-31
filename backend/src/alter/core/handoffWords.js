/** 답에 남아 다음 턴이 알아보는 고정 글. 길(routes)과 스킬(runners)이 함께 쓴다. */

/** 챗봇·스킬 칩이 에이전트로 넘길 때의 물음. */
export const HANDOFF_QUESTION = "에이전트로 이어서 할까요?";

/** 넘김 카드에서 에이전트를 쓰지 않겠다는 단추(routes/alterTurnAgentSwitch.js). */
export const HANDOFF_STAY = "챗봇으로 답하기";

/** 일정·설정 스킬이 빠진 값을 물은 끝말. 다음 말은 처음 부탁과 합쳐 읽는다(routing/rules/taskRequest.js). */
export const QUICK_ASK_TAIL = "알려 주시면 확인 카드를 만들게요.";
