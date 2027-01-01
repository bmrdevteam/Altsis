/**
 * 알림마다 Alter가 할 수 있는 일 하나를 고르고(제안), 누르면 시작한다.
 *
 * 제안은 저장하지 않고 읽을 때마다 지금 상태로 다시 고른다: 다 냈거나 이미 처리했으면 사라진다. 고르는 데 AI를 쓰지 않는다.
 *  - remind   마감 알림 · 제출 요청 결과 → 안 낸 사람에게 응답 요청 (확인 카드, AI 없음)
 *  - approve  결재 요청 → 낸 답을 보고 승인 (확인 카드, AI 없음)
 *  - addEvent 날짜가 든 새 글 → 내 일정에 넣기 (누르면 Alter 대화)
 *  - prep     상담 일정 알림 → 준비할 것 보기 (누르면 Alter 대화)
 * remind·approve는 Alter의 쓰기 도구가 만드는 확인 카드를 모델 없이 그대로 만들어 대화에 넣는다. 저장·보내기는 카드를 눌러야 한다.
 * addEvent·prep은 화면이 대화를 시작하며 무엇을 눌렀는지 함께 보내고, 턴 앞 사실은 alter/tools/lib/noticeFacts.js가 읽는다.
 */
import { AltForm, Board, CalendarEvent, FormReminder, Notification, Post } from "../models/index.js";
import { AlterError } from "../alter/core/errors.js";
import { placeFields } from "../alter/core/place.js";
import { resolveAlterContext } from "../alter/policy/access.js";
import { actorFromAlterCtx } from "../alter/policy/skillGate.js";
import { isConsultTitle } from "../alter/routing/rules/consultTitle.js";
import { appLinks } from "../alter/tools/lib/commitAccess.js";
import { canSeeEvent, upcomingDates } from "../alter/tools/lib/noticeFacts.js";
import { responsesLink } from "../alter/tools/lib/screenPaths.js";
import decideApprovals from "../alter/tools/defs/decideApprovals.tool.js";
import remindResponses from "../alter/tools/defs/remindResponses.tool.js";
import { proposeWrite } from "../alter/tools/writeConfirm.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { schoolTimeZone } from "../utils/schoolTime.js";
import { appendAlterTurn } from "./alterConversations.js";
import { canViewAllRows } from "./altForms.js";
import { boardAccess } from "./boardAccess.js";
import { tallySubmissions } from "./formRespondents.js";
import { isLiveDoc } from "./liveFormBoard.js";
import { readablePostIds } from "./livePostBoard.js";
import { getSchoolTodosForUser } from "./schoolTodos.js";

/** 한 번에 살펴볼 알림 수(최근 것부터). 알림 목록이 길어도 목록 읽기가 느려지지 않게 한다. */
const NOTICE_CAP = 30;
const LABEL_CHARS = 120;
const OID = /^[a-f0-9]{24}$/i;
const idText = (value) => String(value?._id ?? value ?? "");

/** 알림 하나에 맞는 제안의 종류(대상 상태는 아직 보지 않는다). 없으면 "". */
export const suggestKindOf = (notice) => {
  const entity = notice?.relatedEntity?.type;
  const type = notice?.notificationType;
  if (type === "formDeadline" && entity === "altForm") return "remind";
  if (type === "altFormApprovalRequest" && entity === "altSheetRow") return "approve";
  if (type === "newPost" && entity === "post") return "addEvent";
  if ((type === "reminder" || type === "scheduleStart") && entity === "calendarEvent") return "prep";
  return "";
};

/** 활동 id → 안 낸 사람 수. 닫혔거나 볼 권한이 없으면 뺀다. */
const missingByForm = async ({ academyId, user, now }, ids) => {
  const forms = await AltForm(academyId).find({ _id: { $in: ids }, isActive: true, isDraft: { $ne: true } }).lean();
  const boards = await Board(academyId).find({ _id: { $in: forms.map((form) => form.board) } }).lean();
  const boardOf = new Map(boards.filter(isLiveDoc).map((board) => [idText(board), board]));
  const out = new Map();
  await Promise.all(
    forms.map(async (form) => {
      const board = boardOf.get(idText(form.board));
      const closeAt = form.settings?.closeAt;
      if (!board || (closeAt && new Date(closeAt) <= now)) return;
      if (!canViewAllRows(form, board, user, await boardAccess(academyId, board, user))) return;
      out.set(idText(form), (await tallySubmissions(academyId, form, board)).missingIds.length);
    })
  );
  return out;
};

/** 활동 id → 내가 마지막으로 보낸 제출 요청. */
const lastReminders = async ({ academyId, user }, ids) => {
  const rows = await FormReminder(academyId).find({ sender: user._id, form: { $in: ids } }).sort({ sentAt: 1 }).select("form sentAt count").lean();
  return new Map(rows.map((row) => [idText(row.form), row]));
};

const remindSuggestions = async (scope, notices) => {
  const ids = [...new Set(notices.map((one) => idText(one.relatedEntity.id)))];
  const [missing, reminders] = await Promise.all([missingByForm(scope, ids), lastReminders(scope, ids)]);
  return notices.map((one) => {
    const formId = idText(one.relatedEntity.id);
    const sent = reminders.get(formId);
    if (sent && sent.sentAt > one.createdAt) return { kind: "remind", done: true, count: sent.count };
    return missing.get(formId) > 0 ? { kind: "remind", count: missing.get(formId) } : null;
  });
};

const approveSuggestions = async ({ academyId, school, user, seasonId }, notices) => {
  const todos = await getSchoolTodosForUser(academyId, school, user, seasonId || null);
  const mine = new Set((todos?.items || []).filter((item) => item?.kind === "approve" && item.rowId && item.fieldId).map((item) => idText(item.rowId)));
  return notices.map((one) => (mine.has(idText(one.relatedEntity.id)) ? { kind: "approve" } : null));
};

const eventSuggestions = async ({ academyId, user, now, timeZone }, notices) => {
  const ids = notices.map((one) => idText(one.relatedEntity.id));
  const [readable, posts] = await Promise.all([
    readablePostIds(academyId, ids, user),
    Post(academyId).find({ _id: { $in: ids } }).select("title content createdAt").lean(),
  ]);
  const dated = new Set(posts.filter((post) => upcomingDates(`${post.title || ""}\n${post.content || ""}`, now, timeZone, post.createdAt).length).map(idText));
  return ids.map((id) => (readable.has(id) && dated.has(id) ? { kind: "addEvent", entity: { type: "post", id } } : null));
};

const prepSuggestions = async ({ academyId, user, school }, notices) => {
  const ids = notices.map((one) => idText(one.relatedEntity.id));
  const events = await CalendarEvent(academyId).find({ _id: { $in: ids } }).select("title user scope school").lean();
  const consults = new Set(events.filter((event) => isConsultTitle(event.title) && canSeeEvent(event, user, school?._id)).map(idText));
  return ids.map((id) => (consults.has(id) ? { kind: "prep", entity: { type: "calendarEvent", id } } : null));
};

const BY_KIND = { remind: remindSuggestions, approve: approveSuggestions, addEvent: eventSuggestions, prep: prepSuggestions };

/** 여기서 Alter를 쓸 수 있는 교사인지 보고, 제안과 카드가 함께 쓰는 문맥을 만든다. 학생에게는 제안하지 않는다. */
const openScope = async ({ academyId, user, seasonId }) => {
  const access = await resolveAlterContext(academyId, user, seasonId, { runner: "chat", skipQuota: true, allowSchool: "staff" });
  if (access.role !== "teacher") throw new AlterError("PERMISSION_DENIED", 403, "권한이 없습니다.");
  return { academyId, user, ...access, ...placeFields(seasonId), timeZone: schoolTimeZone({ academy: access.academy }), now: new Date() };
};

const suggestionsFor = async (scope, notices) => {
  const groups = new Map();
  for (const one of notices) {
    const kind = suggestKindOf(one);
    if (kind) groups.set(kind, [...(groups.get(kind) || []), one]);
  }
  const out = {};
  await Promise.all(
    [...groups].map(async ([kind, list]) => {
      const found = await BY_KIND[kind](scope, list);
      list.forEach((one, i) => {
        if (found[i]) out[idText(one)] = found[i];
      });
    })
  );
  return out;
};

/**
 * 내 안 읽은 알림마다의 제안.
 * @returns {Promise<Record<string, { kind: string, count?: number, done?: boolean, entity?: { type: string, id: string } }>>}
 */
export const listNoticeSuggestions = async ({ academyId, user, seasonId }) => {
  const notices = await Notification(academyId)
    .find({ user: user._id, type: "received", checked: false })
    .sort({ createdAt: -1 })
    .limit(NOTICE_CAP)
    .select("notificationType relatedEntity createdAt")
    .lean();
  if (!notices.some(suggestKindOf)) return {};
  return suggestionsFor(await openScope({ academyId, user, seasonId }), notices);
};

/** 카드 종류의 도구 입력과, 대화에 함께 둘 활동 바로가기. */
const cardWork = async (scope, kind, entityId) => {
  if (kind === "remind") {
    const form = await AltForm(scope.academyId).findById(entityId).select("title board").lean();
    return { tool: remindResponses, input: { activity: entityId }, link: form && responsesLink(form.title, idText(form.board), entityId) };
  }
  const todos = await getSchoolTodosForUser(scope.academyId, scope.school, scope.user, scope.seasonId || null);
  const item = (todos?.items || []).find((one) => one?.kind === "approve" && idText(one.rowId) === entityId);
  return {
    tool: decideApprovals,
    input: { decision: "approve", people: [entityId] },
    link: item && responsesLink(item.formTitle, idText(item.boardId), idText(item.formId)),
  };
};

/**
 * 제안을 눌렀다(확인 카드 종류). 상태를 다시 본 뒤 모델 없이 카드를 만들어 새 대화에 넣는다.
 * @param {{ label?: string }} args label: 화면이 단추에 쓴 글. 대화에 사용자의 말로 남는다.
 * @returns {Promise<{ conversationId: string }>}
 */
export const startNoticeSuggestion = async ({ academyId, user, seasonId, notificationId, label }) => {
  if (!OID.test(String(notificationId || ""))) throw new AlterError("INVALID_INPUT", 400, "알림을 찾을 수 없습니다.");
  const notice = await Notification(academyId).findOne({ _id: notificationId, user: user._id, type: "received" }).lean();
  if (!notice) throw new AlterError("NOT_FOUND", 404, "알림을 찾을 수 없습니다.");
  const scope = await openScope({ academyId, user, seasonId });
  const suggestion = (await suggestionsFor(scope, [notice]))[idText(notice)];
  if (!suggestion || suggestion.done || suggestion.entity) throw new AlterError("SUGGESTION_GONE", 409, "이미 처리되어 할 일이 없습니다.");

  const { tool, input, link } = await cardWork(scope, suggestion.kind, idText(notice.relatedEntity.id));
  const ctx = { ...scope, mode: "chat", isSchoolManager: isSchoolManager(user, scope.school?._id), pageContext: {} };
  ctx.skillGate = { actor: actorFromAlterCtx(ctx) };
  // 카드를 만들 수 없으면 빈 대화를 남기지 않도록, 대화를 열기 전에 도구의 판정을 먼저 본다.
  const check = await tool.propose(ctx, input);
  if (check.error) throw new AlterError("SUGGESTION_GONE", 409, check.summary);

  const turn = { academyId, userId: user._id, seasonId, skill: "agent" };
  const said = String(label || "").replace(/\s+/g, " ").trim().slice(0, LABEL_CHARS) || tool.label;
  const { conversation } = await appendAlterTurn({ ...turn, userMessage: said, assistantMessage: null });
  const conversationId = idText(conversation);
  const result = await proposeWrite(tool, { ...ctx, conversationId }, input);
  await appendAlterTurn({
    ...turn,
    conversationId,
    userMessage: null,
    assistantMessage: result.confirmation ? "" : result.summary,
    confirmation: result.confirmation || null,
    links: link ? appLinks([link]) : [],
  });
  return { conversationId };
};
