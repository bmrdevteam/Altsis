/**
 * 보드에 활동(퀴즈·설문·신청·과제)을 비공개 초안으로 만든다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 화면 밖에서 만든 활동 초안은 반영할 곳이 없어 교사가 활동 화면을 열고 다시 말해야 했다
 * (2026-12-12 네 기둥 평가: 보드·양식 41가지 중 10가지만 Alter가 끝까지 함). 저장은 화면의 활동 만들기
 * API(altForms.create)를 같은 사용자로 불러, 권한·검사·시트 만들기가 화면과 똑같다.
 * 공개는 하지 않는다. 공개하면 보드 구성원의 할 일·알림에 들어가므로 사용자가 확인한 뒤 따로 바꾼다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import { callController } from "../lib/controllerCall.js";
import { boardChoiceNote, boardLabel, loadManageableBoards, pickBoard } from "../lib/boardTargets.js";
import { activityBody, activityCardSummary, activitySpecShape, specIssue } from "../lib/activitySpec.js";

const input = z
  .object({
    board: z.string().trim().max(60).optional().describe("보드 이름(비우면 지금 연 보드)"),
    ...activitySpecShape,
  })
  .strict();

/** 활동을 여는 화면 경로(학교 접두어는 링크 칩이 붙인다). */
export const editPath = (boardId, formId) =>
  `/boards/${encodeURIComponent(String(boardId))}?form=${encodeURIComponent(String(formId))}&mode=edit#활동`;

const loadBoards = (ctx) => (ctx.deps?.loadManageableBoards || loadManageableBoards)(ctx);

const createActivity = defineTool({
  name: "create_activity",
  label: "활동 만들기",
  activity: "활동 만드는 중",
  description:
    "보드에 활동(퀴즈·설문·신청·과제)을 문항까지 채워 비공개로 만듭니다. 확인 카드를 누르면 저장됩니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "보드에 활동·퀴즈·설문·신청을 새로 만들어 달라면 create_activity로 문항까지 모두 채워 만드세요.",
  ],
  include: () => true,
  async propose(ctx, data) {
    const issue = specIssue(data);
    if (issue) return { error: "INVALID_INPUT", summary: issue, redo: true };
    const boards = await loadBoards(ctx);
    const picked = pickBoard(boards, data.board, ctx.pageContext?.boardId);
    if (picked.error) return { error: "FORBIDDEN", summary: picked.error };
    if (!picked.board) {
      return {
        error: "NEEDS_BOARD",
        summary: boardChoiceNote(picked.candidates, { missed: picked.missed, query: data.board }),
      };
    }
    const body = activityBody(data);
    const summary = activityCardSummary({ boardName: boardLabel(picked.board), spec: data, body });
    // 누를 때는 이름이 아니라 고른 보드로 다시 찾는다(그사이 이름이 바뀌거나 같은 이름이 생겨도 같은 보드).
    return { summary, input: { ...data, board: String(picked.board._id) } };
  },
  async commit(ctx, data) {
    const boards = await loadBoards(ctx);
    const picked = pickBoard(boards, data.board);
    if (!picked.board) {
      throw new AlterError("FORBIDDEN", 403, "이 보드에 활동을 만들 권한이 없어졌거나 보드를 찾지 못했습니다.");
    }
    const issue = specIssue(data);
    if (issue) throw new AlterError("INVALID_INPUT", 400, issue);
    const body = { ...activityBody(data), board: String(picked.board._id) };
    if (ctx.seasonId) body.season = String(ctx.seasonId);
    // 활동 컨트롤러는 알림·웹소켓까지 불러와 무겁다. 저장할 때만 불러온다(settingsCatalog와 같다).
    const create = ctx.deps?.createForm || (await import("../../../controllers/altForms.js")).create;
    const saved = await callController(create, {
      user: ctx.user,
      body,
      label: "활동 저장",
      forbidden: "이 보드에 활동을 만들 권한이 없습니다. 보드 관리자나 작성자만 만들 수 있습니다.",
    });
    const formId = String(saved?.form?._id || "");
    const asked = body.fields.filter((field) => field.type !== "content").length;
    return {
      summary: `「${boardLabel(picked.board)}」 보드에 「${body.title}」을 비공개로 만들었습니다(문항 ${asked}개). 열어서 확인한 뒤 공개하면 보드 구성원에게 보입니다.`,
      ...(formId ? { links: [{ kind: "page", title: `「${body.title.slice(0, 30)}」 열기`, path: editPath(picked.board._id, formId) }] } : {}),
      refresh: "boards",
    };
  },
});

export default createActivity;
