/**
 * 관리자 양식(시간표·강의계획서·출력·문서 양식) 자체를 다룬다: 이름 바꾸기, 하나 복사, 보관(목록에서 숨김), 복원.
 *
 * 전에는 양식 자체를 다루는 도구가 없어 "양식 이름 바꿔 줘"가 본문 고치기 초안(「해당 부분만 수정」)으로 가서
 * "고칠 블록을 찾지 못했습니다"로 끝났고(#828), "이 양식 복사해 줘"는 게시판 전체 복제 카드가 됐다(#825).
 * 저장은 화면과 같은 컨트롤러(controllers/forms.js update·copy·archive·restore)를 같은 사용자로 부르고,
 * 라우트 미들웨어가 하던 권한 검사는 policy/formAdminAccess.js로 카드 전과 저장 전에 다시 본다.
 * 대상은 tools/lib/targets.js 하나로 고른다(이름·id·지금 연 양식 화면).
 */

import { openTitle, sayAs, sayDone, sayJoin } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { formMeansActivity } from "../../core/formScreen.js";
import { quoteWith } from "../../core/particle.js";
import { canManageAdminForm, canManageAdminForms } from "../../policy/formAdminAccess.js";
import { defineTool } from "../defineTool.js";
import { ADMIN_FORM_TYPE_LABELS, adminFormPath } from "../lib/adminForms.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { pickTarget, targetError } from "../lib/targets.js";
import { defaultNameFor } from "../../../services/creatorLocale.js";

const NAME_MAX = 80;
const ACTIONS = ["rename", "copy", "archive", "restore"];

const input = z
  .object({
    action: z.enum(ACTIONS).describe("rename 이름 바꾸기, copy 양식 하나 복사(「이름의 사본」), archive 보관(목록에서 숨김), restore 보관 풀기"),
    form: z.string().trim().max(NAME_MAX).optional().describe("양식 이름(일부) 또는 id. 비우면 지금 연 양식"),
    name: z.string().trim().min(1).max(NAME_MAX).optional().describe("rename의 새 이름, copy에서 사본에 붙일 이름(없으면 「원래 이름의 사본」)"),
    description: z.string().trim().max(400).optional().describe("설명을 바꾸라면 그 글(저장 안 함, 갈 곳만 알려 줌). name에 넣지 마세요"),
    deadline: z.string().trim().max(40).optional().describe("마감을 정하라면 그 값(관리자 양식엔 마감이 없어 알려 주기만)"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const typeLabel = (form) => ADMIN_FORM_TYPE_LABELS[form?.type] || "양식";
const stamp = (form) => {
  const time = form?.updatedAt ? new Date(form.updatedAt).getTime() : 0;
  return `${idText(form)}:${Number.isFinite(time) ? time : 0}`;
};
const THIS_FORM_RE = /(?:^|[\s"'「(])(?:이|현재|지금\s*(?:연|열어\s*둔|보는|열린)|열어\s*둔)\s*(?:양식|서식)/;

/**
 * 다룰 수 있는 관리자 양식(최근 고친 300개). 지금 연 양식은 오래되어 300개 밖이어도 넣는다: 「시간표」 양식 화면에서
 * "복사해 줘"에 되묻기 카드가 다른 시간표 양식만 내밀었다(#1189 9라운드).
 */
const loadForms = async (ctx) => {
  if (ctx.deps?.loadAdminForms) return ctx.deps.loadAdminForms(ctx);
  const { Form } = await import("../../../models/index.js");
  const fields = "_id title type archived school updatedAt";
  const rows = await Form(ctx.academyId).find({}).select(fields).sort({ updatedAt: -1 }).limit(300).lean();
  const openId = idText(ctx.pageContext?.formId);
  if (!/^[a-f0-9]{24}$/i.test(openId) || rows.some((row) => idText(row) === openId)) return rows;
  const open = await Form(ctx.academyId).findById(openId).select(fields).lean();
  return open ? [open, ...rows] : rows;
};

const loadFull = async (ctx, id) => {
  if (ctx.deps?.loadAdminForm) return ctx.deps.loadAdminForm(id);
  const { Form } = await import("../../../models/index.js");
  return Form(ctx.academyId).findById(id).lean();
};

const formsApi = async (ctx) => ctx.deps?.formControllers || (await import("../../../controllers/forms.js"));

/** 이번 요청의 대상 양식 하나(권한을 통과한 것 중에서). */
const chooseForm = async (ctx, data) => {
  if (!canManageAdminForms(ctx.user)) {
    return { error: "관리자 양식은 학교 관리자만 다룹니다. 이 계정은 관리자 양식을 바꿀 수 없습니다." };
  }
  const rows = (await loadForms(ctx)).filter((form) => canManageAdminForm(ctx.user, form));
  const scope = data.action === "restore" ? rows.filter((form) => form.archived) : data.action === "archive" ? rows.filter((form) => !form.archived) : rows;
  const picked = pickTarget(scope.length ? scope : rows, data.form || "", {
    what: "양식",
    nameOf: (form) => form.title,
    idOf: idText,
    lineOf: (form) => `「${form.title}」(${typeLabel(form)}${form.archived ? ", 보관됨" : ""})`,
    openId: idText(ctx.pageContext?.formId),
    pointsAtOpen: THIS_FORM_RE.test(String(ctx.userMessage ?? "")),
    again: "manage_form form에 그 양식 id를 넣어",
    // 사용자가 이름을 말하지 않고 여러 양식에 맞는 말만 했으면 모델이 고른 양식 대신 후보를 묻는다(#1312).
    said: ctx.decideForMe ? "" : `${ctx.userMessage ?? ""} ${ctx.taskRequest ?? ""}`.trim(),
    seen: ctx.priorAnswer || "",
  });
  return picked;
};

const sameTitle = (rows, title, exceptId = "") =>
  rows.find((form) => squash(form.title) === squash(title) && idText(form) !== String(exceptId));

/**
 * 이번 카드에서 복사하는 원본은 다른 일로 건드리지 않는다(#1183: "복사본 이름을 바꿔 줘, 원본은 그대로"가
 * 복사와 원본 이름 바꾸기를 한 카드에 담음). 사본은 카드를 누르기 전에는 없어서, 사본 이름은 copy의 name으로만 정한다.
 */
const copySourceClash = (ctx, form, data) => {
  const sameForm = (ctx.writeTurn?.items || []).filter((one) => one.toolName === "manage_form" && String(one.input?.form) === idText(form));
  if (data.action === "copy" || !sameForm.some((one) => one.input?.action === "copy")) return "";
  return `${quoteWith(form.title, "은/는")} 이번 카드에서 복사하는 원본입니다. 원본은 그대로 둡니다. 사본 이름은 copy의 name에 넣어 copy를 다시 부르세요(앞 복사 항목이 바뀝니다). 사본의 설명·본문은 manage_form이 바꾸지 못하니 그 부분은 할 수 없다고 사용자에게 알리세요.`;
};

/**
 * 관리자 양식에는 설명·마감 칸이 없다(models/Form.js: 제목·종류·본문 블록·권한뿐). 칸이 없으니 모델이 "설명만 바꿔 줘"의
 * 새 설명을 rename의 name에 넣어 제목을 바꾸는 카드를 냈고 마감은 빠뜨렸다(#1222). 그 값을 받을 자리를 두고, 받으면
 * 카드 없이 갈 곳만 돌려준다. 같이 온 rename도 만들지 않는다(사용자가 제목은 그대로 두라고 했을 수 있다).
 */
const missingFields = (data) => {
  const says = [];
  if (data.description) {
    says.push("관리자 양식에는 따로 설명 칸이 없습니다. 양식 위쪽의 설명 문장은 본문의 글 블록입니다. 그 글만 바꾸려면 양식 화면에서 use_skill로 form-draft를 열어 그 글 블록만 고치는 초안을 만드세요(제목·표는 그대로, 사용자가 초안을 반영해 저장).");
  }
  if (data.deadline) {
    says.push("관리자 양식(시간표·강의계획서·출력 틀)에는 마감이 없어 정할 수 없습니다. 마감은 답을 받는 보드 활동에만 있습니다.");
  }
  if (!says.length) return "";
  const rename = data.action === "rename" ? " 이름 바꾸기 카드도 만들지 않았습니다. 사용자가 제목도 바꾸라고 했을 때만 description·deadline 없이 rename을 다시 부르세요." : "";
  return `${says.join(" ")} 그래서 카드를 만들지 않았고 양식 제목은 그대로입니다.${rename}`;
};

/**
 * 복사는 설명·마감과 함께 와도 한다(#1183 재검증: 설명 때문에 복사까지 막으면 사용자가 바란 사본이 없다).
 * 대신 하지 않는 부분을 카드 문구와 저장 뒤 결과에 같이 적어, 모델이 "설명도 바꿀 수 있다"고 말하지 않게 한다.
 */
const skippedOnCopy = (data, done = false) => {
  const bits = [];
  if (data.description) bits.push(`사본 설명 ${quoteWith(data.description, "은/는")} ${done ? "넣지 않았습니다" : "넣지 않습니다"}(관리자 양식에는 설명 칸이 없음)`);
  if (data.deadline) bits.push(`마감${done ? "은 정하지 않았습니다" : "은 정하지 않습니다"}(관리자 양식에는 마감이 없음)`);
  return bits.length ? `${bits.join(", ")}.` : "";
};

/** 보드·활동 화면에서 관리자 양식을 찾지 못했으면 화면의 활동 도구로 돌려보낸다(#1353: 「지금 연 양식 복사」가 「찾지 못함」으로 끝남). */
const ACTIVITY_TOOL = new Map([["copy", "copy_activity"], ["rename", "edit_activity"]]);
const boardActivityRedo = (ctx, data) => {
  const tool = ACTIVITY_TOOL.get(data.action);
  if (!tool || !formMeansActivity(ctx.pageContext, ctx.userMessage ?? ctx.message ?? "")) return null;
  const how = tool === "copy_activity" ? "copy_activity로 복제하세요(복사본 이름은 name)." : "edit_activity로 활동 이름을 바꾸세요.";
  return { error: `이 화면은 보드 활동 화면이고 말한 양식은 관리자 양식에 없습니다. 이 「양식」은 보드 활동입니다. ${how}`, redoWith: tool };
};

const plan = async (ctx, data) => {
  const picked = await chooseForm(ctx, data);
  if (picked.error) return boardActivityRedo(ctx, data) || targetError(ctx, picked);
  const form = picked.row;
  const label = `${typeLabel(form)} 양식`;
  const clash = copySourceClash(ctx, form, data);
  if (clash) return { error: clash };
  if (data.action === "rename") {
    const next = String(data.name || "").trim();
    if (!next) return { error: "새 이름을 name에 넣어 다시 부르세요." };
    if (squash(next) === squash(form.title)) return { same: true, summary: `${quoteWith(form.title, "은/는")} 이미 그 이름입니다. 카드를 만들지 않았습니다.` };
    const twin = sameTitle(await loadForms(ctx), next, idText(form));
    if (twin) return { error: `같은 이름의 양식 ${quoteWith(twin.title, "이/가")} 이미 있습니다. 다른 이름을 사용자에게 물으세요.` };
    return { form, summary: sayAs(`${label} 「${form.title}」의 이름을 ${quoteWith(next, "으로/로")} 바꿉니다. 본문·권한은 그대로입니다.`, "say.summary.formRename", { title: form.title, name: next }).text };
  }
  if (data.action === "copy") {
    const copyName = String(data.name || "").trim() || (await defaultNameFor(ctx.user, "formCopy", { title: form.title }));
    const twin = sameTitle(await loadForms(ctx), copyName);
    // 남은 단계를 이어 하는 턴에서 그 이름의 양식이 앞 카드가 만든 사본이면 이미 된 일이다(#1177: 복사를 다시 해 같은 이름 오류).
    if (twin && idText(twin) === String(ctx.writeTurn?.planSaved?.id || "")) return { same: true, summary: `「${twin.title}」 사본은 앞 확인 카드에서 이미 만들었습니다. 다시 복사하지 않았습니다.` };
    if (twin) return { error: `사본 이름 ${quoteWith(copyName, "과/와")} 같은 양식이 이미 있습니다. 사본 이름을 name에 다르게 넣거나 사용자에게 물으세요.` };
    return { form, summary: sayAs(`${label} ${quoteWith(form.title, "을/를")} 하나만 복사해 「${copyName}」 양식을 만듭니다. 원본은 그대로이고, 보드나 다른 양식은 건드리지 않습니다.`, "say.summary.formCopy", { title: form.title, name: copyName }).text };
  }
  if (data.action === "archive") {
    if (form.archived) return { same: true, summary: `${quoteWith(form.title, "은/는")} 이미 보관된 양식입니다. 카드를 만들지 않았습니다.` };
    return { form, summary: sayAs(`${label} ${quoteWith(form.title, "을/를")} 보관합니다. 목록의 「보관됨」으로 옮겨지고 지워지지 않으며 다시 복원할 수 있습니다.`, "say.summary.formArchive", { title: form.title }).text };
  }
  if (!form.archived) return { same: true, summary: `${quoteWith(form.title, "은/는")} 보관된 양식이 아닙니다. 카드를 만들지 않았습니다.` };
  return { form, summary: sayAs(`보관된 ${label} ${quoteWith(form.title, "을/를")} 다시 목록으로 복원합니다.`, "say.summary.formRestore", { title: form.title }).text };
};

export default defineTool({
  name: "manage_form", mcp: "off",
  label: "관리자 양식",
  activity: "관리자 양식 다루는 중",
  description:
    "관리자 양식(시간표·강의계획서·출력·문서 양식) 하나의 이름 바꾸기, 하나만 복사, 보관, 복원. 양식 본문(칸·블록) 고치기는 하지 않습니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "forms",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager"],
    costTier: "low",
  },
  promptHints: ["관리자 양식 이름 바꾸기·복사·보관·복원: manage_form. 설명·마감은 이름(name)이 아닙니다."],
  include: (deps = {}) => wantsBoardWork(deps, "formAdmin"),
  async propose(ctx, data) {
    const missing = data.action === "copy" ? "" : missingFields(data);
    if (missing) return { read: true, summary: missing };
    const result = await plan(ctx, data);
    if (result.redoWith) return { error: "BOARD_ACTIVITY", summary: result.error, redo: true, redoWith: result.redoWith };
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.ask ? { ask: result.ask } : {}) };
    if (result.same) return { read: true, same: true, summary: result.summary };
    const skipped = data.action === "copy" ? skippedOnCopy(data) : "";
    return {
      summary: skipped ? sayJoin([result.summary, skipped], " ") : result.summary, // 덧붙는 사실(옮기지 않는 것)은 원문으로 펼쳐 보인다
      input: { ...data, form: idText(result.form) },
      pin: stamp(result.form),
      // 같은 양식 복사를 다시 부르면(사본 이름을 고쳐) 카드의 앞 복사 항목을 바꾼다(#1183).
      ...(data.action === "copy" ? { target: `copy:${idText(result.form)}` } : {}),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const full = await loadFull(ctx, data.form);
    if (!full || !canManageAdminForm(ctx.user, full)) {
      throw new AlterError("FORBIDDEN", 403, "이 양식을 다룰 권한이 없어졌거나 양식을 찾지 못했습니다.");
    }
    if (pin && stamp(full) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 양식이 바뀌었습니다. 다시 요청해 주세요.");
    const api = await formsApi(ctx);
    const call = (fn, body, label) =>
      callController(fn, { user: ctx.user, params: { _id: idText(full) }, body, label, forbidden: "관리자 양식은 학교 관리자만 바꿀 수 있습니다." });
    const open = (form) => [{ kind: "page", title: openTitle(form.title), path: adminFormPath(idText(form)) }];
    if (data.action === "rename") {
      const out = await call(api.update, { title: data.name, data: full.data || [] }, "양식 이름 바꾸기");
      const form = out?.form || { ...full, title: data.name };
      return { summary: sayDone(`양식 이름을 ${quoteWith(form.title, "으로/로")} 바꿨습니다.`, "say.done.formRenamed", { name: form.title }), links: open(form), refresh: "forms", expect: { id: idText(full), title: data.name } };
    }
    if (data.action === "copy") {
      const out = await call(api.copy, {}, "양식 복사");
      let copy = out?.form || {};
      if (data.name && copy._id) {
        const renamed = await callController(api.update, {
          user: ctx.user,
          params: { _id: idText(copy) },
          body: { title: data.name, data: copy.data || full.data || [] },
          label: "사본 이름 붙이기",
          forbidden: "관리자 양식은 학교 관리자만 바꿀 수 있습니다.",
        });
        copy = renamed?.form || { ...copy, title: data.name };
      }
      const copyTitle = copy.title || `${full.title}의 사본`;
      return {
        summary: sayDone(`${quoteWith(full.title, "을/를")} 복사해 「${copyTitle}」 양식을 만들었습니다. 원본 ${quoteWith(full.title, "은/는")} 그대로입니다.`, "say.done.formCopied", { title: full.title, copy: copyTitle }),
        // 요청이 사본 제목을 보여 달라고 했으면 결과에 싣는다(#1177). 관리자 양식에는 따로 설명 칸이 없다.
        readBack: `사본 제목: 「${copyTitle}」${skippedOnCopy(data, true) ? `\n${skippedOnCopy(data, true)}` : ""}`,
        links: copy._id ? open(copy) : [],
        refresh: "forms",
        // 남은 단계(#866)는 이 사본 id로 잇는다.
        ...(copy._id ? { saved: { kind: "form", id: idText(copy) } } : {}),
        ...(copy._id ? { expect: { id: idText(copy), ...(data.name ? { title: data.name } : {}) } } : {}),
      };
    }
    if (data.action === "archive") {
      await call(api.archive, {}, "양식 보관");
      return { summary: sayDone(`${quoteWith(full.title, "을/를")} 보관했습니다. 목록의 「보관됨」에서 다시 복원할 수 있습니다.`, "say.done.formArchived", { title: full.title }), refresh: "forms", expect: { id: idText(full), archived: true } };
    }
    await call(api.restore, {}, "양식 복원");
    return { summary: sayDone(`${quoteWith(full.title, "을/를")} 복원했습니다.`, "say.done.formRestored", { title: full.title }), links: open(full), refresh: "forms", expect: { id: idText(full), archived: false } };
  },
  // 저장 뒤 다시 읽기(#879): 양식을 다시 읽어 이름·보관 상태·사본이 요청대로인지 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const form = await loadFull(ctx, expect.id);
    if (!form) return { ok: false, note: "양식을 다시 찾지 못했습니다." };
    if (expect.title !== undefined && form.title !== expect.title) return { ok: false, note: "양식 이름이 요청과 다릅니다." };
    if (expect.archived !== undefined && Boolean(form.archived) !== expect.archived) return { ok: false, note: "양식 보관 상태가 요청과 다릅니다." };
    return { ok: true };
  },
});
