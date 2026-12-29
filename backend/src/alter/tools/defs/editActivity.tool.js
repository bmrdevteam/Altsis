/**
 * 이미 있는 활동의 제목·설명·문항을 고친다(문항 바꾸기·지우기·더하기). 확인 카드를 누른 뒤에만 저장한다.
 *
 * 만든 뒤 "3번 보기 바꿔 줘", "서술형 하나 더 넣어 줘"를 하려면 교사가 활동 화면을 열어 직접 고쳐야 했다
 * (2026-12-12 네 기둥 평가: 보드·양식 41가지 중 활동 고치기 닿지 않음). 저장은 화면의 활동 저장
 * API(altForms.update)를 같은 사용자로 불러, 권한·지운 문항의 응답 정리·마감 일정 맞추기가 화면과 같다.
 * 활동 편집 화면이 열려 있으면 화면의 저장 안 한 내용과 엇갈리므로 화면 초안(activity-draft)으로 돌린다.
 */

import { openTitle } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { verifySavedForm } from "../lib/savedRead.js";
import { questionSchema } from "../lib/activitySpec.js";
import { activityEditSummary, planActivityEdit, questionLines } from "../lib/activityEdit.js";
import { findActivities, formStamp as stamp, pickEditableActivity, savedAt } from "../lib/editableActivity.js";
import { editPath } from "../lib/screenPaths.js";
import { adminFormElsewhere } from "../lib/adminForms.js";

const questionRef = z
  .union([z.number().int().min(1).max(200), z.string().trim().min(1).max(200)])
  .describe("문항 번호(1부터) 또는 문항 글");

const questionChange = z
  .object({
    question: questionRef,
    ...questionSchema.partial().shape,
    addOptions: z.array(z.string().trim().min(1).max(100)).max(20).optional().describe("기존 뒤에 더할 보기"),
  })
  .strict();

const input = z
  .object({
    activity: z.string().trim().min(1, "고칠 활동 이름이 필요합니다.").max(80).describe("활동 이름. 같은 이름이 여럿이면 「보드/활동」"),
    title: z.string().trim().min(1).max(100).optional(),
    description: z.string().max(2000).optional(),
    change: z.array(questionChange).max(20).optional().describe("바꿀 문항과 바꿀 값만"),
    remove: z.array(questionRef).max(20).optional(),
    add: z.array(questionSchema).max(20).optional(),
    addAfter: z.number().int().min(0).max(200).optional().describe("이 번호 문항 뒤에 더함(0은 맨 앞, 비우면 맨 뒤)"),
    order: z.array(z.number().int().min(1).max(200)).max(50).optional().describe("문항 번호를 바랄 순서대로(안 적은 문항은 제자리)"),
  })
  .strict();

const EDITOR_PAGES = new Set(["activity", "form-editor"]);
const editsQuestions = (data) => !!(data.change?.length || data.remove?.length || data.add?.length || data.order?.length);
const hasEdit = (data) => data.title !== undefined || data.description !== undefined || editsQuestions(data);
/**
 * 화면 초안으로 돌릴 고침인가. 활동 편집 화면은 Alter가 저장하면 서버에서 바뀐 항목만 다시 읽고 나머지 내 편집은 둔다(#766 keepLocal).
 * 그래서 제목·설명만 바꾸는 것은 마감·공개 설정처럼 카드로 저장해도 엇갈리지 않는다(#1222 45R: 설명+마감 요청에서 마감만 카드에 담기고
 * 설명은 화면 초안으로 돌려져 저장되지 않았다). 문항은 통째로 바뀌어 저장 안 한 문항 편집을 덮으므로 화면 초안으로 둔다.
 */
const draftsOnScreen = (ctx, data) => (String(ctx.pageContext?.pageType || "") === "activity" ? editsQuestions(data) : hasEdit(data));

/** 지울 문항마다 이미 받은 응답 수. 지우면 화면 저장과 같이 그 칸이 시트에서 빠진다. */
const countAnswers = async (ctx, formId, fieldIds) => {
  if (!fieldIds.length) return {};
  if (ctx.deps?.countFieldAnswers) return ctx.deps.countFieldAnswers(formId, fieldIds);
  const { AltSheetRow } = await import("../../../models/index.js");
  const counts = await Promise.all(
    fieldIds.map((id) => AltSheetRow(ctx.academyId).countDocuments({ form: formId, [`data.${id}`]: { $exists: true } }))
  );
  return Object.fromEntries(fieldIds.map((id, index) => [id, counts[index]]));
};

/** 활동 하나를 고른다. 여럿이면 고를 말을, 없으면 이유를 돌려준다. */
const pickActivity = (ctx, data) => pickEditableActivity(ctx, data.activity);

/**
 * 편집 화면에서 「이 양식 저장하고 다시 열어줘」(#846 재검증). 같은 이름 양식이 둘이면 이름으로는 또 여럿이라
 * 화면에 연 활동을 두고 물었고, 고칠 것이 없는데도 편집 화면이라며 바로가기를 주지 않았다.
 * 이름이 아무것도 찾지 못하거나 찾은 것에 화면의 활동이 있으면 화면의 활동이다. 다른 활동 이름이면 그것을 고른다.
 */
const pickOnScreen = async (ctx, data, screenId) => {
  const named = await findActivities(ctx, data.activity);
  const onScreen = !named.length || named.some((row) => String(row.form?._id || row.id || "") === screenId);
  return onScreen ? pickEditableActivity(ctx, screenId) : pickActivity(ctx, data);
};
const SCREEN_NOTE =
  " 지금 화면에 연 활동입니다. 화면에서 아직 저장하지 않은 고침은 Alter가 저장하지 않으니, 저장하려면 화면의 「저장」을 누르라고 알리세요.";

const editActivity = defineTool({
  name: "edit_activity", mcp: "off",
  label: "활동 고치기",
  activity: "활동 고치는 중",
  description:
    "이미 있는 활동의 제목·설명·문항을 고칩니다(문항 바꾸기·지우기·더하기·순서). 바꿀 것 없이 부르면 번호 붙은 문항 목록을 줍니다.",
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
  promptHints: [
    "이미 있는 활동을 다시 열어 달라면 edit_activity를 바꿀 것 없이 불러 편집 화면 바로가기를 주세요.",
  ],
  include: (deps = {}) => wantsBoardWork(deps, "form"),
  async propose(ctx, data) {
    const onEditor = EDITOR_PAGES.has(String(ctx.pageContext?.pageType || ""));
    const screenId = onEditor ? String(ctx.pageContext?.formId || "").trim() : "";
    const picked = screenId ? await pickOnScreen(ctx, data, screenId) : await pickActivity(ctx, data);
    // 화면에 연 활동을 고치면 저장 안 한 화면 내용과 엇갈리므로 화면 초안으로. 다른 활동(복사본 등)을 이름으로 말했으면
    // 그 활동을 바로 고친다(#1353: 원본을 연 채 복사본을 고치라 했는데 화면 초안이 원본에 들어가 원본 이름이 바뀜).
    const onScreen = !screenId || picked.error || String(picked.row?.form?._id || "") === screenId;
    if (onEditor && draftsOnScreen(ctx, data) && onScreen) {
      return {
        error: "EDITOR_OPEN",
        summary:
          "지금 활동 편집 화면이 열려 있습니다. 저장된 활동을 바로 고치면 화면의 저장 안 한 내용과 엇갈리므로, 화면에 반영하는 활동 초안(use_skill activity-draft)으로 고치세요.",
      };
    }
    if (picked.error) {
      // 활동에 없는 이름이 저장한 관리자 양식이면 그 양식 화면으로 보낸다(#755).
      const elsewhere = picked.missing ? await adminFormElsewhere(ctx, data.activity) : null;
      if (elsewhere) return elsewhere;
      return { error: "NO_ACTIVITY", summary: picked.error };
    }
    const { form, board } = picked.row;
    const where = `「${board?.name || "보드"}」 보드의 「${form.title}」(${form.isDraft ? "비공개" : "공개"})`;
    if (!hasEdit(data)) {
      // 저장된 활동이다(Alter가 만든 활동도 카드를 누를 때 저장됨). 다시 열어 달라는 말에 쓰게 편집 화면 바로가기를 준다(#846).
      const saved = savedAt(form, ctx);
      return {
        read: true,
        summary: `${where} 문항입니다${saved ? `(저장됨, 마지막 저장 ${saved})` : "(저장됨)"}.${String(form._id) === screenId ? SCREEN_NOTE : ""} 편집 화면 바로가기를 함께 줍니다. 번호는 지금 목록 기준입니다.\n${questionLines(form).join("\n")}\n바꿀 것만 change·remove·add에 담아 edit_activity를 다시 부르세요(activity는 ${picked.row.again || `「${picked.row.pick}」`}).`,
        links: [{ kind: "page", title: openTitle(form.title), path: editPath(board?._id || form.board, form._id) }],
      };
    }
    const plan = planActivityEdit({ form, edit: data });
    if (plan.error) return { error: "INVALID_INPUT", summary: plan.error };
    const lost = await countAnswers(
      ctx,
      String(form._id),
      plan.removed.map((one) => one.id).filter(Boolean)
    );
    const summary = activityEditSummary({ boardName: board?.name || "보드", form, plan, lostAnswers: lost });
    // 누를 때는 이름이 아니라 고른 활동 id로 다시 찾고, 그사이 활동이 바뀌었으면 저장하지 않는다(번호가 달라질 수 있다).
    return { summary, input: { ...data, activity: String(form._id) }, pin: stamp(form) };
  },
  async commit(ctx, data, { pin } = {}) {
    const rows = await findActivities(ctx, data.activity);
    const row = rows.length === 1 ? rows[0] : null;
    if (!row) throw new AlterError("FORBIDDEN", 403, "이 활동을 고칠 권한이 없어졌거나 활동을 찾지 못했습니다.");
    if (pin && stamp(row.form) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 활동이 바뀌었습니다. 다시 요청해 주세요.");
    }
    const plan = planActivityEdit({ form: row.form, edit: data });
    if (plan.error) throw new AlterError("INVALID_INPUT", 400, plan.error);
    const body = {
      ...(plan.fields ? { fields: plan.fields } : {}),
      ...(plan.title !== undefined ? { title: plan.title } : {}),
      ...(plan.description !== undefined ? { description: plan.description } : {}),
    };
    const update = ctx.deps?.updateForm || (await import("../../../controllers/altForms.js")).update;
    await callController(update, {
      user: ctx.user,
      params: { _id: String(row.form._id) },
      body,
      label: "활동 고치기",
      forbidden: "이 활동을 고칠 권한이 없습니다. 작성자·보드 관리자·학교 관리자만 고칠 수 있습니다.",
    });
    const title = plan.title ?? row.form.title;
    const bits = [
      plan.changed.length ? `${plan.changed.length}개 바꿈` : "",
      plan.removed.length ? `${plan.removed.length}개 지움` : "",
      plan.added.length ? `${plan.added.length}개 더함` : "",
      plan.reordered ? "순서 바꿈" : "",
    ].filter(Boolean);
    return {
      summary: `${quoteWith(title, "을/를")} 고쳤습니다${bits.length ? `(문항 ${bits.join(", ")})` : ""}.`,
      links: [{ kind: "page", title: openTitle(title), path: editPath(row.board?._id || row.form.board, row.form._id) }],
      expect: { id: String(row.form._id), title, ...(plan.fields ? { fieldCount: plan.fields.length } : {}) },
      refresh: "boards",
    };
  },
  // 저장 뒤 다시 읽기(#879): 활동을 id로 다시 읽어 expect와 견준다.
  verify: (ctx, data, done) => verifySavedForm(ctx.academyId, done?.expect),
});

export default editActivity;
