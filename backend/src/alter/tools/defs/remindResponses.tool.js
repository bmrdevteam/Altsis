/**
 * 양식(활동)을 아직 내지 않은 사람에게 응답 요청 알림을 보낸다. 확인 카드를 누른 뒤에만 보낸다.
 *
 * 화면에는 제출 현황 표의 "미제출자에게 알림"이 있는데 Alter에는 닿는 도구가 없어,
 * "광합성 퀴즈 안 낸 학생한테 알림 보내 줘"에 제출 현황만 읽고 "직접 보내 주세요"로 끝났다
 * (2026-12-12 네 기둥 평가 response.remind 닿지 않음). 저장은 화면과 같은 altSheetRows.sendReminder를
 * 같은 사용자로 불러, 권한(canViewAllRows)·알림 설정 거르기·알림 문구가 화면과 같다.
 *
 * 대상은 제출 현황과 같은 셈(missingRespondents)에서만 고른다. 모델이 이름을 지어내도 그 명단에 없으면
 * 카드에 오르지 않고, 카드와 보내기 사이에 누가 냈으면 빼고, 새 대상이 생기면 멈춘다.
 */

import { responsesLink } from "../lib/screenPaths.js";
import { createHash } from "crypto";
import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { listParam, say, sayAs, sayDone, sayJoin } from "../../core/say.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { gateTeacher } from "../lib/readGate.js";
import { draftOnly, missingRespondents, pickSubmissionMatches, readableFormPairs } from "../lib/submissionStatus.js";
import { ambiguousCandidates, candidatePool } from "../lib/candidates.js";
import { formChoiceOf, formChoiceText } from "../lib/formChoice.js";
import { notices } from "../../../notices/catalog.js";
import { dueParts, REMINDER_MESSAGE_CHARS } from "../../../utils/formNoticeTimes.js";
import { wallLabel } from "../lib/wallTime.js";
import { targetAsk } from "../lib/targets.js";

const MAX = 200;
const OID = /^[a-f0-9]{24}$/i;

const input = z
  .object({
    activity: z.string().trim().min(1).max(120).optional().describe("양식(활동) 또는 보드 이름. 비우면 지금 연 활동"),
    people: z.array(z.string().trim().min(1).max(40)).max(MAX).optional().describe("일부에게만 보낼 때 사람 이름. 비우면 안 낸 사람 모두"),
    message: z.string().trim().max(REMINDER_MESSAGE_CHARS).optional().describe("사용자가 정한 알림 글"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

const pinOf = (formId, people) => {
  const keys = people.map((person) => person._id).sort().join(",");
  return `${people.length}:${createHash("sha1").update(`${formId}|${keys}`).digest("hex").slice(0, 12)}`;
};

const names = (people) => {
  const shown = people.slice(0, 10).map((person) => person.userName || "이름 없음");
  return `${shown.join(", ")}${people.length > shown.length ? ` 외 ${people.length - shown.length}명` : ""}`;
};

const formLabel = (pair) => `「${String(pair.form?.title || "").slice(0, 60)}」(${String(pair.board?.name || "").slice(0, 40)})`;

/** 보낼 양식 하나. 이름이 없으면 지금 연 활동. 카드와 보내기가 같은 함수로 고른다. */
const pickForm = async (ctx, data) => {
  const loadPairs = ctx.deps?.readableFormPairs || readableFormPairs;
  const scope = {
    academyId: ctx.academyId,
    user: ctx.user,
    schoolId: ctx.school?._id,
  };
  const { visible = [], hiddenClass = [] } = await loadPairs(scope);
  if (!data.activity) {
    const openId = String(ctx.pageContext?.formId || "");
    const open = openId ? visible.find((pair) => idText(pair.form?._id) === openId) : null;
    if (open) return { pair: open };
    return { error: "어느 양식(활동)의 미제출자에게 보낼지 사용자에게 물으세요." };
  }
  const picked = pickSubmissionMatches(visible, data.activity);
  if (picked.kind === "one") return { pair: picked.pairs[0] };
  if (picked.kind === "board" && picked.pairs.length === 1) return { pair: picked.pairs[0] };
  if (picked.kind === "board" || picked.kind === "many") {
    // 후보마다 id를 주고 id가 달린 고르기 카드를 만든다. 이름만 주면 고른 뒤에도 같은 이름으로 다시 불러 막혔다(lib/formChoice.js).
    const choice = formChoiceOf(picked.pairs, data.activity, { zone: ctx.timeZone });
    return { error: formChoiceText(choice, "activity"), choice };
  }
  if (pickSubmissionMatches(hiddenClass, data.activity).kind !== "none") {
    return { error: "다른 교사의 수업 양식이라 알림을 보낼 수 없습니다." };
  }
  const drafts = draftOnly(await loadPairs({ ...scope, includeDrafts: true }), data.activity);
  return { error: drafts.drafts ? drafts.summary : `「${data.activity}」에 맞는 양식을 찾지 못했습니다.` };
};

/** 안 낸 사람 중 이번에 보낼 사람. people이 있으면 그 사람만(명단에 없는 이름은 막음). */
const pickPeople = (missing, people) => {
  if (!people?.length) return { people: missing };
  const chosen = [];
  for (const query of people) {
    const text = String(query).trim();
    // 카드에서 고른 사람(core/cardEdits.js)은 id로 온다. 이름처럼 비슷한 사람을 찾지 않는다.
    if (OID.test(text)) {
      const one = missing.find((person) => person._id === text);
      if (!one) return { error: "고른 사람 중에 이미 낸 사람이 있습니다." };
      if (!chosen.includes(one)) chosen.push(one);
      continue;
    }
    const exact = missing.filter((person) => person.userName === text || person.userId === text);
    const hits = exact.length ? exact : missing.filter((person) => squash(person.userName).includes(squash(text)));
    if (!hits.length) {
      return { error: `${quoteWith(text, "은/는")} 안 낸 사람 명단에 없습니다. 안 낸 사람: ${names(missing)}.` };
    }
    if (hits.length > 1 && !exact.length) {
      const labels = hits.map((person) => person.userName || "이름 없음");
      return { error: ambiguousCandidates(text, labels, { who: "사람" }), candidatePool: candidatePool(text, labels) };
    }
    for (const hit of hits) if (!chosen.some((one) => one._id === hit._id)) chosen.push(hit);
  }
  return { people: chosen };
};

const plan = async (ctx, data) => {
  const found = await pickForm(ctx, data);
  if (found.error) return { error: found.error, ...(found.choice ? { choice: found.choice } : {}) };
  const { form, board } = found.pair;
  const loadMissing = ctx.deps?.missingRespondents || missingRespondents;
  const missing = await loadMissing(ctx.academyId, form, board);
  if (!missing.length) return { error: sayDone(`${formLabel(found.pair)}${particle(found.pair.form?.title, "은/는")} 모두 냈습니다. 알림을 보낼 사람이 없습니다.`, "say.done.remindNobody", { form: String(found.pair.form?.title || "").slice(0, 60) }), done: true };
  const chosen = pickPeople(missing, data.people);
  if (chosen.error) return { error: chosen.error, candidatePool: chosen.candidatePool };
  if (chosen.people.length > MAX) return { error: `한 번에 ${MAX}명까지 보냅니다. 지금 ${chosen.people.length}명입니다.` };
  return { pair: found.pair, people: chosen.people, missing };
};

/** 카드의 표와 고칠 칸: 받는 사람은 카드에서 빼고, 글은 카드에서 고친다(core/cardEdits.js). */
const cardOf = (ctx, { pair, people }, message) => {
  const { form, board } = pair;
  const due = dueParts(form.settings?.closeAt, ctx.now || new Date(), ctx.timeZone);
  const basic = notices.formReminder({ formTitle: form.title, due });
  return {
    card: {
      fields: [
        { label: "활동", value: String(form.title || "") },
        { label: "보드", value: String(board?.name || "") },
        ...(due ? [{ label: "마감", value: wallLabel(new Date(form.settings.closeAt), ctx), i18n: { value: { key: "say.value.at", params: { at: new Date(form.settings.closeAt).toISOString() } } } }] : []),
      ],
    },
    edits: {
      people: { field: "people", options: people.map((person) => ({ key: person._id, label: person.userName || person.userId })) },
      message: { field: "message", value: message || basic.description, max: REMINDER_MESSAGE_CHARS, ...(message ? {} : { notice: basic.i18n.description }) },
    },
  };
};

const SCHOOL_OFF = "학교에서 제출 요청 알림을 꺼 두어 보낼 수 없습니다. 학교 관리자가 학교 관리의 「알림」에서 켤 수 있습니다.";

/** 학교가 이 알림을 꺼 두었는지. 카드를 만들 때와 누를 때 모두 본다. */
const offAtSchool = async (ctx, pair) => {
  const isOn = ctx.deps?.isSchoolNotificationOn || (await import("../../../services/schoolNotifications.js")).isSchoolNotificationOn;
  return !(await isOn(ctx.academyId, pair.board.school || ctx.school?._id, "formReminder"));
};

const controllers = async (ctx) => ctx.deps?.sheetRowControllers || (await import("../../../controllers/altSheetRows.js"));

const remindResponses = defineTool({
  name: "remind_responses", mcp: "off",
  label: "응답 요청 알림",
  activity: "응답 요청 알림 준비하는 중",
  description: "양식(활동)을 아직 내지 않은 사람에게 응답 요청 알림을 보냅니다. 대상은 제출 현황의 미제출 명단에서 코드가 고릅니다.",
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
  promptHints: ["안 낸 사람에게 알림: remind_responses(activity에 양식 이름). 명단은 도구가 고르니 이름을 미리 찾지 마세요."],
  include: (deps = {}) => wantsBoardWork(deps, "form"),
  async propose(ctx, data) {
    if (!data.activity && !ctx.pageContext?.formId) {
      return { error: "INVALID_INPUT", summary: "어느 양식(활동)의 미제출자에게 보낼지 사용자에게 물으세요(activity)." };
    }
    const gate = await (ctx.deps?.gateTeacher || gateTeacher)(ctx);
    if (!gate.ok) return { error: "FORBIDDEN", summary: gate.error.summary };
    const result = await plan(ctx, data);
    if (result.error) {
      const ask = result.choice ? targetAsk(ctx, { choice: result.choice }) : null;
      return { error: "INVALID_INPUT", summary: result.error, ...(ask ? { ask } : {}), ...(result.candidatePool ? { candidatePool: result.candidatePool } : {}) };
    }
    const { pair, people, missing } = result;
    if (await offAtSchool(ctx, pair)) return { error: "FORBIDDEN", summary: SCHOOL_OFF };
    const part = people.length < missing.length ? ` (안 낸 ${missing.length}명 중)` : "";
    const title = String(pair.form?.title || "").slice(0, 60);
    // 글자는 전과 같다. 조각마다 종류를 붙여 다른 언어 화면이 그 언어로 그린다(이름 목록 값은 「가, 나 +2」 꼴).
    const head = sayAs(
      `${formLabel(pair)}${particle(pair.form?.title, "을/를")} 아직 내지 않은 ${people.length}명${part}에게 응답 요청 알림을 보냅니다: ${names(people)}.`,
      part ? "say.summary.remindPart" : "say.summary.remind",
      { title, board: String(pair.board?.name || "").slice(0, 40), n: people.length, ...(part ? { total: missing.length } : {}), names: listParam(people.slice(0, 10).map((person) => person.userName || "?"), people.length) }
    );
    return {
      summary: sayJoin([head.text, say("say.note.remindTitle", { title: String(pair.form.title).slice(0, 60) }).text, ...(data.message ? [say("say.note.remindMessage", { message: data.message }).text] : []), say("say.note.remindChannels").text], " "),
      ...cardOf(ctx, result, data.message),
      // 카드와 보내기가 같은 양식을 고르도록 양식 id를 싣는다(같은 이름이 여럿이어도 바뀌지 않게).
      input: { ...data, activity: idText(pair.form._id) },
      pin: pinOf(idText(pair.form._id), people),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) {
      if (result.done) return { summary: result.error, refresh: "boards" };
      throw new AlterError("CHANGED_SINCE_CARD", 409, `카드를 만든 뒤 명단이 바뀌었습니다. ${result.error}`);
    }
    const formId = idText(result.pair.form._id);
    // 카드에 보인 명단과 다르면(그사이 누가 냈거나 새로 대상이 됐으면) 보내지 않고 다시 묻게 한다.
    if (pin && pinOf(formId, result.people) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 미제출 명단이 바뀌었습니다. 다시 요청해 주세요.");
    }
    if (await offAtSchool(ctx, result.pair)) throw new AlterError("FORBIDDEN", 403, SCHOOL_OFF);
    const api = await controllers(ctx);
    const body = await callController(api.sendReminder, {
      user: ctx.user,
      body: { form: formId, userIds: result.people.map((person) => person.userId), ...(data.message ? { message: data.message } : {}) },
      label: "응답 요청 알림",
      forbidden: "이 양식의 미제출자에게 알림을 보낼 권한이 없습니다.",
    });
    const sent = Number(body?.sent ?? result.people.length) || 0;
    logger.info(`alter remind_responses form=${formId} sent=${sent}`);
    return {
      summary: sayDone(`${formLabel(result.pair)} 미제출 ${sent}명에게 응답 요청 알림을 보냈습니다. 알림을 끈 사람은 받지 않습니다.`, "say.done.remindersSent", { form: String(result.pair.form.title || "").slice(0, 60), n: sent }),
      links: [responsesLink(result.pair.form.title, result.pair.board._id, formId)],
      refresh: "boards",
    };
  },
});

export default remindResponses;
