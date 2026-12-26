/**
 * 이번 턴 자료(남이 쓴 글)를 한 곳에서 모은다(2026-12-18 프롬프트 주입 점검).
 *
 * 화면 글(input.pageData, services/alterAgent.js pageDataFromContext)과 남이 쓴 글이 든 턴 노트
 * (turnNotes data: 화면 데이터·보드 글 미리 읽기)는 시스템 프롬프트가 아니라 이번 말 앞에 데이터로 싣는다
 * (services/alterAgentProtocol.js runAgentLoop → core/untrusted.js withTurnData).
 * 자료를 실었으면 턴에 「남이 쓴 글을 읽었다」고 표시해, 그 글만 보고 쓰기 카드를 만들지 않게 한다(tools/lib/externalGuard.js).
 */
import { noteUntrustedRead } from "../tools/lib/externalGuard.js";
import { openCardOf, openCardTurnData } from "../core/openCard.js";
import { priorWebAppOf, webAppTurnData } from "../core/webApp.js";

/**
 * ctx: 서버가 이 대화에서 읽은 웹 앱(ctx.pageContext.priorWebApp)이 있으면 그 HTML을 싣는다(core/webApp.js).
 * 누르지 않은 확인 카드(ctx.pageContext.openCard)가 있으면 그 값을 싣는다(core/openCard.js).
 * 앱 안의 글도 남이 쓴 글(붙여 넣은 자료 등)일 수 있어 같은 칸에 둔다.
 * @param {{ input?: { pageData?: string }, notes?: { data?: string }, turnFacts?: object, ctx?: object }} params
 * @returns {string} dataBlock들을 이은 글(없으면 "")
 */
export const turnDataFor = ({ input, notes, turnFacts, ctx }) => {
  const parts = [input?.pageData, notes?.data, webAppTurnData(priorWebAppOf(ctx)), openCardTurnData(openCardOf(ctx))].map((part) => String(part || "").trim()).filter(Boolean);
  if (!parts.length) return "";
  noteUntrustedRead(turnFacts, "turn_data");
  return parts.join("\n\n");
};
