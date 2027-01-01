/**
 * 무엇에 관한 것인지 말하지 않은 만들기 요청은 주제를 지어내지 않고 한 번 묻는다(2026-12-26 스킬 측정).
 * 「설문 활동 하나 만들어 줘」에 학교생활 만족도 문항 여덟 개를, 「양식 하나 만들어 줘」에 시간표를 지어냈다. 주제가 있는지는 요청과
 * 화면 자료를 함께 읽어야 알 수 있어 초안을 쓰는 모델이 판정하고, 묻는 꼴·한 번만 묻기·「견본으로」는 응답 초안과 같은 코드를 쓴다.
 */
import { saysMore } from "../alter/tools/lib/filingAsk.js";
import { askFirstReply, asksFirst, readAskFirst } from "./alterFormResponseAsk.js";

/** 이 규칙을 싣는 지시문이 사용자 말을 두는 칸의 이름. 규칙이 이 칸을 가리키므로 지시문의 칸 이름도 이것을 쓴다. */
export const REQUEST_HEADING = "교사 요청";

/**
 * 주제가 있는지를 코드로 아는 초안(발표). 만들 것의 종류와 써 달라는 말 말고 한 낱말이라도 있으면 주제다.
 * @param {string} kindWords 만들 것의 종류를 말하는 낱말들
 */
export const namesTopic = (request, kindWords) => saysMore(request, kindWords);

/** 새로 만들 때만, 자료가 없을 때만 묻는다. */
const mayAsk = (context, { writeMode, sourceText, attachments, hasTopic }) =>
  !hasTopic && writeMode === "create" && asksFirst(context) && !String(sourceText || "").trim() && !attachments?.length;

/**
 * @param {string} what 무엇을 만드는가(활동·양식·문서·수업)
 * @param {string[]} [places] 요청 말고 사용자가 계획 카드에 직접 쓴 칸의 이름(「느낌」). 주제를 거기 적기도 한다.
 * @param {string} [shape] 설정 카드에서 고른 형태의 이름(alter/core/draftShapes.js). 형태만 고르고 「하나 만들어 줘」라고 한 것은 주제를 말한 것이 아니다.
 * @param {boolean} [turn.hasTopic] 주제가 있는 것을 이미 안다(namesTopic). 그러면 묻지 않는다.
 * @returns {string} 프롬프트 끝에 붙일 규칙. 묻지 않는 턴이면 "".
 */
export const topicAskRule = (context, { what, places = [], shape = "", ...turn }) =>
  mayAsk(context, turn)
    ? `\n\n## 먼저 묻기 (위 출력 형식보다 먼저 판정)
- ${[REQUEST_HEADING, ...places].map((name) => `「${name}」`).join("·")}에 만들 것의 종류만 있고 무엇에 관한 ${what}인지가 없으면(예: 「하나 만들어 줘」) 주제를 지어내거나 빈 틀을 만들지 말고, 위 형식 대신 아래 블록 하나만 출력하세요.
<<<ASK>>>
- 정해 주셔야 할 것(한 줄에 하나, 3개까지. 예: 무엇에 관한 ${what}인지, 누가 쓰는지)
<<<END_ASK>>>
${shape ? `- 고른 형태(「${shape}」)는 만들 것의 종류이지 주제가 아닙니다. 형태만 있고 무엇에 관한 것인지 없으면 물으세요.
` : ""}- 주제나 쓰임이 한마디라도 있으면 묻지 말고 바로 쓰세요. 날짜·장소·대상 같은 세부가 없다는 까닭으로는 묻지 않습니다.`
    : "";

/**
 * 모델이 물었으면 초안 없는 턴 결과, 아니면 null. 묻고 끝난 턴도 모델을 불렀으니 사용량을 적는다(record).
 * 스킬마다 적는 자리가 이 반환 뒤에 있어 되묻은 턴의 사용량이 한도와 집계에서 빠졌다(#3223 166묶음).
 */
export const topicAsk = (context, turn, { text, record, ...base }) => {
  const items = mayAsk(context, turn) ? readAskFirst(text) : null;
  if (items) record?.();
  return items ? { ...base, draft: null, ...askFirstReply(items) } : null;
};
