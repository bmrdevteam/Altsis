/**
 * 모델 대신 답하는 자리(AI 작업 요청, 2026-12-19). 초안 스킬은 모두 aiProvider의 generateText·generateTextStream으로
 * 모델을 부른다. 그 한 곳에 「대신 답하는 것」을 끼우면, 스킬마다 요청문을 따로 짜지 않고도
 * - 요청 만들기: 스킬이 모델에게 보내려던 말(역할·자료·출력 형식)을 그대로 붙잡아 바깥 AI 요청으로 쓰고,
 * - 답 받기: 바깥 AI의 답을 모델 답 자리에 넣어 같은 스킬의 해석·검사·확인 카드를 그대로 지난다.
 * 그래서 바깥 AI가 쓴 응답·양식·학습계획서도 Alter가 쓴 것과 같은 모양·같은 검사로 들어온다.
 * 이 자리는 withModelStandIn으로 감싼 호출 안에서만 살아 있다(AsyncLocalStorage). 다른 요청은 영향이 없다.
 */
import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage();

/** 모델에게 보내려던 첫 말을 붙잡았을 때 던진다. call = { systemInstruction, messages }. */
export class ModelCallCaptured extends Error {
  constructor(call) {
    super("model call captured for an AI task request");
    this.name = "ModelCallCaptured";
    this.call = call;
  }
}

/**
 * 모델에게 가는 말을 붙잡는다(모델을 부르지 않는다). 붙잡은 말은 돌려준 함수의 captured에도 남는다:
 * 스킬이 오류를 감싸 다시 던져도(공급자 오류 문구로 바꿔도) 붙잡은 말은 잃지 않는다.
 */
export const captureFirstCall = () => {
  const standIn = (call) => {
    if (!standIn.captured) standIn.captured = call;
    throw new ModelCallCaptured(call);
  };
  standIn.captured = null;
  return standIn;
};

/** 모델 대신 늘 같은 답을 준다(다시 묻기·고쳐 쓰기도 같은 답을 받아, 스킬이 처음 답을 쓴다). */
export const replyWith = (text) => () => ({ text: String(text ?? ""), toolCalls: [], tokenUsage: null });

export const withModelStandIn = (standIn, fn) => scope.run(standIn, fn);

/** aiProvider가 부른다: 대신 답하는 자리가 있으면 그 답(또는 붙잡기), 없으면 null. */
export const standInReply = ({ systemInstruction, messages } = {}) => {
  const standIn = scope.getStore();
  return standIn ? standIn({ systemInstruction, messages }) : null;
};
