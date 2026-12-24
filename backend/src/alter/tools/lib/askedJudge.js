/**
 * 낱말 목록이 막은 일을 사용자 말만 보는 판단기에 한 번 더 묻는 한 곳(#2727 #2749).
 *
 * 「사용자의 말이 이 일을 시켰는가」를 한국어 낱말 목록으로만 보던 자리가 넷 더 있었다: 보드 지우기·기록 항목 완전 삭제
 * (routing/rules/writeAsk.js), 1:1 메시지(defs/sendDirectMessage.tool.js), 기억 저장·고치기·지우기(defs/remember.tool.js),
 * 예약 내용이 쓰기인가(services/alterScheduleTime.js). 영어로 부탁하면 모두 막혔다. 목록에 낱말을 더하지 않고, 남이 쓴 글을
 * 읽은 턴의 쓰기(lib/externalGuard.js)와 같은 판단기(ctx.askedWrite, routing/writeJudge.js)를 같은 차례로 쓴다:
 *  1. 낱말 목록이 통과시키면 그대로 통과한다(판단기를 부르지 않는다 — 한국어의 동작과 비용은 전과 같다).
 *  2. 낱말 목록이 막을 때만 여기로 온다. 판단기가 「시켰다」고 하고 그 근거 말이 사용자 자신의 말에 글자 그대로 있어야 연다.
 *  3. 판단기가 없으면(예약·이벤트 실행, 시험 대본, 키 없는 실행) false다: 전처럼 막힌다.
 * 판단기에는 사용자의 말과 서버가 정해 둔 글(도구 이름·설명·보기 값·칸 이름)만 간다. 읽은 글·Alter의 답·자유 글 값은 가지 않는다.
 */

import { destroysUnasked, writeAskRefusal } from "../../routing/rules/writeAsk.js";

/**
 * @param {object} ctx 도구 ctx(askedWrite: 이번 턴의 판단기나 null)
 * @param {object} tool 부른 도구(이름·설명·입력 스키마)
 * @param {object} input 도구 입력(보기 값과 칸 이름만 판단에 간다)
 * @param {"write"|"routine"} [ask] 물음. routine은 「조회만 하는 예약을 시켰는가」
 * @returns {Promise<boolean>}
 */
export const judgeSays = async (ctx, tool, input, ask = "write") => {
  if (typeof ctx?.askedWrite !== "function") return false;
  // 기본 물음은 인자 둘로 부른다(판단기를 바꿔 끼운 시험·평가가 (tool, input)으로 받는다).
  return (await (ask === "write" ? ctx.askedWrite(tool, input) : ctx.askedWrite(tool, input, { ask }))) === true;
};

/**
 * 확인 카드를 만들기 전에 돌려보낼 까닭(routing/rules/writeAsk.js). 되돌릴 수 없는 지우기를 낱말 목록이 사용자 말에서
 * 찾지 못했을 때만 판단기에 묻고, 나머지 까닭(이 도구가 하지 않는 일, 보여 달라고만 한 말)은 전과 같다.
 */
export const askRefusal = async (tool, ctx, input) => {
  const said = ctx?.userMessage ?? ctx?.message ?? "";
  const destroyAsked = destroysUnasked(tool, input, said) && (await judgeSays(ctx, tool, input));
  return writeAskRefusal(tool, said, input, ctx?.pageContext, { destroyAsked });
};
