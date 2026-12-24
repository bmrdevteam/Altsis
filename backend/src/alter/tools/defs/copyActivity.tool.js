/**
 * 있는 활동을 같은 보드에 복제한다(이름을 말하면 그 이름, 아니면 「원래 이름 (복사)」). 확인 카드를 누른 뒤에만 저장한다.
 *
 * 지난번 활동을 다시 쓰려면 활동 화면의 복제 메뉴를 열어야 했다(2026-12-12 네 기둥 평가 form.duplicate 닿지 않음).
 * 저장은 화면과 같은 활동 복제 API(altForms.duplicate)를 같은 사용자로 불러 권한(canManageForm)과 AI 문항 검사가
 * 화면과 같다. 화면 복제는 원본의 공개 상태를 그대로 따르므로, 공개 활동을 복제하면 복사본이 바로 학생에게 보인다.
 * 카드는 그것을 먼저 말한다.
 */

import { openTitle, say, sayAs, sayJoin } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { quotedNamesNear } from "../../core/quotedName.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { verifySavedForm } from "../lib/savedRead.js";
import { findActivities, formStamp, pickEditableActivity } from "../lib/editableActivity.js";
import { editPath } from "./createActivity.tool.js";
import { defaultNameFor } from "../../../services/creatorLocale.js";

const input = z
  .object({
    activity: z.string().trim().max(120).optional().describe("복제할 활동 이름(같은 이름이 여럿이면 「보드/활동」). 비우면 지금 화면의 활동"),
    name: z.string().trim().max(120).optional().describe("사용자가 정한 복사본 이름 그대로(비우면 「이름 (복사)」)"),
  })
  .strict();

const NAME_WORDS = ["이름", "제목"];

/**
 * 복사본 이름: 모델이 넣은 name, 없으면 사용자가 「이름·제목」 곁에 따옴표로 준 이름(#1353: 「'…'라는 이름으로 복사」가
 * 「원래 이름 (복사)」로 만들어졌다). 원본 이름과 같으면 정한 이름이 아니다.
 */
export const copyNameOf = (ctx, data, original) => {
  const same = (name) => name.replace(/\s+/g, "") === String(original || "").replace(/\s+/g, "");
  const given = String(data.name || "").trim();
  if (given && !same(given)) return given;
  const said = quotedNamesNear(ctx.userMessage ?? ctx.message ?? "", NAME_WORDS).filter((name) => !same(name));
  return said.length === 1 ? said[0] : "";
};

const targetOf = (ctx, data) => String(data.activity || "").trim() || String(ctx.pageContext?.formId || "").trim();

const copyActivity = defineTool({
  name: "copy_activity", mcp: "off",
  label: "활동 복제",
  activity: "활동 복제하는 중",
  promptHints: ["활동 복제: copy_activity."],
  description: "있는 활동을 같은 보드에 복제합니다. 문항·채점 방식·설정은 그대로, 응답은 옮기지 않습니다. 복제한 뒤 고칠 것은 edit_activity로 이어서 합니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  include: (deps = {}) => wantsBoardWork(deps, "form"),
  async propose(ctx, data) {
    const target = targetOf(ctx, data);
    if (!target) return { error: "INVALID_INPUT", summary: "어느 활동을 복제할지 activity에 활동 이름을 적어 다시 부르세요." };
    const picked = await pickEditableActivity(ctx, target, { tool: "copy_activity" });
    if (picked.error) return { error: "NO_ACTIVITY", summary: picked.error };
    const { form, board } = picked.row;
    const name = copyNameOf(ctx, data, form.title);
    const copyTitle = name || (await defaultNameFor(ctx.user, "copy", { title: form.title }));
    // 글자는 전과 같다. 조각마다 종류를 붙여 다른 언어 화면이 그 언어로 그린다(core/say.js).
    const head = sayAs(`「${board?.name || "보드"}」 보드의 ${quoteWith(form.title, "을/를")} ${quoteWith(copyTitle, "으로/로")} 복제합니다.`, "say.summary.activityCopy", { board: board?.name || "보드", title: form.title, copy: copyTitle });
    return {
      summary: sayJoin([head.text, say("say.note.activityCopyKeeps").text, say(form.isDraft ? "say.note.copyPrivate" : "say.note.copyPublic").text], " "),
      input: { activity: String(form._id), ...(name ? { name } : {}) },
      pin: formStamp(form),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const rows = await findActivities(ctx, data.activity);
    const row = rows.length === 1 ? rows[0] : null;
    if (!row) throw new AlterError("FORBIDDEN", 403, "이 활동을 복제할 권한이 없어졌거나 활동을 찾지 못했습니다.");
    if (pin && formStamp(row.form) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 활동이 바뀌었습니다. 다시 요청해 주세요.");
    }
    const duplicate = ctx.deps?.duplicateForm || (await import("../../../controllers/altForms.js")).duplicate;
    const body = await callController(duplicate, {
      user: ctx.user,
      params: { _id: String(row.form._id) },
      body: data.name ? { title: data.name } : {},
      label: "활동 복제",
      forbidden: "이 활동을 복제할 권한이 없습니다. 작성자·보드 관리자·학교 관리자만 복제할 수 있습니다.",
    });
    const copy = body.form || {};
    const title = String(copy.title || data.name || `${row.form.title} (복사)`);
    const boardId = copy.board || row.form.board || row.board?._id;
    return {
      summary: `${quoteWith(title, "을/를")} 만들었습니다(${copy.isDraft === false ? "공개" : "비공개"}).`,
      links: copy._id ? [{ kind: "page", title: openTitle(title), path: editPath(boardId, copy._id) }] : [],
      // saved: 남은 단계(복사본 고치기)가 이 복사본 id로 이어 간다(#1423).
      ...(copy._id ? { expect: { id: String(copy._id) }, saved: { kind: "activity", id: String(copy._id) } } : {}),
      refresh: "boards",
    };
  },
  // 저장 뒤 다시 읽기(#879): 활동을 id로 다시 읽어 expect와 견준다.
  verify: (ctx, data, done) => verifySavedForm(ctx.academyId, done?.expect),
});

export default copyActivity;
