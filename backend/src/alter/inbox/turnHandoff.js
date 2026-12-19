/**
 * 턴에서 「내 AI에 맡기기」 버튼을 달 재료를 남긴다(#2179 후속, 설계 문서 §4).
 *
 * - 도구 레지스트리(runTool)가 맡길 수 있는 결과물 도구(contract.INBOX_KINDS)를 해낸 걸음마다 noteInboxCall로 적는다.
 *   도구 이름을 고리 코드에 쓰지 않고 요청함 계약 한 곳이 정한다.
 * - 턴이 끝나면 handoffFromTurn이 답 말풍선에 붙일 handoff를 만든다. 학생 정보 도구를 읽은 턴은 만들지 않는다
 *   (그 턴의 요청·초안에는 학생 정보가 섞일 수 있다). 밖으로 나갈 글은 미리보기에서 다시 가린다(contract.buildInboxRequest).
 */
import { BRIEF_MAX, inboxKindOf } from "./contract.js";

const clip = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** 맡길 수 있는 결과물 도구를 해낸 걸음을 턴 사실에 적는다(마지막 것이 남는다). */
export const noteInboxCall = (tool, ctx, input, result) => {
  if (!ctx?.turnFacts || !result || result.error || !inboxKindOf(tool?.name)) return;
  ctx.turnFacts.inboxCall = {
    tool: tool.name,
    args: { title: clip(input?.title, 200), board: clip(input?.board, 80) },
    request: clip(ctx.taskRequest || ctx.userMessage, BRIEF_MAX),
  };
};

/**
 * 답 말풍선에 붙일 handoff. 맡길 결과물이 화면에 나왔고 학생 정보를 읽지 않은 턴만.
 * @returns {{ tool: string, kind: string, args: object, request: string } | null}
 */
export const handoffFromTurn = ({ inboxCall, readStudentData, draft, confirmation, fallbackRequest = "" }) => {
  if (!inboxCall || readStudentData === true) return null;
  const kind = inboxKindOf(inboxCall.tool);
  if (!kind) return null;
  const shown = kind === "document" ? draft?.kind === "document" : Boolean(confirmation?.id);
  if (!shown) return null;
  const request = clip(inboxCall.request || fallbackRequest, BRIEF_MAX);
  if (!request) return null;
  return { tool: inboxCall.tool, kind, args: inboxCall.args || {}, request };
};
