/**
 * Single Alter agent entry. Chat, schedule, and event runners call this.
 * The loop selects registry tools, drops write tools for unattended modes,
 * and returns normalized usage.
 */

import { decidesForMe } from "../core/decideForMe.js";
import { maskSensitiveText } from "../core/safety.js";
import { createTurnCost, withNestedCost } from "./turnCost.js";
import { allowListedTool, directMessageUsable, driveUsable, guardToolExecute } from "../policy/skillGate.js";
import { canChangeSchoolLevel, canReadSchoolUsers } from "../policy/schoolUserAccess.js";
import { buildTurnTools, createWorkOpener, newTurnFacts, spareToolOpener } from "./turnTools.js";
import { requiredReads } from "./requiredReads.js";
import { preloadTurn } from "./preload.js";
import { clashNote, findGivenClashes, tellClashes } from "./givenClash.js";
import { findEditReach, reachNote } from "./editReach.js";
import { sideModelFor } from "./sideModel.js";
import { buildTurnNotes } from "./turnNotes/index.js";
import { FINAL_TEXT_STEP, POST_STEPS, runSteps } from "./postProcess/index.js";
import { createTurnProbe, createTurnTracer } from "./turnTrace.js";
import { PAST_SEASON_GUIDELINE, editNote, languageNote, selfInDocNote, withTitle } from "./turnNotes/local.js";
import { turnLanguage } from "./turnLanguage.js";
import { UNATTENDED } from "./modeTools.js";
import { loadExternalToolCatalog } from "../tools/lib/externalToolCatalog.js";
import { MAX_CHAT_TOOL_STEPS, MAX_SKILL_TOOL_STEPS } from "../core/limits.js";
import { llm } from "../../services/alterLlm.js";
import { MAX_AGENT_TOOL_STEPS, MAX_FORMAT_RETRIES, runAgentLoop } from "../../services/alterAgentProtocol.js";
import { STUDENT_GUIDELINE } from "../core/studentMode.js";
import { toolLabelMap } from "./outputCheck.js";
import { docNote } from "../core/docContracts.js";
import { wearDesign } from "../tools/lib/openDesign.js";
import { priorDocFromHistory } from "../core/draftEdit.js"; import { worksOnGiven } from "../core/givenMaterial.js";
import { routeTurn, workDepsOf } from "../routing/routeTurn.js";
import { studentTableFrom } from "../tools/lib/pastedTable.js";
import { userTurnContent } from "../core/turnImages.js";
import { screenOf } from "../core/screenContext.js";
import { withModelRetry } from "../core/modelRetry.js";
import { heardText, lastAssistantText, saidText, savedCardText } from "./historyText.js";
import { turnDataFor } from "./turnData.js";
import { askedWriteFor } from "./askedWrite.js"; import { createNextAsk } from "./nextAsk.js";
import { openCardTools } from "../core/openCard.js";
import { zoneOf } from "../core/time.js";


/** 화면이 보낸 기록 줄에 초안 카드 흔적이 있는가(draftHistory·historyForSkill이 쓰는 꼴). */
const PRIOR_DRAFT_RE = /\[(작성한 (웹 문서|문서|활동)「|이전 [^\]]+ 결과\])/;

export { heardText, lastAssistantText } from "./historyText.js";

export const hasPriorDraft = (history) =>
  Array.isArray(history) &&
  history.some((row) => row?.role === "assistant" && PRIOR_DRAFT_RE.test(String(row?.content || "")));
/**
 * 이 대화의 사용자가 누구인가. 저가 모델은 사용자 이름을 몰라 회의록 참석자에 "나"를 적었다(2026-12-12 실측).
 * 사람 이름은 지어낼 수 없으니 시스템 프롬프트의 "지금:" 옆에 사용자 줄을 둔다.
 */
export const userLabelFor = (user, role = "teacher") => {
  const name = String(user?.userName || "").trim();
  if (!name) return "";
  return `${withTitle(name, role)} (문서나 메시지에서 사용자가 '나'·'저'라고 한 사람은 이 이름으로 씁니다)`;
};
/** 도구 단계 한도. 숫자가 아니면 기본값, 어떤 호출도 스킬 상한(MAX_SKILL_TOOL_STEPS)을 넘지 않는다. */
const stepLimit = (value, mode) => {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return mode === "chat" ? MAX_CHAT_TOOL_STEPS : MAX_AGENT_TOOL_STEPS;
  return Math.max(0, Math.min(Math.floor(n), MAX_SKILL_TOOL_STEPS));
};

/** academy를 싣지 않은 호출(테스트 등)은 예전처럼 둔다. */
const schedulesOn = (ctx) => !ctx.academy || ctx.academy.alterSchedulesEnabled === true;

export const depsForMode = (mode, ctx = {}) => {
  // 이벤트 예약은 다른 사람이 보낸 글(메시지·제출)을 읽으므로, 그 글이 검색어로 밖에 나가지 않게 웹 검색을 주지 않는다.
  const webSearchEnabled = mode !== "event" && ctx.academy?.webSearchEnabled === true;
  const imageFlag = ctx.academy?.imageGenEnabled === true;
  const imageGenEnabled = mode === "chat" && imageFlag;
  const shared = {
    webSearchEnabled,
    webSearchRequested: ctx.academy?.webSearchEnabled === true,
    imageGenEnabled,
    imageGenRequested: imageFlag,
    alterDmEnabled: directMessageUsable(ctx.academy, ctx.school),
    alterGoogleCalendarEnabled: ctx.academy?.alterGoogleCalendarEnabled === true,
    alterExternalMcpEnabled: ctx.academy?.alterExternalMcpEnabled === true,
    alterGoogleDriveEnabled: ctx.academy?.alterGoogleDriveEnabled === true,
    driveEnabled: driveUsable(ctx.academy),
    externalToolCount: Array.isArray(ctx.externalTools) ? ctx.externalTools.length : 0, webAppOpen: Boolean(ctx.pageContext?.priorWebApp?.html), // 이 대화에 웹 앱이 있으면 고치기 도구(core/webApp.js)
    auditReader: ["owner", "admin"].includes(String(ctx.user?.auth || "")), // Alter 감사 로그 읽기(#1098): 학원 관리자 턴만
    // 학교 사용자 명단(#1159)은 이 학교 관리자 턴에만 싣는다.
    schoolUserReader: canReadSchoolUsers(ctx.user, ctx.school?._id || ctx.season?.school),
    schoolLevelWriter: canChangeSchoolLevel(ctx.user), // 학교 관리자 지정·해제(#1159 P0-3): 아카데미 관리자 턴만(화면 isAdmin)
    screenRows: screenOf(ctx.pageContext).items.length > 1, // 화면 목록 세기(count_screen_rows)는 화면이 목록을 보낸 턴만
  };
  if (mode === "event") {
    return { mode, includeScheduleTool: false, includeTriggerTool: true, ...shared };
  }
  if (mode === "schedule") {
    return { mode, includeScheduleTool: false, includeTriggerTool: false, ...shared };
  }
  return {
    mode: "chat",
    // 학원에서 예약 실행을 꺼 두면 저장할 수 없으므로 제안 도구도 내놓지 않는다.
    includeScheduleTool: ctx.allowScheduleTool !== false && schedulesOn(ctx),
    includeTriggerTool: Array.isArray(ctx.triggerEvents),
    ...shared, cardTools: openCardTools(ctx), // 누르지 않은 카드를 고칠 도구(core/openCard.js)
    ...(ctx.deps || {}), // 측정의 가상 활동(eval/live/worlds). 도구는 ctx.deps 대신 이 목록을 받으므로 여기서 넘겨야 닿는다
  };
};

/** 학생 모드 대화에만 붙는 안내(문구는 core에 둔다. 스크립트 데모도 같은 문구로 학생 대화를 알아본다). */
export { STUDENT_GUIDELINE };
/** 턴 노트 문구는 turnNotes/로 옮겼다. 기존 import 경로를 위해 다시 내보낸다. */
export { PAST_SEASON_GUIDELINE, editNote, languageNote, selfInDocNote };

/**
 * @param {object} params
 * @param {object} params.ctx
 * @param {{ message?: string, history?: object[], pageNote?: string, pageData?: string, guidelines?: string, attachments?: object[], carriedAttachments?: object[], dispatchNote?: string }} params.input
 * @param {"chat"|"schedule"|"event"} [params.mode]
 * @param {object[]} [params.tools] caller-supplied tools. Unattended modes still drop writes.
 * @param {() => object[]} [params.spareTools] tools를 준 턴에서, 도구가 돌려보낸 다른 도구를 여는 목록(계획 턴만)
 * @param {object} [params.provider]
 * @param {{ maxToolSteps?: number, maxFormatRetries?: number, maxTokens?: number, deadlineMs?: number }} [params.limits]
 * @param {(event: string, data: object) => void} [params.onEvent]
 */
export const runAlterAgent = async ({
  ctx = {},
  input = {},
  mode = "chat",
  tools,
  spareTools,
  provider = {},
  limits = {},
  onEvent,
  skillGate,
}) => {
  const resolvedMode = UNATTENDED.has(mode) || mode === "chat" ? mode : "chat";
  const ownedTools = !Array.isArray(tools);
  // 외부 MCP 허용 도구: 스위치가 켜진 학원의 교사 채팅에서만 읽는다. 호출자가 넘기면 그 값을 쓴다(평가·테스트).
  const externalTools = Array.isArray(ctx.externalTools)
    ? ctx.externalTools
    : ownedTools &&
        resolvedMode === "chat" &&
        ctx.academy?.alterExternalMcpEnabled === true &&
        skillGate?.actor?.student !== true
      ? await loadExternalToolCatalog(ctx)
      : [];
  // 이번 턴에 붙여 넣거나 첨부한 학생 표(교사 채팅만). 표는 코드가 읽어 쓰기 도구에 넘긴다(lib/pastedTable.js).
  const pastedTable =
    resolvedMode === "chat" && skillGate?.actor?.student !== true
      ? studentTableFrom({ message: input.message, attachments: input.attachments, history: input.history, carried: input.carriedAttachments })
      : null;
  // 첨부 표의 머리줄(성취도·세특)도 이번 턴의 말로 보고 갈래를 연다. 말에는 "이거 넣어 줘"만 있을 수 있다.
  const route = routeTurn({ message: input.message, history: input.history, pageContext: ctx.pageContext, alsoSays: pastedTable ? pastedTable.header.join(" ") : "" });
  const deps = {
    ...depsForMode(resolvedMode, { ...ctx, externalTools }),
    // 보드 쓰기 도구는 그 갈래(활동·보드·결재) 턴에만 싣는다(routing/routeTurn.js families).
    ...(resolvedMode === "chat" ? { ...workDepsOf(route), docOpen: Boolean(priorDocFromHistory(input.history, input.message)) } : {}), // 앞 문서가 있으면 문서 고치기 도구
  };
  const { runnable, reachable, disabledHints } = buildTurnTools({ tools: ownedTools ? undefined : tools, deps, mode: resolvedMode, skillGate });
  // 갈래를 놓쳐도 모델이 그 갈래 도구를 이번 턴에 열 수 있다(agent/turnTools.js, #872).
  const opener = createWorkOpener({ runnable, deps, mode: resolvedMode, skillGate, owned: ownedTools });
  if (opener && allowListedTool(opener, skillGate)) runnable.push(guardToolExecute(opener, skillGate));

  // 이번 턴의 모델 호출 수. 단계 기록이 단계별로 나눠 세고, 턴 기록이 감사 로그에 남긴다(agent/turnTrace.js).
  let modelCalls = 0;
  const { stages: stageTrace, notes: traceNotes, record: recordTrace } = createTurnTracer({ ctx, skillGate, mode: resolvedMode, modelCalls: () => modelCalls, tokens: () => cost.usage() });
  const cost = createTurnCost(stageTrace); // 모델 호출마다 단계·입력·출력 토큰(agent/turnCost.js)
  const generate = async (turn) => {
    modelCalls += 1;
    if (typeof provider.generate === "function") {
      const result = await provider.generate({
        systemInstruction: turn.systemInstruction,
        messages: turn.messages,
        tools: turn.tools,
        toolChoice: turn.toolChoice,
        forceFinal: turn.forceFinal,
      });
      cost.add(result?.tokenUsage || result?.usage, turn);
      return {
        text: maskSensitiveText(result?.text || "").text,
        toolCalls: Array.isArray(result?.toolCalls) ? result.toolCalls : [],
      };
    }
    try {
      const adapter = provider.adapter || llm.resolve({ provider: provider.id, apiKey: provider.apiKey });
      const result = await withModelRetry(() => llm.generate({
        adapter,
        provider: provider.id,
        apiKey: provider.apiKey,
        model: provider.model,
        system: turn.systemInstruction,
        messages: turn.messages,
        tools: turn.tools,
        catalog: turn.catalog,
        toolChoice: turn.toolChoice || (turn.forceFinal ? "none" : undefined),
        forceFinal: turn.forceFinal,
        pageNote: turn.pageNote,
        guidelines: turn.guidelines,
        turnNotes: turn.turnNotes,
        userLabel: turn.userLabel,
        memory: turn.memory,
        procedure: turn.procedure,
        disabledHints: turn.disabledHints,
        maxToolSteps: turn.maxToolSteps,
        timeZone: zoneOf(ctx),
        temperature: provider.temperature,
        maxTokens: limits.maxTokens ?? provider.maxTokens,
        scriptedPlan: provider.scriptedPlan,
      }), { delayMs: provider.retryDelayMs, onRetry: () => { modelCalls += 1; } });
      cost.add(result.usage, turn);
      return {
        text: maskSensitiveText(result.text || "").text,
        toolCalls: Array.isArray(result.toolCalls) ? result.toolCalls : [], finish: String(result.finish || ""), // 출력 한도에서 끊겼는가(agent/finalChecks.js)
      };
    } catch (err) {
      if (typeof provider.onError === "function") provider.onError(err, cost.usage());
      throw err;
    }
  };

  const sideModel = sideModelFor({ provider, plain: (req) => llm.plain(req), count: (usage) => { modelCalls += 1; if (usage) cost.add(usage); }, mask: (text) => maskSensitiveText(text).text, maxTokens: limits.maxTokens ?? provider.maxTokens });
  // 답을 쓰기 전에 따로 찾아 두는 두 가지: 준 자료의 어긋남, 고칠 때 함께 바뀔 줄. 미리 읽기와 나란히 부른다(기다림이 덜 늘게).
  const side = resolvedMode === "chat" ? ctx.deps?.sideModel || sideModel : null;
  const givenClash = findGivenClashes({ message: input.message, generate: side });
  const editReach = findEditReach({ message: input.message, history: input.history, generate: side });

  // 이번 턴에 도구들이 남긴 사실. 학생 정보를 읽었는가(외부 도구가 본다), 지난 수업 기록(초안 검토가 본다) 등. 미리 읽기도 쓴다.
  const turnFacts = newTurnFacts(runnable, opener && allowListedTool(opener, skillGate) ? { openWork: opener.openFamily, openTool: opener.openTool } : typeof spareTools === "function" ? { openTool: spareToolOpener(runnable, spareTools) } : {});
  // 미리 읽기(agent/preload.js). 기억·날짜 행사·보낸 사람·진도·사진을 한꺼번에 읽는다.
  const preloaded = await stageTrace.run("preload", () =>
    preloadTurn({ ctx, input, student: Boolean(skillGate?.actor?.student), tools: runnable, toolCtx: { ...ctx, turnFacts, userMessage: String(input.message || "") } }) // 화면 데이터를 실으면 화면 읽기 도구를 뺀다
  );
  const { memory, schoolContext, dateEventsNote, sender, progress, turnImages, seed } = preloaded;
  const senderNote = sender.note;
  if (progress.note) {
    // 진도를 이미 읽었으니 문서 도구가 기록을 읽으라고 되돌리지 않는다. 초안 검토는 이 기록을 썼는지 본다.
    turnFacts.courseTextRead = true;
    if (progress.records?.length) turnFacts.classRecords = progress.records;
  }
  const priorDoc = priorDocFromHistory(input.history, input.message), probe = createTurnProbe({ history: input.history, priorDoc, ctx }); // 턴 살핌: 이 턴이 간 길(core/turnProbe.js)
  const turnDocNote = docNote(input.message, input.now instanceof Date ? input.now : new Date(), zoneOf(ctx));
  // 답하기 전에 꼭 볼 도구(수업 평가 항목 이름, 채점 요청 등). 빠뜨리면 루프가 한 번 되돌린다.
  const mustRead = requiredReads({
    message: input.message,
    season: ctx.season,
    toolNames: runnable.map((tool) => tool.name),
    student: Boolean(skillGate?.actor?.student), screenRead: Boolean(preloaded.screenNote), given: worksOnGiven(input),
  });
  // 이번 턴의 확인 카드에 담긴 쓰기(writeConfirm이 채운다). 답 확인이 카드의 주말 날짜를 여기서 읽는다.
  const writeTurn = input.writeTurn && typeof input.writeTurn === "object" ? input.writeTurn : { issued: false };
  if (typeof onEvent === "function") for (const message of preloaded.steps) onEvent("step", { message });
  const nextAsk = createNextAsk({ ctx, input, on: resolvedMode === "chat" }); // 입력 칸 추천 글: 답과 함께 받는다
  // 이번 턴 안내(turnNotes/notes.js의 순서 있는 목록). 붙은 노트 id는 결과에 남긴다.
  const turnNotes = buildTurnNotes({
    message: input.message,
    input,
    ctx,
    skillGate,
    mode: resolvedMode,
    runnable, reachable,
    deps,
    externalTools,
    pastedTable,
    priorDoc,
    turnDocNote,
    now: input.now instanceof Date ? input.now : new Date(), timeZone: zoneOf(ctx),
    dateEventsNote, givenClashNote: clashNote(await givenClash), editReachNote: reachNote(await editReach), senderNote, progressNote: progress.note, boardAddressNote: seed?.note || "",
    aiUsageNote: preloaded.aiUsageNote || "", otherSchoolNote: preloaded.otherSchoolNote || "", moveBoardsNote: preloaded.moveBoardsNote || "", screenNote: preloaded.screenNote || "", toolNotes: preloaded.toolNotes || "", toolData: preloaded.toolData || "", nextAskNote: nextAsk.note, // 미리 읽은 사실(#1380 #1381 #1261)
  });
  traceNotes(turnNotes.applied);
  const result = await stageTrace.run("loop", () => runAgentLoop({
    tools: runnable,
    disabledHints,
    mustRead, seed, // 턴 앞에 찾은 보드 주소: 바로가기와 답이 지킬 사실(agent/preload.js)
    serverCtx: {
      ...ctx,
      mode: resolvedMode,
      skillGate,
      writeTurn,
      turnFacts,
      userMessage: String(input.message || ""), turnLanguage: turnLanguage({ ctx, input }), // 사용자가 이번 턴에 직접 쓴 문장(도구 결과의 글과 구분할 때 쓴다)과 답할 언어(안내 검색이 그 언어판 문서를 고른다).
      // 앞 질문을 "알아서 정해 줘"로 맡긴 턴. 묻는 카드를 다시 만들지 않는다(core/decideForMe.js).
      decideForMe: decidesForMe(input.message),
      // 되묻기 답이면 처음 요청까지 합친 요청. 확인 카드가 "보여 줘" 같은 처음 말을 잊지 않게(#787).
      taskRequest: route.request,
      // 남이 쓴 글을 읽은 턴에서 낱말 목록이 놓친 쓰기를 사용자 말만으로 다시 판단한다(agent/askedWrite.js, #2727).
      askedWrite: ctx.deps?.askedWrite || askedWriteFor({ mode: resolvedMode, provider, input, request: route.request, pageContext: ctx.pageContext, plain: (req) => llm.plain(req), count: (usage) => { modelCalls += 1; cost.add(usage); } }),
      // 이번 턴에 붙여 넣거나 첨부한 학생 표(save_course_evaluations fromTable이 읽는다)와 첨부 파일의 글 전체(run_code FILES).
      pastedTable, files: input.files || [], givenMaterial: worksOnGiven(input), screenShown: Boolean(preloaded.screenNote),
      // 앞 대화에 이미 만든 초안이 있는가. 묻기만 한 말에 그 초안을 다시 쓰지 않게 문서 도구가 본다.
      priorDraft: hasPriorDraft(input.history),
      // 가장 최근에 만든 문서(제목·본문). 고치기 요청에서 문서 도구가 바뀐 곳을 견준다.
      priorDoc,
      // 바로 앞 Alter 답. "그 학생들"처럼 앞 답을 가리키는 쓰기 요청의 대상을 확인할 때 쓴다.
      priorAnswer: lastAssistantText(input.history),
      // 앞 대화 글. 쓰기 도구가 고른 보드가 대화에 나온 것인지 본다(#1194, tools/lib/boardTargets.js).
      heard: heardText(input.history), userHeard: saidText(input.history), savedCards: savedCardText(input.history), // 뒤엣것은 사용자가 카드를 눌러 저장한 답들
    },
    userMessage: input.message,
    userContent: turnImages.length ? userTurnContent(input.message, turnImages) : undefined, // 첨부 사진은 이번 사용자 말과 함께 보낸다(#731)
    history: input.history || [],
    turnNotes: turnNotes.text,
    // 학교·스킬이 정한 지침만 "학교 지침"으로 둔다. 위 줄들은 Alter 코드가 이번 요청을 보고 정한 사실·기준이다.
    guidelines: input.guidelines || "",
    userLabel: userLabelFor(ctx.user, skillGate?.actor?.role),
    pageNote: input.pageNote || "",
    turnData: turnDataFor({ input, notes: turnNotes, turnFacts, ctx }), // 남이 쓴 글(화면 글·보드 글)은 시스템 프롬프트 밖, 이번 말 앞 자료로(agent/turnData.js)
    memory,
    procedure: input.procedure || "",
    generate: probe.wrap(nextAsk.wrap(generate)),
    onEvent: probe.listen(onEvent),
    maxToolSteps: stepLimit(limits.maxToolSteps, resolvedMode),
    maxFormatRetries: limits.maxFormatRetries ?? MAX_FORMAT_RETRIES,
  }).then(probe.loopDone), { needsModel: true });

  // 초안 자체 검토는 에이전트 프롬프트 없이 검토 지시만으로 부르고(펜스 방식은 시스템 프롬프트를 다시 그린다), 비용은 이 턴에 더한다.
  const reviewGenerate = typeof provider.generate === "function" ? generate : sideModel;
  const now = input.now instanceof Date ? input.now : new Date();
  const env = {
    input,
    ctx,
    skillGate,
    mode: resolvedMode,
    reviewGenerate,
    onEvent,
    now,
    schoolName: typeof ctx.school?.schoolName === "string" ? ctx.school.schoolName.trim() : "",
    labels: toolLabelMap(runnable),
    writeTools: new Set(runnable.filter((tool) => typeof tool.commit === "function").map((tool) => tool.name)), // 턴 결과 상태 agent/outcomeCheck.js
    turnFacts,
    writeTurn,
  };
  const state = await runSteps(POST_STEPS, { result, draftReview: null, text: "" }, env, stageTrace); // postProcess/steps.js 순서대로
  const { draftReview } = state;

  if (typeof provider.onComplete === "function") provider.onComplete(cost.usage());
  const reportedUsage = cost.reported(result.nestedUsage);

  const toolNames = (result.steps || [])
    .filter((step) => step?.status === "done" && step.name && step.name !== "_parse")
    .map((step) => String(step.name));
  const scheduleProposal = result.scheduleProposal || null;
  const { text: finalText } = await runSteps([FINAL_TEXT_STEP], state, env, stageTrace);
  const text = tellClashes(finalText, await givenClash, turnLanguage({ ctx, input }));
  recordTrace({ stop: result.stop, tokens: reportedUsage, probe: probe.result(result) });
  return {
    ...wearDesign({ text, draft: result.draft }, { ctx: { ...ctx, priorDoc }, facts: turnFacts }), // 원래 문서의 디자인
    links: result.links || [],
    images: result.images || [],
    proposals: scheduleProposal ? [scheduleProposal] : [],
    scheduleProposal,
    draftReview,
    confirmation: result.confirmation || null,
    nextAsk: await nextAsk.take({ ...result, text }), ask: result.ask || null, outcome: result.outcome || null, // 턴 결과 상태(core/turnOutcome.js): 화면이 「아직 저장하지 않았어요」 줄을 그린다
    toolNames, readStudentData: turnFacts.studentData === true, // 학생 정보 도구(정의의 studentData)를 읽었는가: 예약 알림이 본다
    toolSteps: result.toolSteps,
    // 고리가 멈춘 까닭(core/loopStop.js). 측정 화면과 감사가 "왜 끝까지 못 갔는지"를 센다.
    stop: result.stop || null,
    tokenUsage: reportedUsage,
    usage: reportedUsage,
    trace: result.trace || [],
    memoryNote: memory,
    // 학교 맥락을 실었으면 말풍선에 짧은 표시를 단다(#878).
    ...(schoolContext ? { schoolContext: true } : {}),
    // 단계 기록과 붙은 노트 id(사용자 글 없음). 감사 로그에도 턴 기록으로 남는다(agent/turnTrace.js).
    stages: stageTrace.stages, cost: withNestedCost(cost.rows(), result.nestedUsage), // 호출별 토큰(측정 화면이 기록)
    turnNoteIds: turnNotes.applied.map((note) => note.id), probe: probe.result(result),
  };
};
