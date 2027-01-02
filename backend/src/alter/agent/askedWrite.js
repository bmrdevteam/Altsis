/**
 * 이번 턴의 「사용자의 말이 이 저장을 시켰는가」 판단기를 학원 모델에 잇는다(routing/writeJudge.js, #2727).
 * 남이 쓴 글을 읽은 턴에서 낱말 목록이 놓친 쓰기만 이 판단기를 부른다(tools/lib/externalGuard.js untrustedWriteRefusal).
 *
 * 여기서 넘기는 것은 사용자의 말(이번 말·처음 요청·대화 기록의 사용자 줄)과 화면 종류뿐이다. 도구 결과·턴 자료·화면 글은
 * 이 함수의 인자에 없다: 고리를 돌기 전에 만들고, 고리가 무엇을 읽든 판단기의 입력은 바뀌지 않는다.
 * 사용자가 추천 글을 넣어 보낸 부분은 Alter가 쓴 글이라 뺀다(core/nextAsk.js). 남는 말이 없으면 판단기도 없다.
 * 사람이 보는 채팅에서만 만든다. 시험 대본·바꿔 끼운 모델·키 없는 실행은 null(가드는 예전처럼 낱말 목록만 본다).
 *
 * 판단마다 한 줄을 남긴다(#2749 2차): 도구 이름, 물음, 어디서 정해졌는지(asked·not_asked·quote_miss·shape·timeout·error), 걸린 시간.
 * 시험 서버에서 영어 부탁이 한 번 막혔다가 다시 말하면 되었는데, 모델이 아니라고 한 것인지 시간 초과인지 근거 말이 어긋난 것인지
 * 기록이 없어 가릴 수 없었다. 사용자 글·모델 글은 적지 않는다.
 */
import { logger } from "../../log/logger.js";
import { ownSaid } from "../core/nextAsk.js";
import { openCardTools } from "../core/openCard.js";
import { createWriteJudge } from "../routing/writeJudge.js";

const noteVerdict = ({ tool, ask, why, ms }) => logger.info(`alter askedWrite: tool=${tool} ask=${ask} verdict=${why} ms=${ms}`);

/**
 * @param {{ mode: string, provider: object, input: object, request: string, pageContext?: object|null, plain: (req: object) => Promise<{ text: string, usage?: object }|null>, count: (usage: object|null) => void }} args
 *   plain: llm.plain. count: 이 호출을 턴의 모델 호출·비용에 더한다.
 * @returns {null | ((tool: object, input: object) => Promise<boolean>)}
 */
export const askedWriteFor = ({ mode, provider = {}, input = {}, request = "", pageContext = null, plain, count }) => {
  if (mode !== "chat" || typeof provider.generate === "function" || provider.adapter || provider.scriptedPlan || !provider.apiKey) return null;
  const complete = async ({ system, messages, maxTokens }) => {
    const out = await plain({ provider: provider.id, apiKey: provider.apiKey, model: provider.model, system, messages, temperature: 0, maxTokens });
    count(out?.usage || null);
    return out;
  };
  const own = (text) => ownSaid({ pageContext }, text);
  const history = (Array.isArray(input.history) ? input.history : []).map((row) => (row?.role === "user" ? { ...row, content: own(row.content) } : row));
  return createWriteJudge({ complete, message: own(input.message), request: own(request), history, pageContext, cardTools: openCardTools({ pageContext }), onVerdict: noteVerdict });
};
