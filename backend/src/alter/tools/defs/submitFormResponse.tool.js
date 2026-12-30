/**
 * 보드 활동(양식)에 내 응답을 낸다. 확인 카드에 낼 답을 보이고, 누르면 화면과 같은 응답 저장 컨트롤러로 낸다(#1362).
 *
 * 전에는 응답을 낼 도구가 없어 「지금 연 활동에 내 응답으로 '파랑0829'를 제출해 줘」에 「직접 제출하는 기능을
 * 지원하지 않는다」고만 답했고, 활동이 비공개라 못 내는 것인지도 말하지 못했다. 값의 꼴·검사는
 * tools/lib/responseAnswers.js, 활동 고르기와 낼 수 있는지는 tools/lib/respondTarget.js가 한다.
 * 기안문(양식 문서)·결재선이 있는 활동은 값 없이 부르면 채울 자리와 결재선을 알려 주고, 값을 받으면 양식에 채워
 * 카드로 낸다(lib/formalResponse.js). 파일·서명처럼 화면에서만 넣는 필수 칸이 있으면 나머지를 채워 임시 저장한다.
 */

import { openTitle, sayJoin, say, sayParts } from "../../core/say.js";
import { z } from "zod";
import { canModifyForm } from "../../../services/altForms.js";
import { openCardOf } from "../../core/openCard.js";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { respondPath } from "../lib/formFinder.js";
import { buildFormalResponse, isFormalForm } from "../lib/formalResponse.js";
import { FORMAL_FIX, clausesOf, formalAnswerNote, lineTalk, sameCardNote, formalFacts, formalSheet, rulesFor } from "../lib/formalSheet.js";
import { answerGuide, buildResponseData, cannotSubmitFor } from "../lib/responseAnswers.js";
import { withFollowUp } from "../lib/publishAsk.js";
import { settlePeople } from "../lib/formalSaid.js";
import { nameOf } from "../lib/formalPeople.js";
import { draftDayLine, saidDatesFirst, withDraftDay } from "../lib/saidDates.js";
import { closedReason, isWeekdayForm, lastApprovalLine, pickRespondForm, priorResponse, respondCandidates } from "../lib/respondTarget.js";
import { newNumbers } from "../lib/newNumbers.js";
import { readSheetRow } from "../lib/savedRead.js";
import { isNullText } from "../lib/modelText.js";
import { zoneOf } from "../../core/time.js";

const answer = z.string().max(4000);

const input = z
  .object({
    activity: z.string().trim().max(120).optional().describe("활동 이름·id. 비우면 연 화면의 활동"),
    answers: z
      .array(
        z
          .object({
            question: z.string().trim().max(200).optional().describe("문항 번호나 글. 칸이 하나면 비움"),
            answer: answer.describe("말한 답 그대로(여럿은 쉼표, 체크 예·아니오, 날짜 YYYY-MM-DD, 사람은 이름)"),
          })
          .strict()
      )
      .max(50)
      .optional(),
    document: z
      .array(z.object({ slot: z.string().trim().min(1).max(120), value: z.string().max(12000), field: z.string().trim().max(120).optional() }).strict())
      .max(60)
      .optional()
      .describe("기안문 자리별 값. slot은 자리 번호나 이름"),
    approvers: z
      .array(z.object({ step: z.string().trim().max(60).optional().describe("단계 이름"), person: z.string().trim().min(1).max(60) }).strict())
      .max(10)
      .optional()
      .describe("지정할 결재자"),
    approvalGroup: z.string().trim().max(60).optional().describe("결재선 묶음 이름"),
    circulation: z.array(z.string().trim().min(1).max(60)).max(50).optional().describe("회람할 사람·묶음"),
    draft: z.boolean().optional().describe("제출하지 않고 임시 저장"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const fail = (summary) => ({ error: "INVALID_INPUT", summary });
const where = (hit) => `「${hit.board.name}」 보드의 활동 「${hit.form.title}」`;

const controllers = async (ctx) => ctx.deps?.sheetRowControllers || (await import("../../../controllers/altSheetRows.js"));

const screenLink = (hit) => ({
  kind: "page",
  title: `「${String(hit.form.title).slice(0, 30)}」 응답 화면`,
  path: respondPath(idText(hit.board), idText(hit.form)),
  continues: true,
});

/** 고치는 중인 카드가 이 도구의 카드면 그 입력(이미 사용자에게 보인 결재자가 들어 있다). */
const shownInput = (ctx) => openCardOf(ctx)?.items.find((one) => one.toolName === "submit_form_response")?.input || null;

/**
 * 같은 턴에 다시 부르면 앞 카드를 고친 것으로 볼 대상. 첫 줄만 더해 다시 부른 기안이 앞 카드와 합쳐져, 누르면 같은 기안이 두 번
 * 올라갈 카드가 나왔다(2026-12-26 forms tf-outside). 여러 번 내는 활동은 제목(첫 값)이 다르면 다른 응답이다.
 */
const sameResponse = (hit, prior, first) => `response:${idText(hit.form)}${prior.kind === "more" ? `|${String(first || "").split(" ").join("")}` : ""}`;

/** 만든 카드가 누르면 무엇이 되는지. 채워 내기 스킬(runners/chat/filingDelegate.js)이 답의 끝 문장을 이것으로 적는다. */
const noteCard = (ctx, built = {}, candidates = []) => {
  if (!ctx.turnFacts) return;
  const fixed = (built.line || []).filter((step) => step.mode === "fixed").map((step) => nameOf(step.approver)); // 이미 정해진 사람은 고를 후보가 아니다
  ctx.turnFacts.filedCard = { draft: Boolean(built.draft), blank: built.blank || built.left || [], unpicked: built.unpicked || [], files: built.byHand || [], first: built.line?.find((step) => step.approver)?.approver?.userName || "", candidates: candidates.map(nameOf).filter((name) => !fixed.includes(name)) };
};

const proposeFormal = async (ctx, given, hit, lead) => {
  if (isWeekdayForm(hit.form)) {
    return { read: true, summary: `${lead}: 요일마다 회차를 고르는 활동이라 응답 화면에서 채웁니다. 바로가기를 주세요.`, links: [screenLink(hit)] };
  }
  const prior = await priorResponse(ctx, hit.form);
  if (prior.kind === "done") return fail(`${lead}: 이미 응답을 냈고 이 활동은 다시 내기(재제출)를 받지 않습니다.`);
  const facts = await formalFacts(ctx, hit);
  // 모르는 자리를 빈 글로 넘기는 것은 비워 두겠다는 뜻이다(다시 부르게 하면 호출만 는다).
  const wanted = { ...given, approvalGroup: isNullText(given.approvalGroup) ? undefined : given.approvalGroup || undefined, approvers: given.approvers?.filter((one) => !isNullText(one.person)), document: given.document?.filter((one) => one.value.trim() && !isNullText(one.value)), answers: given.answers?.filter((one) => one.answer.trim()) };
  const settled = settlePeople(hit.form, wanted, {
    // 「알아서 정해 줘」로 맡긴 턴은 모델이 고른 결재자를 쓴다(카드에 보이고 누르기 전에는 나가지 않는다).
    said: ctx.decideForMe ? "" : [ctx.userMessage ?? ctx.message, ctx.taskRequest, ctx.heard].filter(Boolean).join("\n"),
    now: ctx.userMessage ?? ctx.message ?? "",
    told: [ctx.userHeard, ctx.taskRequest, ctx.userMessage ?? ctx.message].filter(Boolean).join("\n"),
    candidates: facts.candidates.approval,
    last: await lastApprovalLine(ctx, hit.form),
    before: shownInput(ctx),
  });
  const data = { ...settled.data, document: withDraftDay(settled.data.document, draftDayLine(ctx.userMessage ?? ctx.message, ctx.heard)) };
  if (!data.document?.length && !data.answers?.length) {
    const guide = await formalSheet(ctx, hit, facts);
    return { read: true, summary: `${lead}: 양식의 자리입니다. 값을 넣어 submit_form_response를 다시 부르면 코드가 양식에 채워 확인 카드로 냅니다.\n${guide}`, links: [screenLink(hit)] };
  }
  const built = buildFormalResponse(hit.form, data, facts);
  if (built.error) return fail(`${lead}: ${built.error}`);
  const again = data.document?.length ? saidDatesFirst(ctx, built.given.join("\n")) : null;
  if (again) return again;
  const rules = data.document?.length ? await rulesFor(ctx) : null;
  const known = [ctx.userMessage ?? ctx.message, ctx.taskRequest, ctx.heard, rules?.text, facts.today.split("-").join(" "), ...built.totals].join("\n");
  const unsaid = newNumbers(built.given, known);
  noteCard(ctx, built, facts.candidates.approval);
  const at = { board: hit.board.name, title: hit.form.title };
  const notes = [
    say(built.draft ? "say.note.formalDraft" : built.line.length ? "say.note.formalSubmit" : "say.note.responseSeen").text,
    prior.kind === "replace" && !built.draft ? say("say.note.responseReplace").text : "",
    built.left.length ? say("say.note.formalLeft", { list: built.left.slice(0, 12).join(", ") }).text : "",
    unsaid.length ? say("say.note.formalNumbers", { list: unsaid.slice(0, 10).join(", ") }).text : "",
    built.manual.length ? say("say.note.formalManual", { list: built.manual.join(", ") }).text : "",
  ].filter(Boolean);
  // 카드에 보인 결재자가 그대로 저장되게 이름 대신 아이디로 적는다(같은 이름·이름이 바뀐 사람).
  const picks = data.approvalGroup ? undefined : built.line.filter((step) => step.mode === "pick" && step.approver).map((step) => ({ step: step.label, person: step.approver.userId }));
  return {
    summary: say(built.draft ? "say.summary.responseDraft" : "say.summary.responseSubmit", at).text,
    card: { fields: built.card, note: sayJoin(notes, " ") },
    target: sameResponse(hit, prior, built.card[0]?.value),
    ...withFollowUp(sameCardNote(ctx, data) + formalAnswerNote(built, facts.candidates.approval, Boolean(shownInput(ctx)) || leftOpen(ctx), lineTalk(ctx))),
    guide: FORMAL_FIX,
    ...(built.draft ? { links: [screenLink(hit)] } : {}),
    input: { ...data, activity: idText(hit.form), ...(picks?.length ? { approvers: picks } : {}), ...(built.draft && (given.draft || !built.unpicked.length) ? { draft: true } : {}) }, // 결재자만 비어 임시 저장인 것은 적지 않는다: 결재자를 넣어 고치면 제출 카드가 된다
  };
};

/** 「결재자는 미지정으로 둬」(#2847 38묶음: 그래도 세 번 이어 물음). */
const LEFT_OPEN = "미지정";
/** 「결재선은 비워 둬」(57·58묶음: 비워 두라고 했는데 후보 일곱 명을 늘어놓고 다시 물음). */
const SIGN_LINE = "결재";
const EMPTIED = "비워";
/** 「결재선은 따로 지정하지 않을게」(57묶음). */
const NOT_PICKED = "지정하지않";
/** 앞 턴에 한 말도 본다: 세 번째 턴에 다시 말하지 않자 후보를 또 늘어놓았다(41묶음). */
const leftOpen = (ctx) => clausesOf(ctx.userMessage ?? ctx.message, ctx.heard).some((part) => part.includes(LEFT_OPEN) || (part.includes(SIGN_LINE) && (part.includes(EMPTIED) || part.replace(/\s+/g, "").includes(NOT_PICKED))));
const commitFormal = async (ctx, data, hit) => {
  const built = buildFormalResponse(hit.form, data, await formalFacts(ctx, hit));
  if (built.error) throw new AlterError("INVALID_INPUT", 400, built.error);
  const api = await controllers(ctx);
  const made = await callController(built.draft ? api.saveDraft : api.create, {
    user: ctx.user,
    body: { form: idText(hit.form), data: built.data },
    label: built.draft ? "임시 저장" : "응답 제출",
    forbidden: "이 활동에 응답을 낼 권한이 없습니다.",
  });
  const id = idText(made?.row);
  // 결재·회람 값은 서버가 결재선에 맞춰 다시 짓는다. 다시 읽기는 글로 낸 칸만 견준다.
  const plain = Object.fromEntries(Object.entries(built.data).filter(([, value]) => typeof value === "string"));
  return {
    summary: built.draft
      ? say("say.done.responseDraft", { title: hit.form.title }).text
      : say("say.done.responseFormal", { title: hit.form.title, first: built.line.find((step) => step.approver)?.approver?.userName || "-" }).text,
    links: [{ ...screenLink(hit), ...(built.draft ? {} : { title: openTitle(hit.form.title), continues: undefined }) }],
    refresh: "boards",
    ...(id ? { expect: { id, data: plain } } : {}),
  };
};

/** 답이 이보다 많으면 카드에 칸마다 한 줄로 보인다. */
const FEW_LINES = 2;
const simpleFacts = async (ctx, hit, data) => ({
  people: (await respondCandidates(ctx, hit)).circulation,
  now: ctx.now instanceof Date ? ctx.now : new Date(),
  zone: zoneOf(ctx),
  draft: data.draft === true,
});

const simpleCard = ({ hit, prior, built, data }) => {
  const at = { board: hit.board.name, title: hit.form.title };
  const notes = [
    say(built.draft ? "say.note.formalDraft" : "say.note.responseSeen").text,
    prior.kind === "replace" && !built.draft ? say("say.note.responseReplace").text : "",
    built.left.length ? say("say.note.formalLeft", { list: built.left.join(", ") }).text : "",
    built.manual.length ? say("say.note.formalManual", { list: built.manual.join(", ") }).text : "",
  ].filter(Boolean);
  const told = [
    built.hidden.length ? `지금 답에서는 보이지 않는 칸이라 뺀 값: ${built.hidden.join(", ")}. 사용자가 말한 값이면 답에서 알리세요.` : "",
    built.manual.length ? `${built.manual.join(", ")} 칸은 응답 화면에서만 넣을 수 있습니다. 답에서 한 번 알리세요.` : "",
    built.draft ? "누르면 임시 저장만 되고 제출되지 않습니다. 화면에서 남은 칸을 채워 제출해야 한다고 적으세요." : "누르면 바로 제출됩니다.",
  ].filter(Boolean).join(" ");
  return {
    summary: say(built.draft ? "say.summary.responseDraft" : "say.summary.responseSubmit", at).text,
    card: { fields: built.shown, note: sayJoin(notes, " ") },
    target: sameResponse(hit, prior, built.lines[0]),
    ...withFollowUp(told),
    ...(built.draft ? { links: [screenLink(hit)] } : {}),
    input: { activity: idText(hit.form), answers: data.answers, ...(data.draft ? { draft: true } : {}) },
  };
};

export default defineTool({
  name: "submit_form_response", mcp: "off",
  label: "응답 내기",
  activity: "응답 내는 중",
  description:
    "보드 활동(퀴즈·설문·신청·기안·품의)에 내 응답을 확인 카드로 냅니다(낸 응답 고치기도). 칸을 모르면 activity만 넣어 부르면 채울 칸과 결재선을 줍니다. 낼 수 없으면(비공개·마감) 까닭을 줍니다.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "boards",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: ["활동에 내 응답 제출, 기안·품의 올리기: submit_form_response."],
  include: (deps = {}) => wantsBoardWork(deps, "form", "approval", "filing"),
  async propose(ctx, data) {
    const picked = await pickRespondForm(ctx, data.activity);
    if (picked.error) return fail(picked.error);
    const { hit } = picked;
    const lead = `${where(hit)}${picked.note ? `(${picked.note})` : ""}`;
    if (!hit.check.allowed) {
      if (!hit.form.isDraft) return fail(`${lead}: ${closedReason(hit.check)}`);
      // 비공개라 못 내면, 공개로 바꿀 수 있는 사람(작성자)에게는 그 활동 id를 넣은 공개 카드를 바로 내게 한다(#1362).
      // 이름으로 다시 찾다가 놓치면 모델이 「권한이 없다」고 답했다. 바꿀 수 없는 사람에게는 누가 바꾸는지만 알린다.
      if (!canModifyForm(hit.form, hit.board, ctx.user)) return fail(`${lead}: ${closedReason(hit.check)} 공개로 바꾸는 것은 활동 작성자(${hit.form.creatorName || "만든 사람"})만 할 수 있습니다.`);
      const offer = { tool: "change_setting", card: true, text: `${lead}: 공개(게시)로 바꾸면 응답을 낼 수 있습니다. change_setting setting "activity.visibility", value "공개", target "${idText(hit.form)}"` };
      return { ...fail(`${lead}: ${closedReason(hit.check)} 이 계정은 작성자라 공개로 바꿀 수 있습니다.`), offer };
    }
    if (isFormalForm(hit.form)) return proposeFormal(ctx, data, hit, lead);
    const why = cannotSubmitFor(hit.form, { weekday: isWeekdayForm(hit.form) });
    if (why) {
      return {
        read: true,
        summary: `${lead}: ${why} Alter가 대신 내지 않습니다. 아래 응답 화면 바로가기를 주세요(그 화면에서 응답 초안이 칸을 채우고, 제출은 사용자가 합니다).`,
        links: [screenLink(hit)],
      };
    }
    const prior = await priorResponse(ctx, hit.form);
    if (prior.kind === "done") return fail(`${lead}: 이미 응답을 냈고 이 활동은 다시 내기(재제출)를 받지 않습니다.`);
    if (!data.answers?.length) return { read: true, summary: `${lead}: 채울 칸입니다. 사용자가 말한 값을 answers에 넣어 submit_form_response를 다시 부르면 확인 카드로 냅니다. 말하지 않은 필수 칸만 한 번에 물으세요.\n${answerGuide(hit.form)}`, links: [screenLink(hit)] };
    const built = buildResponseData(hit.form, data.answers, await simpleFacts(ctx, hit, data));
    if (built.error) return fail(`${lead}: ${built.error}\n칸 목록:\n${answerGuide(hit.form)}`);
    noteCard(ctx, built);
    if (built.lines.length > FEW_LINES || built.draft || built.manual.length || built.hidden.length) return simpleCard({ hit, prior, built, data });
    const replace = prior.kind === "replace" ? " 이미 낸 내 응답을 이 답으로 바꿉니다." : "";
    return {
      // 글자는 전과 같다. 조각마다 종류를 붙인다(답 줄은 사용자 글이라 값으로). 고른 까닭(note)이 붙으면 원문도 펼쳐 볼 수 있다.
      summary: sayParts(`${lead}에 내 응답을 냅니다.${replace} ${built.lines.join(" / ")}. 내면 활동 담당자가 응답을 봅니다.`, [
        ["say.summary.responseSubmit", { board: hit.board.name, title: hit.form.title }],
        picked.note ? null : undefined,
        replace ? ["say.note.responseReplace"] : undefined,
        ["say.part.answers", { list: built.lines.join(" / ") }],
        ["say.note.responseSeen"],
      ]),
      input: { activity: idText(hit.form), answers: data.answers },
      target: sameResponse(hit, prior, built.lines[0]),
    };
  },
  async commit(ctx, data) {
    const picked = await pickRespondForm(ctx, data.activity);
    if (picked.error) throw new AlterError("NOT_FOUND", 404, picked.error);
    const { hit } = picked;
    if (!hit.check.allowed) throw new AlterError("FORBIDDEN", 403, closedReason(hit.check));
    if (isFormalForm(hit.form)) return commitFormal(ctx, data, hit);
    const built = buildResponseData(hit.form, data.answers, await simpleFacts(ctx, hit, data));
    if (built.error) throw new AlterError("INVALID_INPUT", 400, built.error);
    const api = await controllers(ctx);
    const made = await callController(built.draft ? api.saveDraft : api.create, {
      user: ctx.user,
      body: { form: idText(hit.form), data: built.data },
      label: built.draft ? "임시 저장" : "응답 제출",
      forbidden: "이 활동에 응답을 낼 권한이 없습니다.",
    });
    const id = idText(made?.row);
    return {
      summary: built.draft ? say("say.done.responseDraft", { title: hit.form.title }).text : `「${hit.form.title}」에 내 응답을 냈습니다: ${built.lines.join(" / ")}.`,
      links: [{ ...screenLink(hit), ...(built.draft ? {} : { title: openTitle(hit.form.title), continues: undefined }) }],
      refresh: "boards",
      ...(id ? { expect: { id, data: built.data } } : {}),
    };
  },
  // 저장 뒤 다시 읽기(#879): 낸 응답이 남았고 값이 낸 대로인지.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.id) return null;
    const row = await readSheetRow(ctx.academyId, expect.id);
    if (!row || row.isActive === false) return { ok: false, note: "낸 응답을 찾지 못했습니다." };
    const saved = row.data || {};
    const same = Object.entries(expect.data).every(([key, value]) => JSON.stringify(saved[key]) === JSON.stringify(value));
    return same ? { ok: true } : { ok: false, note: "저장된 응답 값이 낸 값과 다릅니다." };
  },
});
