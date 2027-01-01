/**
 * 내 차례인 양식 결재를 승인하거나 반려한다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 결재는 get_pending_approvals로 볼 수만 있고, 처리하려면 교사가 보드 활동 화면을 열어 하나씩 눌러야 했다
 * (2026-12-12 네 기둥 평가: review.approve 닿지 않음). 저장은 화면의 일괄 결재와 같은
 * altSheetRows.bulkApprove를 같은 사용자로 불러, 지금 결재자 확인·저장본 거르기·다음 단계 넘기기·
 * 결재 알림이 화면과 같다. 대상은 할 일 목록(getSchoolTodosForUser)의 결재 항목에서만 고르므로
 * 내 차례가 아닌 응답은 카드에 오르지 않는다. 수업 확인(내 담당 수업 승인)은 confirm_course가 맡는다.
 */

import { responsesLink } from "../lib/screenPaths.js";
import { parseAutoStepLabel } from "../../../utils/autoStepLabel.js";
import { createHash } from "crypto";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { getSchoolTodosForUser } from "../../../services/schoolTodos.js";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { listParam, say, sayAs, sayDone, sayJoin } from "../../core/say.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { approvalFields } from "../lib/approvalCard.js";
import { callController } from "../lib/controllerCall.js";
import { gateTeacher } from "../lib/readGate.js";
import { isResponseRef, refersTo, repeatedNames, responseRef } from "../lib/responseRef.js";

const MAX = 50;
const VERB = { approve: "승인", reject: "반려" };

const input = z
  .object({
    decision: z.enum(["approve", "reject"]).describe("approve 승인, reject 반려"),
    form: z.string().trim().min(1).max(80).optional().describe("활동(양식) 이름 일부. 비우면 지금 연 활동, 없으면 모든 활동"),
    people: z.array(z.string().trim().min(1).max(40)).max(MAX).optional().describe("제출한 사람 이름 또는 아이디. 비우면 all"),
    all: z.boolean().optional().describe("고른 활동의 내 차례 결재 전부"),
    reason: z.string().trim().max(500).optional().describe("반려 사유(반려에 꼭 필요). 승인에는 비움"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const keyOf = (item) => `${idText(item.rowId)}:${String(item.fieldId)}`;

/** 내 차례인 양식 결재 항목(수업 확인은 빼고). */
const loadPending = async (ctx) => {
  const load = ctx.deps?.loadSchoolTodos || ctx.loadSchoolTodos || getSchoolTodosForUser;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "") || null;
  const result = await load(ctx.academyId, ctx.school, ctx.user, seasonId);
  return (result?.items || []).filter((item) => item?.kind === "approve" && item.rowId && item.fieldId && item.formId);
};

const formNames = (items) => [...new Set(items.map((item) => `「${item.formTitle}」`))].slice(0, 6).join(", ");

/** 요청에 맞는 결재 항목. 카드와 저장이 같은 함수로 고른다. */
const select = (ctx, items, data) => {
  if (!items.length) return { error: "지금 내 차례인 양식 결재가 없습니다." };
  let pool = items;
  if (data.form) {
    const query = squash(data.form);
    pool = items.filter((item) => squash(item.formTitle).includes(query) || squash(item.boardTitle).includes(query));
    if (!pool.length) return { error: `${quoteWith(data.form, "이/가")} 들어간 활동에는 내 차례 결재가 없습니다. 결재가 남은 활동: ${formNames(items)}.` };
  } else if (ctx.pageContext?.formId) {
    // 활동을 연 채 "다 승인해 줘"는 그 활동 이야기다. 그 활동에 결재가 없을 때만 전체에서 고른다.
    const open = items.filter((item) => idText(item.formId) === String(ctx.pageContext.formId));
    if (open.length) pool = open;
  }
  if (data.people?.length) {
    const picked = [];
    for (const query of data.people) {
      const text = String(query).trim();
      // 응답 번호(r…)면 그 응답 하나만 고른다. 한 사람의 응답이 여럿일 때 이름으로는 하나를 고를 수 없었다(#2753).
      if (isResponseRef(text)) {
        const one = pool.filter((item) => refersTo(text, item.rowId));
        if (!one.length) return { error: `내 차례 결재에 없는 응답 번호: ${text}. 응답을 읽어 번호를 다시 확인하세요.` };
        for (const hit of one) if (!picked.some((x) => keyOf(x) === keyOf(hit))) picked.push(hit);
        continue;
      }
      const exact = pool.filter((item) => item.respondentId === text || item.respondentName === text);
      const hits = exact.length ? exact : pool.filter((item) => String(item.respondentName || "").includes(text));
      if (!hits.length) {
        const names = [...new Set(pool.map((item) => item.respondentName).filter(Boolean))].slice(0, 10).join(", ");
        return { error: `${quoteWith(text, "은/는")} 내 차례 결재에 없습니다. 결재를 기다리는 사람: ${names || "없음"}.` };
      }
      for (const hit of hits) if (!picked.some((one) => keyOf(one) === keyOf(hit))) picked.push(hit);
    }
    pool = picked;
  } else if (!data.all) {
    return { error: "누구 것을 처리할지 사용자에게 물으세요: 사람 이름(people)이나 전부(all)." };
  }
  if (pool.length > MAX) return { error: `한 번에 ${MAX}건까지 처리합니다. 지금 ${pool.length}건이라 활동(form)이나 사람으로 나눠 주세요.` };
  return { items: pool };
};

const pinOf = (items) => {
  const keys = items.map(keyOf).sort().join(",");
  return `${items.length}:${createHash("sha1").update(keys).digest("hex").slice(0, 12)}`;
};

const groupByForm = (items) => {
  const groups = new Map();
  for (const item of items) {
    const id = idText(item.formId);
    if (!groups.has(id)) groups.set(id, { formId: id, boardId: idText(item.boardId), formTitle: item.formTitle, boardTitle: item.boardTitle, outside: item.outside, items: [] });
    groups.get(id).items.push(item);
  }
  return [...groups.values()];
};

const names = (items) => {
  // 같은 사람이 두 번 나오면 어느 응답인지 번호를 붙인다(카드에 같은 이름만 두 번 나왔다, #2753).
  const twice = repeatedNames(items, (item) => item.respondentName);
  const shown = items.slice(0, 8).map((item) => `${item.respondentName || "이름 없음"}${twice.has(item.respondentName) ? `(${responseRef(item.rowId)})` : ""}`);
  return `${shown.join(", ")}${items.length > shown.length ? ` 외 ${items.length - shown.length}명` : ""}`;
};

/** 승인·반려하면 누구에게 알림이 가는지. 보드마다 결재 알림 설정이 따로다. */
const notifyNote = async (ctx, groups) => {
  try {
    const check = ctx.deps?.isBoardNotificationEnabled || (await import("../../../services/notifications.js")).isBoardNotificationEnabled;
    const loadBoard =
      ctx.deps?.loadBoard ||
      (async (id) => {
        const { Board } = await import("../../../models/index.js");
        return Board(ctx.academyId).findById(id).select("school notificationEvents").lean();
      });
    let result = false;
    let request = false;
    for (const group of groups) {
      const board = await loadBoard(group.boardId);
      if (!board) continue;
      result = result || (await check(ctx.academyId, board.school, board, "altFormApprovalResult"));
      request = request || (await check(ctx.academyId, board.school, board, "altFormApprovalRequest"));
    }
    return ` ${say(`say.note.approvalNotify${result && request ? "Both" : result ? "Result" : request ? "Request" : "Off"}`).text}`;
  } catch (err) {
    logger.error(`alter decide_approvals notify check: ${err.message}`);
    return "";
  }
};

const controllers = async (ctx) => ctx.deps?.sheetRowControllers || (await import("../../../controllers/altSheetRows.js"));

/** 한 건이면 낸 답을 카드에 보인다(lib/approvalCard.js). 읽지 못하면 요약 글만 보인다. */
const oneFields = async (ctx, item) => {
  try {
    const api = await controllers(ctx);
    return api.findById ? await approvalFields(ctx, item, api) : null;
  } catch (err) {
    logger.error(`alter decide_approvals card: ${err.message}`);
    return null;
  }
};

const plan = async (ctx, data) => {
  if (data.decision === "reject" && !data.reason) return { error: "반려 사유(reason)가 필요합니다. 사용자에게 사유를 물으세요." };
  const pending = await loadPending(ctx);
  const chosen = select(ctx, pending, data);
  if (chosen.error) return { error: chosen.error };
  const groups = groupByForm(chosen.items);
  const lines = groups.map((group) => {
    const steps = [...new Set(group.items.map((item) => item.stepLabel).filter(Boolean))];
    const step = steps.length === 1 ? ` ${steps[0]} 단계` : "";
    return `「${group.formTitle}」${step} ${names(group.items)}`;
  });
  const verb = VERB[data.decision];
  const reasonNote = data.decision === "reject" ? ` ${say("say.note.rejectReason", { reason: String(data.reason).slice(0, 120) }).text}` : "";
  // 글자는 전과 같다. 다른 언어 화면용 목록 값은 낱말이 섞이지 않게 「“양식” 단계 이름, 이름 +2」 꼴로 싣는다.
  const list = groups.map((group) => {
    const steps = [...new Set(group.items.map((item) => item.stepLabel).filter(Boolean))];
    return `“${group.formTitle}”${steps.length === 1 ? ` (${parseAutoStepLabel(steps[0]) ? `#${parseAutoStepLabel(steps[0]).n}` : steps[0]})` : ""} ${listParam(group.items.slice(0, 8).map((item) => item.respondentName || "?"), group.items.length)}`;
  });
  const head = sayAs(`결재 ${chosen.items.length}건을 ${verb}합니다: ${lines.join(" / ")}.`, data.decision === "reject" ? "say.summary.approvalsReject" : "say.summary.approvalsApprove", { n: chosen.items.length, list: list.join(" / ") });
  const note = await notifyNote(ctx, groups);
  const fields = chosen.items.length === 1 ? await oneFields(ctx, chosen.items[0]) : null;
  return {
    summary: sayJoin([head.text, reasonNote, note]),
    input: { ...data },
    pin: pinOf(chosen.items),
    ...(fields ? { card: { fields, note: sayJoin([reasonNote, note]) } } : {}),
  };
};

const decideApprovals = defineTool({
  name: "decide_approvals", mcp: "off",
  label: "결재 처리",
  activity: "결재 처리하는 중",
  description: "내 차례인 양식 결재를 승인하거나 반려합니다(여러 건 한꺼번에). 수업 확인(내 담당 수업 승인)은 confirm_course입니다.",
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
  promptHints: ["결재 승인·반려: decide_approvals."],
  include: (deps = {}) => wantsBoardWork(deps, "approval"),
  async propose(ctx, data) {
    const gate = await (ctx.deps?.gateTeacher || gateTeacher)(ctx);
    if (!gate.ok) return { error: "FORBIDDEN", summary: gate.error.summary };
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return result;
  },
  async commit(ctx, data, { pin } = {}) {
    // 카드와 같은 방법으로 다시 고르고, 그사이 누가 먼저 처리했거나 새로 들어와 대상이 달라졌으면 멈춘다.
    const chosen = select(ctx, await loadPending(ctx), data);
    if (chosen.error) throw new AlterError("CHANGED_SINCE_CARD", 409, `카드를 만든 뒤 결재 목록이 바뀌었습니다. ${chosen.error}`);
    if (pin && pinOf(chosen.items) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 결재 목록이 바뀌었습니다. 다시 요청해 주세요.");
    }
    const api = await controllers(ctx);
    let done = 0;
    const decided = [];
    const failed = [];
    const links = [];
    for (const group of groupByForm(chosen.items)) {
      const byKey = new Map(group.items.map((item) => [idText(item.rowId), item]));
      const body = await callController(api.bulkApprove, {
        user: ctx.user,
        body: {
          form: group.formId,
          status: data.decision === "approve" ? "approved" : "rejected",
          ...(data.decision === "reject" ? { reason: data.reason } : {}),
          items: group.items.map((item) => ({ rowId: idText(item.rowId), fieldId: String(item.fieldId) })),
        },
        label: "결재 처리",
        forbidden: "이 결재를 처리할 권한이 없습니다.",
      });
      done += (body?.succeeded || []).length;
      for (const hit of body?.succeeded || []) {
        const item = byKey.get(String(hit?.rowId));
        if (item) decided.push(keyOf(item));
      }
      for (const miss of body?.failed || []) {
        failed.push(`${byKey.get(String(miss.rowId))?.respondentName || "한 건"}(${miss.message})`);
      }
      // 들어갈 수 없는 보드는 끝난 결재를 다시 열 자리가 없다
      if (links.length < 3 && !group.outside) links.push(responsesLink(group.formTitle, group.boardId, group.formId));
    }
    if (!done) throw new AlterError("TOOL_ERROR", 400, `처리하지 못했습니다: ${failed.join(", ")}`);
    const verb = VERB[data.decision];
    return {
      summary: sayDone(`결재 ${done}건을 ${verb}했습니다.${failed.length ? ` 처리하지 못한 건: ${failed.join(", ")}.` : ""}`, data.decision === "approve" ? "say.done.approvalsApproved" : "say.done.approvalsRejected", { n: done }, failed.length > 0),
      links,
      refresh: "boards",
      expect: { keys: decided },
    };
  },
  // 저장 뒤 다시 읽기(#879): 처리한 결재가 내 결재 목록에서 빠졌는지 본다.
  async verify(ctx, data, done) {
    const keys = done?.expect?.keys || [];
    if (!keys.length) return null;
    const pending = new Set((await loadPending(ctx)).map(keyOf));
    const left = keys.filter((key) => pending.has(key)).length;
    return left ? { ok: false, note: `처리한 결재 ${left}건이 아직 목록에 있습니다.` } : { ok: true };
  },
});

export default decideApprovals;
