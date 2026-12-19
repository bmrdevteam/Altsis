/**
 * 작업 전에 「내 AI에 맡기기」를 고른 턴(2026-12-19 사용자: 「작업 전에 고르게 바꿔」).
 *
 * 맡기기는 무엇을 만들지 정해지는 순간에 고른다(입력란 칩이나 Alter의 보기 카드). 고른 턴은 턴 처리기
 * (routes/alterTurnHandler.js)가 스킬·에이전트 어느 길로도 보내기 전에 여기로 갈라진다. 그래서 문서를 쓰는 길이
 * 도구든 스킬이든 후처리든 같은 한 곳에서 갈리고, Alter는 모델을 부르지 않으며 초안을 쓰지 않는다(Alt도 쓰지 않는다).
 * 답 말풍선에는 요청 글 재료(handoff)만 남는다. 밖으로 나갈 글은 미리보기가 contract.buildInboxRequest로 다시 지어
 * 학생 이름·번호를 가리고, 선생님이 그 글을 보고 「요청함에 넣기」를 눌러야 요청함에 들어간다(services/alterInboxHandoff.js).
 */
import mongoose from "mongoose";
import { handoffRequest } from "../alter/inbox/handoffRequest.js";
import { INBOX_KINDS } from "../alter/inbox/contract.js";
import { boardLabel } from "../alter/tools/lib/boardTargets.js";
import { Board, Season } from "../models/index.js";
import { canManageForm } from "./altForms.js";
import { inboxOpenFor } from "./alterInbox.js";
import { studentIn } from "./alterInboxHandoff.js";

export const OFF_TEXT = "요청함이 꺼져 있어 맡기지 못했어요. 설정의 외부 AI 연결에서 요청함을 켜면 쓸 수 있어요.";
export const NEED_BOARD_TEXT = "보드 활동은 그 보드를 연 화면에서 맡길 수 있어요. 보드를 열고 다시 고르거나, 문서로 맡겨 주세요.";
export const EMPTY_TEXT = "맡길 요청 글이 없어요. 무엇을 만들지 적고 다시 보내 주세요.";

/** 지금 연 보드: 활동을 만들 수 있는(양식 관리 권한) 이 학기 학교의 보드만. */
export const boardOnScreen = async ({ academyId, user, seasonId, boardId }) => {
  if (!mongoose.isValidObjectId(String(boardId || "")) || !mongoose.isValidObjectId(String(seasonId || ""))) return null;
  const season = await Season(academyId).findById(seasonId).select("school").lean();
  if (!season?.school) return null;
  const board = await Board(academyId).findOne({ _id: boardId, school: season.school, isActive: true });
  return board && canManageForm(board, user) ? board : null;
};

const plain = (text) => ({ skill: "agent", text, review: null, draft: null, tokenUsage: null, links: [], confirmation: null });

const attachedCount = (context) => (Array.isArray(context?.attachments) ? context.attachments.length : 0);

/**
 * @param {object} p
 * @param {string} p.kind INBOX_KINDS의 열쇠(document | activity)
 * @param {object} [deps] 시험용: { isStudent, inboxOpen, findBoard }
 * @returns {Promise<object>} 턴 결과(runAlterSkill과 같은 모양). 맡길 수 있으면 handoff { direct: true }가 붙는다.
 */
export const directHandoffTurn = async ({ academyId, user, seasonId, kind, message, history, context = {} }, deps = {}) => {
  const spec = INBOX_KINDS[kind];
  if (!spec) return plain("맡길 수 있는 일은 문서와 보드 활동이에요.");
  const student = await (deps.isStudent || studentIn)(academyId, user, seasonId);
  if (!(await (deps.inboxOpen || inboxOpenFor)(academyId, user, { student }))) return plain(OFF_TEXT);
  let board = "";
  if (kind === "activity") {
    const row = await (deps.findBoard || boardOnScreen)({ academyId, user, seasonId, boardId: context.boardId });
    if (!row) return plain(NEED_BOARD_TEXT);
    board = boardLabel(row);
  }
  const request = handoffRequest(message, history);
  if (!request) return plain(EMPTY_TEXT);
  const where = board ? ` 돌아온 활동은 「${board}」 보드에 확인 카드로 놓여요.` : "";
  const files = attachedCount(context) ? " 첨부한 파일은 요청에 실리지 않아요. 필요한 내용은 요청 글에 적어 주세요." : "";
  return {
    ...plain(
      `Alter는 ${spec.label} 초안을 쓰지 않고, 개인 AI에 맡길 요청을 만들었어요. 나갈 글을 확인하고 「요청함에 넣기」를 눌러 주세요.${where}${files}`
    ),
    handoff: { tool: spec.tool, kind, args: { title: "", board }, request, direct: true },
  };
};
