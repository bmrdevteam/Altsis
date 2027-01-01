/**
 * 쓰기 도구의 두 단계. 모델이 부르면 제안 카드만 만들고, 사용자가 확인을 누르면 실행한다(실행 직전에 접근·입력을 다시 봄, 카드는 한 번만 씀).
 */

import { batchFull } from "./lib/batchRoom.js";
import { AlterError } from "../core/errors.js";
import { placeFields, placeRef } from "../core/place.js";
import { actorFromAlterCtx, evaluateSkillAccess, flagsForTurn } from "../policy/skillGate.js";
import { logger } from "../../log/logger.js";
import { isSchoolManager } from "../../utils/schoolManager.js";
import { CARD_SUMMARY_LIMIT } from "../core/confirmation.js";
import { buttonNote } from "../core/cardButton.js";
import { actorIdOf, issueCard, noteDispatch, setRecheck } from "../skills/confirmationStore.js";
import { describeInputIssue, parseLenient } from "./lib/inputIssue.js";
import { missingStatedScores } from "../core/statedAmounts.js";
import { withoutToolNames } from "../core/stepText.js";
import { withBatchClashes } from "./lib/batchClash.js";
import { asksToSeeSaved } from "../routing/rules/afterSave.js";
import { writeAskRefusal } from "../routing/rules/writeAsk.js";
import { auditStep, publicPlan, settlePlan } from "./lib/planRedeem.js";
import { savedTarget } from "../core/stepResume.js";
import { checkSaved, checkText, mergeChecks } from "./lib/verifySaved.js";
import { appLinks, resolveCommitAccess } from "./lib/commitAccess.js";
import { untrustedWriteRefusal } from "./lib/externalGuard.js";
import { attachNextSteps, attachToSameCard, coverByCard, kindWith, missedStepsNote, splitNextSteps, waitsOnCardNote } from "./lib/afterSaveSteps.js";
import { deferAsSeparate } from "./lib/separateCards.js";
import { chainedPins } from "./lib/batchPins.js";
import { closeRevised, retireCard, revisionOf } from "./lib/openCardRevise.js";
import { coveredByHome, noteSame, turnRefusal } from "./lib/resumeGuard.js";
import { normalizeModelArgs } from "./lib/modelText.js";
import { withWeekendFact } from "../core/weekendFacts.js";
import { batchGroup, batchSummary, batchTitle } from "./lib/batchCard.js";
import { savedSay, sayWith } from "../core/say.js";

const writeTools = new Map();

export const registerWriteTool = (tool) => {
  writeTools.set(tool.name, tool);
};

/** 이름으로 등록된 쓰기 도구를 찾는다(writeRecheck). */
export const writeToolOf = (name) => writeTools.get(name) || null;

/** 쓰기 도구의 실행 전 확인 카드. 검증을 마친 입력을 카드에 두고, 확인을 누르면 그 입력으로 한 번만 실행한다. */
const issueWriteConfirmation = async ({ ctx, toolName, title, summary, input, pin, items, details, i18n, edits }) => {
  // 함께 담은 카드는 한 가지마다 한 장 몫의 글자 수를 쓴다. 겹침·학교 일정 같은 사실을 잘라 내지 않게.
  const summaryLimit = items ? batchLimit(items.length) : undefined;
  const academyId = ctx?.academyId;
  const role = ctx?.skillGate?.actor?.role || "";
  const request = String(ctx?.taskRequest || ctx?.userMessage || ctx?.message || summary || "").trim();
  const card = await issueCard({
    academyId,
    ctx,
    skillId: toolName,
    stage: "before_execute",
    request,
    summary,
    title,
    details,
    ...(i18n ? { i18n } : {}),
    ...(summaryLimit ? { summaryLimit } : {}),
    payload: {
      kind: "tool", ...(ctx?.cardChoice && !items ? { choice: ctx.cardChoice } : {}), // 사람이 카드에서 고르는 칸(core/cardChoice.js)
      ...(edits && !items ? { edits } : {}), // 사람이 카드에서 고치는 칸(core/cardEdits.js)
      ...(items ? { items } : { input }),
      role,
      seasonId: placeRef(ctx),
      // 카드를 만들 때 본 대상의 상태. 누를 때 달라졌으면 도구가 저장하지 않는다.
      ...(pin ? { pin } : {}),
      // 같은 턴에 적은 남은 단계(쓰기 인자 next_steps, #866). 함께 담기로 카드를 다시 만들어도 계획이 따라온다.
      ...(ctx?.writeTurn?.plan ? { plan: ctx.writeTurn.plan } : {}),
      // 남은 단계를 이어 하는 턴의 카드는 계획이 있는 카드와 단계 번호만 가리킨다(#866 2차).
      ...(ctx?.writeTurn?.planRef ? { planRef: ctx.writeTurn.planRef } : {}),
    },
  });
  await noteDispatch({
    academyId,
    userId: actorIdOf(ctx),
    role,
    skillId: toolName,
    kind: "write",
    decision: "propose",
    reasonCode: "before_execute",
    confirmationId: card.id,
    conversationId: ctx?.conversationId || "",
  });
  return card;
};

/**
 * 함께 담은 카드의 글자 수 한도: 한 가지마다 카드 한 장 몫. 첫 일정 카드에 "같은 일정일 수 있습니다"가 붙자
 * 합친 글이 300자를 넘어 둘째 일정을 거절했다(2026-12-12). 카드에 사실을 더해도 함께 담기가 깨지지 않게 한다.
 */
export const batchLimit = (count) => CARD_SUMMARY_LIMIT * Math.max(1, count);
/** 여러 쓰기를 담은 카드의 skillId. 실행은 담긴 도구마다 따로 검사하고 저장한다. */
export const WRITE_BATCH = "write_batch";

const sameItem = (a, b) => a.toolName === b.toolName && JSON.stringify(a.input) === JSON.stringify(b.input);

/**
 * 모델이 부르는 쪽. 저장하지 않는다. 화면은 한 답에 카드 하나만 보여 주므로, 한 턴의 두 번째 쓰기부터는
 * 앞 쓰기와 함께 새 카드 하나에 담고 앞 카드는 거둔다("주말은 빼고 8시부터 보이게"도 카드 한 번).
 */
export const proposeWrite = async (tool, ctx, rawInput) => {
  if (ctx?.mode && ctx.mode !== "chat") {
    return { summary: "예약·이벤트 실행에서는 저장하지 않습니다.", error: "FORBIDDEN", readOnly: true };
  }
  if (turnRefusal(ctx)) return turnRefusal(ctx); // 이어 하는 턴의 보여 주기 단계(#1177)·서로 맞지 않는 요청(#2671), lib/resumeGuard.js
  const modelInput = splitNextSteps(normalizeModelArgs(rawInput || {}), ctx); // 빈 칸 빼기 #1270, 남은 일 칸(next_steps)
  const parsed = parseLenient(tool.input, modelInput); // 없는 인자·빠져도 되는 칸의 틀린 값만이면 빼고 읽는다(#1927, lib/inputIssue.js)
  if (!parsed.success) return { summary: describeInputIssue(parsed.error), error: "INVALID_INPUT", readOnly: true };
  const earlier = Array.isArray(ctx?.writeTurn?.items) ? ctx.writeTurn.items : [];
  const full = batchFull(earlier, tool.name);
  if (full) return full;
  // 이 도구가 하지 않는 일을 시킨 요청이면 비슷한 다른 저장 카드로 바꿔 치우지 않는다(#797, routing/rules/notFor.js).
  const refused = writeAskRefusal(tool, ctx?.userMessage ?? ctx?.message ?? "", parsed.data, ctx?.pageContext); // 보여 달라고만 한 말의 만들기도(#1189)
  if (refused) return refused;
  // 남이 쓴 글(학교 밖 글·보드 글·응답·화면 글)만 보고 만든 쓰기는 카드로 만들지 않는다(#880 Q4, lib/externalGuard.js).
  const external = await untrustedWriteRefusal(tool, ctx, parsed.data);
  if (external) return external;
  // 카드 날짜가 주말이면 그 사실을 카드와 결과에 싣는다(core/weekendFacts.js, 예전 후처리 weekend-note).
  const plan = withWeekendFact(await tool.propose(ctx, parsed.data), { message: ctx?.userMessage, now: ctx?.now, zone: ctx?.timeZone });
  noteSame(ctx, plan);
  // 고칠 곳을 고르려고 먼저 보는 읽기(예: 활동 문항 목록). 카드도 오류도 아니다. offer는 사용자의 목표로 가는 다음 할 일이다. 실행 고리가 답에서 빠졌는지 본다(alterAgentProtocol).
  const offer = plan?.offer?.tool && plan?.offer?.text ? { offer: plan.offer } : {};
  const links = Array.isArray(plan?.links) && plan.links.length ? { links: plan.links } : {};
  // 읽기에도 그 화면 바로가기를 줄 수 있다(예: 활동 문항 목록과 편집 화면 열기, #846).
  if (plan?.read) return { summary: plan.summary, readOnly: true, ...links, ...offer, ...(Array.isArray(plan.mustSay) ? { mustSay: plan.mustSay } : {}) };
  if (plan?.error) {
    // redo는 실행 고리가 모델을 한 번 되돌릴 때 쓰는 표시다(alterAgentProtocol). 쓰기 도구의 돌려보내기에도 그대로 넘긴다.
    return {
      summary: `${plan.summary || "요청을 처리할 수 없습니다."}${plan.ask ? "" : waitsOnCardNote(ctx, tool.name)}`, // #1720
      error: plan.error,
      readOnly: true,
      ...(plan.redo ? { redo: true } : {}), ...(plan.guide ? { guide: plan.guide } : {}),
      // 다른 도구로 다시 하라는 돌려보내기(예: 같은 이름 활동은 만들기가 아니라 고치기, #845).
      ...(plan.redo && plan.redoWith ? { redoWith: String(plan.redoWith) } : {}),
      // 돌려보내며 갈 곳(다른 화면) 바로가기를 줄 수 있다(예: 관리자 양식 화면, #755).
      ...links,
      // 대상을 고르지 못했을 때 도구가 만든 묻는 카드(targets.js targetAsk)와 후보 사실(candidates.js, registry가 턴 사실로 옮김).
      ...(plan.ask ? { ask: plan.ask } : {}), ...(plan.candidatePool ? { candidatePool: plan.candidatePool } : {}),
      ...offer,
    };
  }
  // propose가 코드로 정한 값(예: 학교 시간표의 방과 후 시작 시각)을 채운 input을 주면, 카드는 그 값을 보여 주고 그대로 저장한다.
  let input = parsed.data;
  if (plan?.input) {
    const filled = tool.input.safeParse(plan.input);
    if (!filled.success) return { summary: describeInputIssue(filled.error), error: "INVALID_INPUT", readOnly: true };
    input = filled.data;
  }
  // 사용자가 말한 점수가 카드에 없으면 카드를 만들기 전에 한 번 되돌린다(빠진 값을 도구가 예전 값으로 채웠을 수 있다).
  const missing = missingStatedScores(ctx?.userMessage, [plan.summary, ...earlier.map((one) => one.summary)].join("\n"), input);
  if (missing.length && ctx?.writeTurn && !ctx.writeTurn.statedChecked) {
    ctx.writeTurn.statedChecked = true;
    return {
      summary: `사용자가 말한 점수(${missing.map((n) => `${n}점`).join("·")})가 확인 카드에 없어 카드를 만들지 않았습니다. 이 변경에 들어갈 값이면 입력(points 등)에 넣어 다시 부르세요. 다른 변경의 값이면 이 입력 그대로 다시 부르고 그 변경을 이어서 부르세요.`,
      error: "STATED_VALUE_MISSING",
      readOnly: true,
      redo: true,
    };
  }
  const item = {
    toolName: tool.name,
    // 카드 단추 글(「제목 진행」). 한 도구가 반대 일도 하면(지정·해제, 승인·승인 취소) 도구가 이번 일의 이름을 준다.
    title: String(plan.title || "").trim().slice(0, 30) || tool.label || tool.name,
    summary: plan.summary,
    input,
    // 도구가 정한 제목·요약의 종류와 값(다른 언어 화면용, core/say.js). 글은 위 그대로다.
    ...(plan.i18n ? { i18n: plan.i18n } : {}),
    ...(plan.pin ? { pin: plan.pin } : {}),
    // 카드에 표로 보일 항목(#706). 도구가 저장할 값으로 만든다. 없으면 카드는 요약 글만 보인다.
    ...(plan.card ? { card: plan.card } : {}),
    // 저장 뒤 이 쓰기가 차지할 시간. 함께 담은 카드에서 항목끼리 겹치는지 본다(#763).
    ...(plan.span ? { span: plan.span } : {}),
  };
  const covered = coveredByHome(ctx, item);
  if (covered) return covered;
  if (earlier.some((one) => sameItem(one, item))) {
    // 같은 입력에 남은 일(next_steps)만 채워 다시 부르면 카드는 두고 남은 일을 붙인다(lib/afterSaveSteps.js missedStepsNote).
    const attached = await attachToSameCard(ctx, writeToolOf);
    if (attached) return attached;
    return { summary: "같은 내용이 이미 이번 확인 카드에 있습니다. 다시 부르지 마세요.", readOnly: true };
  }
  // 같은 대상(같은 보드의 같은 제목 새 글, 같은 일정 고치기)을 다시 부르면 모델이 앞 초안을 고친 것이다.
  // 카드에 둘 다 담으면 누를 때 같은 글이 두 번 저장됐다(#788). 앞 항목을 새 항목으로 바꾼다.
  item.revises = revisionOf(ctx, item); // 앞 턴의 누르지 않은 카드를 고친 것(#2863)
  const same = (one) => one.toolName === item.toolName && ((plan.target && one.target === plan.target) || (item.revises >= 0 && one.revises === item.revises));
  const replaced = earlier.findIndex(same);
  if (plan.target) item.target = plan.target;
  // 단계마다 따로 승인해 달라고 했으면 함께 담지 않고 첫 카드의 남은 단계로 붙인다(#1364, lib/separateCards.js).
  const separate = replaced < 0 && earlier.length ? await deferAsSeparate(ctx, tool, item, kindWith(ctx, writeToolOf)) : null;
  if (separate) return separate;
  const items = replaced >= 0 ? earlier.map((one, i) => (i === replaced ? item : one)) : [...earlier, item];
  // followUp은 카드에 싣지 않고 모델에게만 주는 다음 할 일이다(예: 상대에게 바뀐 시간 알리기).
  const followUp = [plan.followUp, parsed.note].filter(Boolean).map((one) => ` ${one}`).join("");
  if (items.length === 1) {
    if (replaced >= 0) await retireCard(ctx?.academyId, ctx?.writeTurn?.cardId);
    const confirmation = await issueWriteConfirmation({
      ctx,
      toolName: tool.name,
      title: item.title,
      summary: plan.summary,
      input,
      pin: plan.pin,
      ...(plan.card ? { details: [plan.card].flat() } : {}), edits: plan.edits,
      ...(plan.i18n ? { i18n: plan.i18n } : {}),
    });
    if (ctx?.writeTurn) Object.assign(ctx.writeTurn, { issued: true, items, cardId: confirmation.id });
    // 쓰기 인자로 받은 저장 뒤 할 일(next_steps)을 카드에 계획으로 붙인다(계획 3단계, lib/afterSaveSteps.js).
    const after = (await attachNextSteps(ctx, writeToolOf)) || missedStepsNote(ctx, item);
    const { replaces, note, guide } = await closeRevised(ctx, items, confirmation.id);
    return {
      summary: `${replaced >= 0 ? "앞 카드의 같은 항목을 이 내용으로 바꿨습니다. " : ""}${plan.summary} 아직 저장하지 않았습니다. 확인 카드를 누르면 저장됩니다${buttonNote(tool.name)}.${followUp}${after}${note}`,
      confirmation: { ...confirmation, ...(replaces ? { replaces } : {}) },
      readOnly: true,
      ...(plan.guide || guide ? { guide: [plan.guide, guide].filter(Boolean).join(" ") } : {}), // 도구가 적은 고정 안내(agent/toolGuide.js)
    };
  }
  if (replaced < 0) coverByCard(ctx, item); // 앞 쓰기가 남은 일로 적은 이 일은 이제 카드가 한다(#1916). 겹친 일정은 각 항목에 적는다(#763).
  const shown = withBatchClashes(items, ctx);
  const summary = batchSummary(shown);
  if (summary.length > batchLimit(items.length)) {
    return {
      summary: "확인 카드에 함께 담기에는 내용이 깁니다. 지금 카드를 처리한 뒤 나머지를 다시 요청해 달라고 안내하세요.",
      error: "ONE_CARD_PER_TURN",
      readOnly: true,
    };
  }
  const confirmation = await issueWriteConfirmation({
    ctx,
    toolName: WRITE_BATCH,
    ...batchTitle(items, (name) => writeTools.get(name)?.label),
    summary,
    items: items.map(({ toolName, input: one, pin }) => ({ toolName, input: one, ...(pin ? { pin } : {}) })),
    // 모든 가지에 표가 있을 때만 표로 보인다. 섞이면 한 가지가 표에서 빠진 것처럼 읽힌다.
    ...(shown.every((one) => one.card) ? { details: shown.map(batchGroup) } : {}),
  });
  await retireCard(ctx?.academyId, ctx.writeTurn.cardId);
  Object.assign(ctx.writeTurn, { issued: true, items, cardId: confirmation.id });
  const after = await attachNextSteps(ctx, writeToolOf);
  const { replaces, note, guide } = await closeRevised(ctx, items, confirmation.id);
  return {
    summary: `${replaced >= 0 ? "앞 카드의 같은 항목을 이 내용으로 바꿨습니다. " : "앞 카드와 합쳐 "}확인 카드 하나에 ${items.length}가지를 담았습니다(${shown
      .map((one) => one.summary)
      .join(" / ")}). 아직 저장하지 않았습니다. 카드를 한 번 누르면 모두 저장됩니다${buttonNote(WRITE_BATCH)}.${followUp}${after}${note}`,
    confirmation: { ...confirmation, ...(replaces ? { replaces } : {}) },
    readOnly: true, ...(guide ? { guide } : {}),
  };
};

/** 쓰기 하나를 실행한다. 역할·플래그 판정과 입력 검증을 도구마다 다시 본다. */
const commitOne = async ({ academyId, user, seasonId, access, timeZone, toolName, input, pin, request = "" }) => {
  const tool = writeTools.get(toolName);
  if (!tool) return { ok: false, code: "NOT_FOUND", message: "실행할 작업을 찾을 수 없습니다." };
  const at = placeFields(seasonId);
  // 목록을 만들 때와 같은 역할·플래그 판정을 실행 직전에 다시 본다.
  const gate = evaluateSkillAccess({
    actor: actorFromAlterCtx({
      user,
      ...at,
      registration: access?.registration,
      isSchoolManager: isSchoolManager(user, access?.school?._id),
    }),
    // 카드를 만든 뒤 학기가 닫혔어도 여기서 막힌다.
    flags: { ...flagsForTurn(access?.academy, access?.season, access?.school), schoolPlace: Boolean(at.place) },
    chip: null,
    capability: tool.meta,
    phase: "execute",
  });
  if (gate.decision === "deny") {
    return { ok: false, code: "FORBIDDEN", message: gate.userMessage || "권한이 없습니다." };
  }
  if (!access?.school?._id) {
    return { ok: false, code: "NOT_FOUND", message: "학교를 찾을 수 없어 저장하지 못했습니다." };
  }
  const parsed = tool.input.safeParse(normalizeModelArgs(input || {})); // #1270
  if (!parsed.success) {
    return { ok: false, code: "INVALID", message: describeInputIssue(parsed.error) };
  }
  const ctx = {
    academyId,
    user,
    ...at,
    school: access?.school || null,
    schoolId: String(access.school._id),
    mode: "chat", timeZone,
  };
  try {
    const done = await tool.commit(ctx, parsed.data, { pin });
    // refresh: 저장 뒤 화면이 다시 읽어야 할 범위(예: "calendarSettings"). 열린 화면이 새 값을 보이게 한다.
    // 도구가 결과에 범위를 따로 주지 않으면 도구에 적힌 기본 범위를 쓴다.
    const refresh = typeof done?.refresh === "string" && done.refresh ? done.refresh : tool.refresh || "";
    // links: 저장한 것을 바로 여는 화면 바로가기(예: 만든 활동의 편집 화면). 앱 안 경로만 넘긴다.
    const links = appLinks(done?.links);
    // 요청이 저장한 것을 보여 달라고 했으면(“만든 글을 다시 찾아 보여줘”) 도구가 저장 뒤 다시 읽은 값을 결과에 싣는다.
    // 카드를 누르면 턴이 끝나 남은 단계를 이어 할 모델이 없다(#787). 다시 읽은 값은 코드가 저장소에서 읽은 사실이다.
    const readBack = typeof done?.readBack === "string" && done.readBack.trim() && asksToSeeSaved(request) ? `\n\n${done.readBack.trim()}` : "";
    // saved: 저장한 대상(종류·id). 남은 단계가 이 대상으로 이어 간다(#866).
    const saved = savedTarget(done?.saved);
    // 저장 뒤 다시 읽기(#879). 맞지 않거나 읽지 못하면 답에 붙인다.
    const verified = await checkSaved(tool, ctx, parsed.data, done);
    const text = `${withoutToolNames(done?.summary) || "저장했습니다."}${readBack}${checkText(verified)}`;
    // 확인되지 않은 저장은 "다시 확인"이 같은 확인을 다시 돌릴 수 있게 입력과 저장 결과를 남긴다(#879 Q1 B).
    const unsure = verified.check === "failed" || verified.check === "error";
    const recheck = unsure ? [{ toolName, input: parsed.data, done: { expect: done?.expect ?? null, saved: done?.saved ?? null } }] : null;
    const said = sayWith(savedSay(done?.summary, toolName), { more: Boolean(readBack || verified.note), check: unsure ? verified.check : "" }); // more: 종류의 글에 없는 것(다시 읽은 값·까닭)이 글에 있다
    return { ok: true, text, said: [said], check: verified.check, ...(readBack ? { shown: [toolName] } : {}), ...(recheck ? { recheck } : {}), ...(refresh ? { refresh } : {}), ...(links.length ? { links } : {}), ...(saved ? { saved } : {}) };
  } catch (err) {
    if (!(err instanceof AlterError)) logger.error(`alter write commit ${tool.name}: ${err?.message}`);
    return {
      ok: false,
      code: "INVALID",
      message: err instanceof AlterError ? err.message : "저장하지 못했습니다. 다시 요청해 주세요.",
    };
  }
};

/**
 * 확인 카드를 누른 뒤. 카드는 이미 쓴 것으로 바뀌어 있다.
 * 여러 쓰기를 담은 카드는 순서대로 하나씩 저장하고, 저장한 것과 못 한 것을 번호로 알린다.
 */
export const commitWrite = async ({ academyId, user, record }, deps = {}) => {
  const items = Array.isArray(record?.payload?.items) ? record.payload.items : null;
  if (!items && !writeTools.has(record?.skillId)) {
    return { ok: false, code: "NOT_FOUND", message: "실행할 작업을 찾을 수 없습니다." };
  }
  const seasonId = record.payload?.seasonId || "";
  const { access, failed, timeZone } = await resolveCommitAccess({ academyId, user, seasonId }, deps);
  if (failed) return failed;
  const base = { academyId, user, seasonId, access, timeZone };
  if (!items) {
    return commitOne({ ...base, request: record.request, toolName: record.skillId, input: record.payload?.input, pin: record.payload?.pin });
  }
  const results = [];
  const pins = chainedPins(); // 같은 대상을 바꾸는 뒤 항목이 앞 항목의 저장에 걸려 멈추지 않게(#1196).
  for (const item of items) results.push(pins.after(item, await commitOne({ ...base, request: record.request, toolName: item?.toolName, input: item?.input, pin: pins.of(item) })));
  const lines = results.map((one, i) => `${i + 1}. ${one.ok ? one.text : `저장하지 못했습니다. ${one.message}`}`);
  if (!results.some((one) => one.ok)) {
    return { ok: false, code: results[0]?.code || "INVALID", message: lines.join("\n") };
  }
  const refresh = [...new Set(results.map((one) => one.refresh).filter(Boolean))].join(",");
  const links = appLinks(results.flatMap((one) => one.links || []));
  const saved = results.filter((one) => one.ok && one.saved).pop()?.saved;
  const shown = results.flatMap((one) => (one.ok && one.shown) || []);
  const check = mergeChecks(results.filter((one) => one.ok).map((one) => one.check));
  const recheck = results.flatMap((one) => (one.ok && one.recheck) || []);
  const said = results.map((one, i) => (one.ok ? one.said?.[0] : sayWith(savedSay("", items[i]?.toolName, false), { more: Boolean(one.message) })));
  return { ok: true, text: lines.join("\n"), said, ...(shown.length ? { shown } : {}), ...(check ? { check } : {}), ...(recheck.length ? { recheck } : {}), ...(refresh ? { refresh } : {}), ...(links.length ? { links } : {}), ...(saved ? { saved } : {}) };
};

/**
 * dispatch가 카드를 쓴 것으로 바꾼 뒤 부른다. 취소면 저장하지 않는다.
 * 접근 확인은 테스트에서 writeDeps.current로 바꿔 끼울 수 있다.
 */
export const redeemWrite = async ({ academyId, actorId, user, record, action }, deps = {}) => {
  const audit = (decision, reasonCode, { settled = null, check = "" } = {}) =>
    noteDispatch({
      academyId,
      userId: actorId,
      role: record.payload?.role || "",
      skillId: record.skillId,
      kind: "write",
      decision,
      reasonCode,
      confirmationId: record.id,
      ...auditStep(record, settled, check),
    });
  if (action === "cancel") {
    const settled = await settlePlan({ academyId, record, action });
    await audit("cancel", "CANCEL", { settled });
    return { ok: true, cancelled: true, skillId: record.skillId, ...(settled ? { plan: publicPlan(settled) } : {}) };
  }
  const done = await commitWrite({ academyId, user, record }, writeDeps.current || deps);
  // 카드에 붙은 남은 단계(#866). 실패면 닫고, 살아 있으면 이어하기가 계획 id로 연다.
  const settled = await settlePlan({ academyId, record, action, done });
  await audit(done.ok ? "execute" : "deny", done.ok ? "ALLOW" : done.code || "FAILED", { settled, check: done.ok ? done.check || "" : "" });
  const plan = publicPlan(settled);
  if (done.ok && done.recheck?.length) await setRecheck(academyId, record.id, done.recheck);
  // 카드는 이미 썼다. 화면 기록도 쓴 카드로 바꾸도록 알린다.
  if (!done.ok) return { ...done, spent: true, ...(plan ? { plan } : {}) };
  return {
    ok: true,
    text: done.text || "", ...(done.text && done.said ? { said: done.said } : {}), // said: 결과 글의 종류와 값(줄마다 하나, 다른 언어 화면용)
    skillId: record.skillId,
    applied: true,
    // 저장 뒤 다시 읽은 결과(#879). 화면은 failed·error면 "확인 안 됨"과 다시 확인·되돌리기를 보인다.
    ...(done.check ? { check: done.check } : {}),
    ...(plan ? { plan } : {}),
    ...(done.refresh ? { refresh: done.refresh } : {}),
    ...(done.links?.length ? { links: done.links } : {}),
  };
};

/** 테스트 전용: 확인 시점의 접근 확인을 바꿔 끼운다. */
export const writeDeps = { current: null };
