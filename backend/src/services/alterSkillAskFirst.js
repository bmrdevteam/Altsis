/**
 * 무엇에 관한 것인지 말하지 않은 만들기 요청은 주제를 지어내지 않고 한 번 묻는다(2026-12-26 스킬 측정).
 * 「설문 활동 하나 만들어 줘」에 학교생활 만족도 문항 여덟 개를, 「양식 하나 만들어 줘」에 시간표를 지어냈다. 주제가 있는지는 요청과
 * 화면 자료를 함께 읽어야 알 수 있어 초안을 쓰는 모델이 판정하고, 묻는 꼴·한 번만 묻기·「견본으로」는 응답 초안과 같은 코드를 쓴다.
 */
import { askFirstReply, asksFirst, readAskFirst } from "./alterFormResponseAsk.js";

/** 새로 만들 때만, 자료가 없을 때만 묻는다. */
const mayAsk = (context, { writeMode, sourceText, attachments }) =>
  writeMode === "create" && asksFirst(context) && !String(sourceText || "").trim() && !attachments?.length;

/**
 * @param {string} what 무엇을 만드는가(활동·양식·문서·수업)
 * @returns {string} 프롬프트 끝에 붙일 규칙. 묻지 않는 턴이면 "".
 */
export const topicAskRule = (context, { what, ...turn }) =>
  mayAsk(context, turn)
    ? `\n\n## 먼저 묻기 (위 출력 형식보다 먼저 판정)
- 「교사 요청」에 만들 것의 종류만 있고 무엇에 관한 ${what}인지가 없으면(예: 「하나 만들어 줘」) 주제를 지어내거나 빈 틀을 만들지 말고, 위 형식 대신 아래 블록 하나만 출력하세요.
<<<ASK>>>
- 정해 주셔야 할 것(한 줄에 하나, 3개까지. 예: 무엇에 관한 ${what}인지, 누가 쓰는지)
<<<END_ASK>>>
- 주제나 쓰임이 한마디라도 있으면 묻지 말고 바로 쓰세요. 날짜·장소·대상 같은 세부가 없다는 까닭으로는 묻지 않습니다.`
    : "";

/** 모델이 물었으면 초안 없는 턴 결과, 아니면 null. */
export const topicAsk = (context, turn, { text, ...base }) => {
  const items = mayAsk(context, turn) ? readAskFirst(text) : null;
  return items ? { ...base, draft: null, ...askFirstReply(items) } : null;
};
