/**
 * 저장된 템플릿으로 새 문서·활동 만들기(#2778). 확인 카드를 누른 뒤에만 저장한다.
 * 문서는 모델이 칸 번호별 값만 주고, 코드가 템플릿 원문에서 그 칸만 바꿔 화면과 같은 posts.create로 비공개 초안을 만든다.
 * 활동은 화면의 템플릿 적용(templates.apply)을 같은 사용자로 부른다 — 언제나 비공개이고 알림이 가지 않는다.
 * 관리자 양식·꾸러미·보드 템플릿은 카드를 만들지 않고 고르는 화면을 알려 준다.
 */

import { boardOnCard } from "../../core/openCard.js";
import crypto from "crypto";
import { z } from "zod";
import { BOARD_ACTIVITY, BOARD_POST, TEMPLATE_FORMAT_VERSION } from "../../../constants/templates.js";
import { canManageForm } from "../../../services/altForms.js";
import { isBoardWriter } from "../../../services/boards.js";
import { countTemplateUse, isOwner, payloadForApply, revisionOf } from "../../../services/templates.js";
import { AlterError } from "../../core/errors.js";
import { squashName } from "../../core/nameFilter.js";
import { quoteWith } from "../../core/particle.js";
import { openTitle, say, sayAs, sayJoin } from "../../core/say.js";
import { kindOf, kindsOf } from "../../core/sayLine.js";
import { defineTool } from "../defineTool.js";
import { boardLabel, loadManageableBoards, missingBoardAsk, pickBoard } from "../lib/boardTargets.js";
import { callController } from "../lib/controllerCall.js";
import { savedPostText } from "../lib/postText.js";
import { chooseBoardAsk } from "../lib/saidBoard.js";
import { verifySavedForm } from "../lib/savedRead.js";
import { editPath, pageLink, postPath } from "../lib/screenPaths.js";
import { contentStamp, docOf, fillDoc, mayHaveMoreSlots, slotProblem, slotsOf, unsaidNumbers, verifyFilledPost } from "../lib/templateDoc.js";
import { canFillKind, kindName, resolveTemplate, templateRow, templateScreen } from "../lib/templateFind.js";

const idText = (value) => String(value?._id ?? value ?? "");
const invalid = (summary, more = {}) => ({ error: "INVALID_INPUT", summary, ...more });
const stamp = (template) => `${idText(template)}:${revisionOf(template)}:${new Date(template.updatedAt || 0).getTime()}`;

const input = z
  .object({
    template: z.string().trim().min(1).max(120).describe("find_templates가 준 id(또는 이름)"),
    board: z.string().trim().max(80).optional().describe("만들 보드 이름. 비우면 지금 연 보드"),
    title: z.string().trim().min(1).max(120).optional().describe("새 문서·활동 제목. 비우면 템플릿 이름"),
    values: z
      .array(z.object({ slot: z.number().int().min(1).max(200).describe("칸 번호"), value: z.string().trim().max(4000) }).strict())
      .max(60)
      .optional()
      .describe("문서 템플릿: 칸마다 넣을 값. 모르는 칸은 빼고, 빈 양식 그대로면 []"),
  })
  .strict();

const boardCheck = (kind) => (kind === BOARD_ACTIVITY ? canManageForm : (board, user) => isBoardWriter(board, user, "teacher"));
const loadBoards = async (ctx, kind) => (await loadManageableBoards(ctx, { check: boardCheck(kind) })).filter((board) => !idText(board).startsWith("course:"));

/** 만들 보드. 말하지 않았거나 여럿이면 고르는 카드를 낸다(write_post와 같은 규칙). */
const chooseBoard = async (ctx, name, kind) => {
  const what = kind === BOARD_ACTIVITY ? "만들" : "쓸";
  const boards = await loadBoards(ctx, kind);
  if (!boards.length) return { error: `${kind === BOARD_ACTIVITY ? "활동을 만들" : "글을 쓸"} 수 있는 보드가 없습니다. 보드 관리자에게 글쓴이 권한을 받아야 합니다.` };
  const onCard = boardOnCard(ctx, "use_template", name);
  const picked = pickBoard(boards, onCard.name, ctx.pageContext?.boardId, { message: ctx.userMessage ?? ctx.message ?? "", heard: onCard.heard });
  if (picked.board) return { board: picked.board };
  const candidates = picked.candidates?.length ? picked.candidates : boards;
  if (picked.said) return missingBoardAsk(ctx, { phrase: picked.said, candidates, what, allowNew: false });
  const asked = chooseBoardAsk(ctx, { candidates, what, query: name, missed: picked.missed });
  return asked || { error: `어느 보드에 ${what}지 사용자에게 물으세요: ${candidates.slice(0, 6).map((board) => `「${boardLabel(board)}」`).join(", ")}.` };
};

/** 이름이 맞는 템플릿이 여럿이면 사람이 고른다. */
const whichTemplate = (ctx, hits) => {
  const rows = hits.slice(0, 6).map(templateRow);
  const list = rows.map((row) => `「${row.title}」(${row.kind}, ${row.scope}, id ${row.id})`).join(", ");
  if ((ctx?.mode && ctx.mode !== "chat") || ctx?.decideForMe) return invalid(`맞는 템플릿이 여럿입니다: ${list}. 하나의 id로 다시 부르세요.`);
  return invalid(`맞는 템플릿이 여럿이라 고르는 카드를 띄웠습니다: ${list}. 대신 고르지 말고 어느 것인지 물었다고 답하세요. 아직 아무것도 저장하지 않았습니다.`, {
    ask: {
      id: crypto.randomBytes(8).toString("hex"),
      question: "맞는 템플릿이 여럿이에요. 어느 템플릿으로 할까요?",
      facts: `맞는 템플릿은 ${hits.length}개예요.`,
      ...kindsOf({ question: kindOf("read.ask.templateWhich"), facts: kindOf("read.ask.templateCount", { n: hits.length }) }),
      options: rows.map((row) => ({ label: row.title.slice(0, 60), ref: row.id, description: [row.kind, row.scope, row.description].filter(Boolean).join(" · ").slice(0, 120) })),
      multiple: false,
      allowText: true,
      decideForMe: false,
    },
  });
};

/** 쓸 수 있는 템플릿 하나, 아니면 모델에게 줄 까닭. */
const chooseTemplate = async (ctx, wanted) => {
  if (isOwner(ctx.user)) return invalid("소유자 계정은 학교 보드에 템플릿을 적용하지 않습니다.");
  const { template, hits, similar } = await resolveTemplate(ctx, wanted);
  if (!template) {
    if (hits.length > 1) return whichTemplate(ctx, hits);
    const near = similar.map((one) => `「${one.title}」`).join(", ");
    return invalid(`${quoteWith(String(wanted).slice(0, 60), "이라는/라는")} 템플릿을 찾지 못했습니다(없거나 볼 수 없음).${near ? ` 비슷한 것: ${near}.` : ""} 대신 고르지 말고 사용자에게 물으세요.`);
  }
  if (!canFillKind(template.kind)) {
    const screen = templateScreen(template.kind);
    return invalid(`${quoteWith(template.title, "은/는")} ${kindName(template.kind)} 템플릿이라 Alter가 적용하지 않습니다. ${screen.where}에서 고른다고 알려 주세요.`, { links: [screen.link] });
  }
  if (!(template.version <= TEMPLATE_FORMAT_VERSION)) return invalid("이 템플릿은 새 형식이라 지금은 적용할 수 없습니다.");
  return { template };
};

const headCard = (board, title, template, more = []) => ({
  fields: [
    { label: "보드", value: boardLabel(board) },
    { label: "제목", value: title },
    { label: "공개", value: "비공개 초안" },
    { label: "템플릿", value: template.title },
    ...more,
  ],
});

const slotName = (slot) => `${slot.index + 1}. ${slot.label}`;
const planPost = (ctx, { template, board, title, values }) => {
  const doc = docOf(template);
  const slots = slotsOf(doc.content);
  const problem = slotProblem(slots, values || []);
  if (problem) return invalid(`${problem} find_templates로 칸 번호를 다시 보세요.`);
  if (slots.length && !values) {
    return invalid(`이 템플릿에는 채울 칸이 ${slots.length}개 있습니다. find_templates(query: "${idText(template)}")로 칸을 읽고 values에 칸 번호별 값을 넣어 다시 부르세요. 사용자가 빈 양식을 원하면 values: []로 부르세요.`);
  }
  const valueOf = new Map((values || []).map((one) => [one.slot, one.value]));
  const filled = slots.filter((slot) => valueOf.has(slot.index + 1)).map((slot) => ({ label: slotName(slot), value: valueOf.get(slot.index + 1) }));
  const blank = slots.filter((slot) => !valueOf.has(slot.index + 1));
  const numbers = unsaidNumbers(values, [ctx.userMessage ?? ctx.message, ctx.taskRequest, ctx.heard].join("\n"));
  const notes = [
    say("say.note.templateDraft").text,
    say(slots.length ? "say.note.templateSkeleton" : "say.note.templateNoSlots").text,
    mayHaveMoreSlots(doc.content) ? say("say.note.templateMoreSlots").text : "",
    numbers.length ? say("say.note.templateNumbers", { numbers: numbers.slice(0, 12).join(", ") }).text : "",
  ].filter(Boolean);
  const head = headCard(board, title, template, blank.length ? [{ label: "빈칸", value: blank.map(slotName).join(", ") }] : []);
  const groups = filled.length > 12 ? [filled.slice(0, 12), filled.slice(12, 24)] : [filled];
  return {
    summary: sayAs(`「${boardLabel(board)}」 보드에 템플릿 ${quoteWith(template.title, "으로/로")} 새 문서 ${quoteWith(title, "을/를")} 비공개 초안으로 만듭니다.`, "say.summary.templatePost", { board: boardLabel(board), template: template.title, title }).text,
    card: [{ ...head, note: sayJoin(notes, " ") }, ...groups.filter((fields) => fields.length).map((fields) => ({ title: say("say.word.filledSlots").text, fields }))],
    ...(blank.length || numbers.length
      ? { followUp: [blank.length ? `비워 둔 칸(${blank.slice(0, 12).map(slotName).join(", ")})을 답에 알리고, 알려 주면 채우겠다고 하세요.` : "", numbers.length ? `대화에 없던 숫자(${numbers.slice(0, 12).join(", ")})는 사용자가 확인해야 한다고 알리세요.` : ""].filter(Boolean).join(" ") }
      : {}),
  };
};

const planActivity = async (ctx, { template, board, title, values }) => {
  if (values?.length) return invalid("활동 템플릿은 칸을 채우지 않습니다. values 없이 만들고, 문항을 고칠 것은 만든 뒤 edit_activity로 하세요.");
  const { portable, missing } = await payloadForApply(ctx.user, template);
  const notes = [
    say("say.note.templateDraft").text,
    missing ? say("say.note.templatePeopleMissing", { n: missing }).text : "",
    portable.settings?.weekdaySchedule?.enabled ? say("say.note.templateNoPeriod").text : "",
  ].filter(Boolean);
  return {
    summary: sayAs(`「${boardLabel(board)}」 보드에 템플릿 ${quoteWith(template.title, "으로/로")} 새 활동 ${quoteWith(title, "을/를")} 비공개로 만듭니다.`, "say.summary.templateActivity", { board: boardLabel(board), template: template.title, title }).text,
    card: { ...headCard(board, title, template, [{ label: "문항", value: String((portable.fields || []).length) }]), note: sayJoin(notes, " ") },
  };
};

const commitPost = async (ctx, data, { template, board, title }) => {
  const doc = docOf(template);
  const content = fillDoc(doc.content, data.values || []);
  const create = ctx.deps?.postControllers?.create || (await import("../../../controllers/posts.js")).create;
  const { post } = await callController(create, {
    user: ctx.user,
    body: { board: idText(board), title, content, isDraft: true, ...(doc.category ? { category: doc.category } : {}) },
    label: "템플릿으로 문서 만들기",
    forbidden: "이 보드에 글을 쓸 권한이 없습니다. 보드 관리자에게 글쓴이 권한을 받아야 합니다.",
  });
  await countTemplateUse(template._id);
  const id = idText(post);
  const blanks = slotsOf(doc.content).length - (data.values || []).length;
  const made = sayAs(`「${boardLabel(board)}」 보드에 문서 ${quoteWith(title, "을/를")} 비공개 초안으로 만들었습니다.`, "say.done.templatePost", { board: boardLabel(board), title }).text;
  return {
    summary: sayJoin([made, ...(blanks ? [say("say.done.templateBlanks", { n: blanks }).text] : [])], " "),
    readBack: savedPostText(post?.title ?? title, post?.content ?? content),
    links: id ? [pageLink(openTitle(title), postPath(idText(board), id))] : [],
    refresh: "boards",
    ...(id ? { saved: { kind: "post", id } } : {}),
    expect: { title, isDraft: true, board: idText(board), content: contentStamp(content) },
  };
};

const commitActivity = async (ctx, { template, board, title }) => {
  const apply = ctx.deps?.applyTemplate || (await import("../../../controllers/templates.js")).apply;
  const { form } = await callController(apply, {
    user: ctx.user,
    params: { _id: idText(template) },
    body: { board: idText(board), title, ...(ctx.seasonId ? { season: idText(ctx.seasonId) } : {}) },
    label: "템플릿으로 활동 만들기",
    forbidden: "이 보드에 활동을 만들 권한이 없습니다. 보드 관리자에게 글쓴이 권한을 받아야 합니다.",
  });
  const id = idText(form);
  return {
    summary: sayAs(`「${boardLabel(board)}」 보드에 활동 ${quoteWith(title, "을/를")} 비공개로 만들었습니다.`, "say.done.templateActivity", { board: boardLabel(board), title }).text,
    links: id ? [pageLink(openTitle(title), editPath(idText(board), id))] : [],
    refresh: "boards",
    ...(id ? { saved: { kind: "activity", id } } : {}),
    expect: { id, title, fieldCount: (template.payload?.fields || []).length, isDraft: true },
  };
};

export default defineTool({
  name: "use_template", mcp: "off",
  label: "템플릿으로 만들기",
  activity: "템플릿으로 만드는 중",
  description: "저장된 템플릿으로 보드에 새 문서를 쓰거나(칸 번호별 값만 주면 양식은 그대로) 새 활동을 만듭니다. 둘 다 비공개로 만듭니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: { kind: "write", channel: "tool", confirmation: "both", studentAllowed: false, requiredRoles: ["owner", "admin", "manager", "teacher"], costTier: "low" },
  promptHints: ["템플릿으로 쓰기: use_template(양식 글을 다시 쓰지 말고 칸 값만)."],
  include: (deps = {}) => Array.isArray(deps.work) && deps.work.includes("template"),
  async propose(ctx, asked) {
    // 빈 값으로 준 칸은 비워 둔 칸이다.
    const data = { ...asked, ...(asked.values ? { values: asked.values.filter((one) => one.value) } : {}) };
    const chosen = await chooseTemplate(ctx, data.template);
    if (chosen.error) return chosen;
    const { template } = chosen;
    const place = await chooseBoard(ctx, data.board, template.kind);
    if (!place.board) return invalid(place.error, place.ask ? { ask: place.ask } : {});
    const { board } = place;
    const title = data.title || String(template.title).slice(0, 120);
    const plan = template.kind === BOARD_POST ? planPost(ctx, { template, board, title, values: data.values }) : await planActivity(ctx, { template, board, title, values: data.values });
    if (plan.error) return plan;
    return {
      ...plan,
      input: { template: idText(template), board: idText(board), title, ...(template.kind === BOARD_POST ? { values: data.values || [] } : {}) },
      target: `template:${idText(board)}:${squashName(title)}`,
      pin: stamp(template),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const { template } = await resolveTemplate(ctx, data.template);
    if (!template) throw new AlterError("NOT_FOUND", 404, "템플릿이 지워졌거나 더는 볼 수 없습니다. 다시 요청해 주세요.");
    if (pin && stamp(template) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 템플릿이 바뀌었습니다. 다시 요청해 주세요.");
    const board = (await loadBoards(ctx, template.kind)).find((one) => idText(one) === String(data.board));
    if (!board) throw new AlterError("FORBIDDEN", 403, "이 보드에 만들 권한이 없어졌거나 보드를 찾지 못했습니다.");
    const target = { template, board, title: data.title };
    return template.kind === BOARD_POST ? commitPost(ctx, data, target) : commitActivity(ctx, target);
  },
  // 저장 뒤 다시 읽기(#879): 문서는 본문까지, 활동은 문항 수·비공개까지 견준다.
  verify: (ctx, data, done) => (done?.saved?.kind === "activity" ? verifySavedForm(ctx.academyId, done.expect) : verifyFilledPost(ctx.academyId, done)),
});
