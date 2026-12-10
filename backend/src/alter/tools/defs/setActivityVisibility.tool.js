/**
 * 보드 활동을 공개·비공개로 바꾼다("성경 통독 활동 비공개로 해 줘").
 * 활동 화면과 같은 수정 권한(작성자·보드 관리자·학교 관리자, 비공개는 작성자만)을 따르고,
 * 확인 카드를 누른 뒤에 저장한다. 비공개가 되면 마감 일정도 빠진다(화면과 같다).
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { AltForm, Board } from "../../../models/index.js";
import { canModifyForm } from "../../../services/altForms.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";

const ID_RE = /^[a-f0-9]{24}$/;
const MAX_CANDIDATES = 5;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "성경 통독" → 띄어쓰기와 상관없이 제목에 들어 있는 활동을 찾는 정규식 */
export const titlePattern = (query) => {
  const compact = String(query || "").replace(/\s+/g, "");
  if (!compact) return null;
  return new RegExp([...compact].map(escapeRegex).join("\\s*"), "i");
};

const stateLabel = (form) => (form.isDraft ? "비공개" : "공개");

/**
 * 이 사용자가 고칠 수 있는, 이 학교의 활동 후보. 같은 이름이 여럿이면 모두 돌려준다.
 * @returns {Promise<Array<{ form: object, board: object }>>}
 */
export const findEditableActivities = async (ctx, { activity, board: boardName }) => {
  const schoolId = ctx.school?._id || ctx.schoolId;
  if (!schoolId) return [];
  const text = String(activity || "").trim();
  const filter = { school: schoolId, isActive: { $ne: false } };
  if (ID_RE.test(text)) filter._id = text;
  else {
    const pattern = titlePattern(text);
    if (!pattern) return [];
    filter.title = pattern;
  }
  const forms = await AltForm(ctx.academyId).find(filter).sort({ updatedAt: -1 }).limit(30);
  if (!forms.length) return [];
  const boards = await Board(ctx.academyId).find({ _id: { $in: [...new Set(forms.map((f) => String(f.board)))] } });
  const byId = new Map(boards.map((b) => [String(b._id), b]));
  const boardPattern = boardName ? titlePattern(boardName) : null;
  return forms
    .map((form) => ({ form, board: byId.get(String(form.board)) }))
    .filter(({ form, board }) => board && canModifyForm(form, board, ctx.user))
    .filter(({ board }) => !boardPattern || boardPattern.test(String(board.name || board.title || "")));
};

const boardTitle = (board) => String(board?.name || board?.title || "보드");

const listCandidates = (rows) =>
  rows
    .slice(0, MAX_CANDIDATES)
    .map(({ form, board }) => `「${form.title}」(${boardTitle(board)}, ${stateLabel(form)}, id ${form._id})`)
    .join(", ");

const NOT_FOUND =
  "고칠 수 있는 활동을 찾지 못했습니다. 활동 이름을 다시 확인하거나 보드 이름을 함께 알려 주세요. 활동은 작성자·보드 관리자·학교 관리자만 바꿀 수 있고, 비공개 활동은 작성자만 바꿀 수 있습니다.";

export default defineTool({
  name: "set_activity_visibility",
  label: "활동 공개 설정",
  description:
    "보드 활동을 공개 또는 비공개로 바꿉니다. activity에 활동 이름(또는 id), 필요하면 board에 보드 이름을 넣습니다. 확인 카드를 누르면 저장합니다.",
  input: z
    .object({
      activity: z.string().trim().min(1, "활동 이름이 비었습니다.").max(100),
      visibility: z.enum(["private", "public"]),
      board: z.string().trim().max(100).optional(),
    })
    .strict(),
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
    "보드 활동을 비공개·공개로 바꿔 달라면 set_activity_visibility(activity: 활동 이름, visibility). 같은 이름이 여럿이라고 나오면 ask_user로 어느 것인지 묻고 id로 다시 부릅니다.",
  ],
  include: () => true,
  async propose(ctx, data) {
    const rows = await findEditableActivities(ctx, data);
    if (!rows.length) return { error: "NOT_FOUND", summary: NOT_FOUND };
    if (rows.length > 1) {
      return {
        error: "INVALID_INPUT",
        summary: `같은 이름의 활동이 ${rows.length}개 있습니다: ${listCandidates(rows)}. 어느 활동인지 정해 id로 다시 요청하세요.`,
      };
    }
    const { form, board } = rows[0];
    const toPrivate = data.visibility === "private";
    if (Boolean(form.isDraft) === toPrivate) {
      return { error: "INVALID_INPUT", summary: `「${form.title}」${particle(form.title, "은/는")} 이미 ${stateLabel(form)}입니다.` };
    }
    const effect = toPrivate
      ? "비공개가 되면 작성자만 보고, 다른 사람의 목록·할 일·마감 일정에서 빠집니다."
      : "공개가 되면 보드 구성원에게 보이고 할 일·마감 일정에 들어갑니다.";
    return {
      summary: `보드 「${boardTitle(board)}」의 활동 「${form.title}」${particle(form.title, "을/를")} ${toPrivate ? "비공개" : "공개"}로 바꿉니다. ${effect}`,
      pin: `${form._id}:${form.isDraft ? 1 : 0}`,
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const rows = await findEditableActivities(ctx, data);
    const [pinnedId, pinnedState] = String(pin || "").split(":");
    const row = rows.find(({ form }) => String(form._id) === pinnedId) || (rows.length === 1 ? rows[0] : null);
    if (!row) throw new AlterError("NOT_FOUND", 404, NOT_FOUND);
    const { form, board } = row;
    if (pinnedState !== undefined && pinnedState !== (form.isDraft ? "1" : "0")) {
      throw new AlterError("INVALID_INPUT", 409, "카드를 만든 뒤 활동 공개 상태가 바뀌었습니다. 다시 요청해 주세요.");
    }
    form.isDraft = data.visibility === "private";
    await form.save();
    // 공개면 마감 일정을 맞추고, 비공개면 뺀다(활동 화면과 같다).
    // 알림 서비스가 무거운 의존성을 끌고 오므로 저장할 때만 불러온다.
    import("../../../services/altFormCalendar.js")
      .then(({ syncFormCalendar }) => syncFormCalendar(ctx.academyId, form, board, ctx.user))
      .catch((err) =>
      logger.error(`alter activity visibility calendar sync: ${err.message}`)
    );
    return {
      summary: `「${form.title}」${particle(form.title, "을/를")} ${form.isDraft ? "비공개" : "공개"}로 바꿨습니다.`,
      refresh: "boards",
    };
  },
});
