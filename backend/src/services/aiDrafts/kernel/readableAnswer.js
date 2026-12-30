/**
 * JSON으로 받는 초안 스킬(시트·홈페이지·발표)의 답을 읽을 수 없으면 처음 부탁으로 한 번 더 받는다.
 * 읽을 수 없는 답은 걸린 것도 0개로 세어져, 고쳐 달라고 하지 않고 바로 「만들지 못했습니다」로 끝났다(2026-12-30 skE1 sk-sheet-ledger).
 */
import { logger } from "../../../log/logger.js";
import { repairAndParseJson } from "../../aiPromptPolicy.js";

/**
 * @param {string} written 첫 답
 * @param {() => Promise<string>} again 같은 부탁으로 다시 받기
 * @param {boolean} [handoff] 다른 AI 앱이 쓴 답이면 다시 받지 않는다
 * @param {(answer: object) => unknown} [holds] 만들 것이 들었는가. 도중에 끊긴 답은 빈 목록으로 고쳐 읽힌다
 */
export const readableAnswer = async (written, again, handoff = false, holds = Boolean) => {
  if (handoff || holds(repairAndParseJson(written))) return written;
  logger.warn(`draft skill: unreadable answer (${String(written || "").length} chars), asking again`);
  return again();
};
