/**
 * 챗봇(도구 없는 대화)의 경계. 챗봇은 화면에 실린 자료 말고는 이 사람의 Altsis 자료를 볼 수 없고 저장·보내기도 못 한다.
 * 그런 자료나 일이 있어야 답하는 말이면 값을 짓지 말고 표시 한 줄만 적게 하고, 서버(routes/alterTurnSkill.js chatAnswer)가
 * 그 표시를 「에이전트로」 단추로 바꾼다. 코드 규칙(routeTurn)은 일을 시키는 말만 미리 넘기고, 묻는 말의 판단은 여기서 한다.
 */

/** 챗봇이 에이전트로 넘길 때 적는 표시. 답에 이 글자가 있으면 답 대신 넘김 단추를 보낸다. */
export const CHAT_HANDOFF_MARK = "[[에이전트]]";

/** 챗봇이 제품 안내를 찾아 달라고 적는 표시의 앞머리(services/alterChatGuide.js) */
export const CHAT_GUIDE_MARK = "[[안내:";

export const CHAT_DATA_BOUNDARY = `[이 대화의 범위]
지금은 도구 없이 답하는 대화입니다. 이 사람의 Altsis 자료(일정·수업·학생·성적·출결·기록·보드 글·양식 응답·결재·할 일)는 이 지시에 실린 화면 정보에 있는 것만 보입니다.
답하려면 그 밖의 이 사람 자료가 있어야 하거나, Altsis에 저장·보내기·바꾸기를 해 달라는 말이면 값을 짐작하거나 지어내지 말고 다른 말 없이 ${CHAT_HANDOFF_MARK} 한 줄만 답하세요.
일반 질문·조언·글쓰기·Altsis 사용법은 그대로 답하세요. 어디서 쓰고 내는지, 누가 볼 수 있는지를 묻는 말도 자료가 아니라 사용법입니다. 사용자가 관찰 메모나 자료를 적어 주고 문장을 써 달라는 말(세특·의견·안내문)도 저장이 아니라 글쓰기이니, 적어 준 내용만으로 바로 쓰세요.`;

/** 챗봇 답이 넘김 표시인가. */
export const asksForAgent = (text) => String(text || "").includes(CHAT_HANDOFF_MARK);
