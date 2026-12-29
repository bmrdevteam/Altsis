/**
 * "알아서 정해 줘"(2026-12-12 이음오피스 아이디어 4). No domain imports.
 *
 * 묻는 카드마다 "알아서 정해 줘" 버튼이 있다. 사용자가 그것을 누르거나 같은 말을 쓰면 그 턴은 다시 묻지 않는다:
 * ask_user는 카드를 만들지 않고, 대상 고르기(targets.js)도 카드 대신 후보 글만 돌려준다. 모델은 보인 보기 중
 * 하나를 골라 진행하고 무엇을 골랐는지 답에 적는다. 쓰기는 그래도 확인 카드를 거치므로 사용자가 마지막에 본다.
 */

import { pickedWith } from "./cardAnswer.js";

/** 카드 버튼 글자(화면 frontend askCard.ts와 같음). */
export const DECIDE_FOR_ME_LABEL = "알아서 정해 줘";
/** 버튼을 누르면 보내는 말(화면과 같음). */
export const DECIDE_FOR_ME_TEXT = "알아서 정해 주세요";

const DECIDE_RE = /^(그냥\s*)?(알아서|아무거나|네가|니가|너가)\s*(정해|골라|해|선택해)/u;

/** 이번 말이 앞 질문을 맡기는 말인가. 긴 문장 속 "알아서"는 아니다. */
export const decidesForMe = (message) => {
  if (pickedWith(message, DECIDE_FOR_ME_TEXT) !== null) return true;
  const text = String(message || "").trim();
  return text.length > 0 && text.length <= 20 && DECIDE_RE.test(text);
};

/** 이번 턴 앞에 싣는 사실. */
export const DECIDE_FOR_ME_NOTE =
  "사용자가 앞 질문을 알아서 정하라고 했습니다. 다시 묻지 말고, 앞에 보인 보기 중 처음 요청에 가장 알맞은 것을 골라 그대로 진행하세요. 처음 요청의 개수·대상·범위는 그대로 지키고(댓글 2개면 2개), 그것을 줄이는 보기는 고르지 마세요. 정한 것이 쓰기면 이번 턴에 그 쓰기 도구를 불러 확인 카드를 내야 저장됩니다. 도구 없이 다 한 것처럼 말하지 마세요. 답 첫 문장에 무엇을 골랐는지와 까닭을 짧게 적으세요.";

/** 이 턴에 ask_user를 부르면 돌려줄 말. */
export const DECIDE_FOR_ME_NO_ASK =
  "사용자가 알아서 정하라고 했으니 다시 묻지 않습니다. 보기 중 가장 알맞은 것을 골라 진행하고, 무엇을 골랐는지 답에 적으세요.";
