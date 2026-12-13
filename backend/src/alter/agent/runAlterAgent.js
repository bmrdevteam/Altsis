/**
 * Single Alter agent entry. Chat, schedule, and event runners call this.
 * The loop selects registry tools, drops write tools for unattended modes,
 * and returns normalized usage.
 */

import { DECIDE_FOR_ME_NOTE, decidesForMe } from "../core/decideForMe.js";
import { notForNote } from "../core/notFor.js";
import { maskSensitiveText } from "../core/safety.js";
import { addUsage } from "../core/usage.js";
import { allowListedTool, directMessageUsable, guardToolExecute } from "../policy/skillGate.js";
import useSkillTool from "../tools/defs/useSkill.tool.js";
import { createAgentTools, disabledCapabilityHints, toRuntimeTool } from "../tools/registry.js";
import { loadMemoryNote } from "../tools/lib/memoryNote.js";
import { loadDateEventsNote } from "../tools/lib/dateEvents.js";
import { loadPastedSenderNote } from "../tools/lib/pastedSender.js";
import { loadCourseProgressNote } from "../tools/lib/courseProgress.js";
import { evaluationTermNote } from "../tools/lib/schoolVocabulary.js";
import { priorFormNote } from "../tools/lib/priorFormDraft.js";
import { seasonPeriodNote } from "../tools/lib/seasonFacts.js";
import { schoolInfoNote } from "../tools/lib/schoolFacts.js";
import { requiredReads } from "./requiredReads.js";
import { externalCatalogNote, loadExternalToolCatalog } from "../tools/lib/externalToolCatalog.js";
import { MAX_SKILL_TOOL_STEPS } from "../core/limits.js";
import { llm } from "../../services/alterLlm.js";
import {
  MAX_AGENT_TOOL_STEPS,
  MAX_FORMAT_RETRIES,
  runAgentLoop,
  seoulNowLabel,
} from "../../services/alterAgentProtocol.js";
import { STUDENT_GUIDELINE } from "../core/studentMode.js";
import { calendarLines, issueDateLabel, relativeDatesNote } from "../core/koDates.js";
import { askLineFor, reviewDraft } from "./reviewDraft.js";
import { fixStrayScript } from "./strayScript.js";
import { inlineShortDraft, isMessageBodyAnswer } from "./inlineDraft.js";
import { assumedEndNote, dropDraftEcho, polishAnswer, polishDraft, toolLabelMap, userAsSubject, weekendNote } from "./outputCheck.js";
import { answerOutcome } from "./cannotAnswer.js";
import { boundaryNote } from "../core/boundaries.js";
import { docNote, pinSchoolName, replyLanguage, requestLanguage, withMeetingDate, withSelfName, withSender } from "../core/docContracts.js";
import { isDocEdit, priorDocFromHistory } from "../core/draftEdit.js";
import { recordSkillAudit } from "../skills/auditPort.js";
import { notePastedInstruction, pastedInstructionNote } from "../core/pastedInstructions.js";
import {
  adviceNote,
  ensureGeneralAdvice,
  ensureGivenMaterialReview,
  ensureRecommendation,
  generalHowToNote,
  givenMaterialNote,
} from "../core/adviceContract.js";
import { dropGuideSourceLabel } from "../core/answerFormat.js";
import { quoteWith } from "../core/particle.js";
import { boardWorkDeps } from "../skills/intent.js";
import { WORK_SKILLS, workFlowNote } from "../skills/work/index.js";
import { pastedTableNote, studentTableFrom } from "../tools/lib/pastedTable.js";
import { carriedImagesApply, userTurnContent } from "../core/turnImages.js";
import { taskRequest } from "../core/taskRequest.js";


const UNATTENDED = new Set(["schedule", "event"]);


/** 화면이 보낸 기록 줄에 초안 카드 흔적이 있는가(draftHistory·historyForSkill이 쓰는 꼴). */
const PRIOR_DRAFT_RE = /\[(작성한 (문서|활동)「|이전 [^\]]+ 결과\])/;
/**
 * 이번 턴의 언어. 프롬프트가 한국어라 저가 모델은 영어 요청에도 한국어로 답하곤 했다.
 * 영어 턴에만 한 줄을 붙인다(한국어 턴의 프롬프트는 그대로).
 */
// 학교 자료의 이름(수업·강의실·보드·사람)은 Altsis에서 찾는 열쇠라 옮기면 못 찾는다
// (2026-12-11 실측: 강의실 "만나1"을 "Meeting Room 1"로 옮김). 영어 턴에는 이름을 그대로 두라고 함께 알린다.
const KEEP_NAMES_EN =
  " Keep names that come from Altsis data (classes, rooms, boards, forms, people) exactly as written, in Korean; add an English gloss in parentheses only if it helps.";

export const languageNote = (message) => {
  if (requestLanguage(message) !== "en") return "";
  return /[가-힣]/.test(String(message || ""))
    ? "이번 요청은 결과물을 영어로 원합니다. 문서·초안 본문은 영어로 쓰고, 대화 답은 한국어로 씁니다."
    : `This request is in English. Write your reply and any document or draft in English.${KEEP_NAMES_EN}`;
};

/** 대화 기록에서 마지막 Alter 답(앞부분 4000자). */
export const lastAssistantText = (history) => {
  if (!Array.isArray(history)) return "";
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const row = history[i];
    if (row?.role === "assistant" && row.content) return String(row.content).slice(0, 4000);
  }
  return "";
};

export const hasPriorDraft = (history) =>
  Array.isArray(history) &&
  history.some((row) => row?.role === "assistant" && PRIOR_DRAFT_RE.test(String(row?.content || "")));
/**
 * 앞 문서를 고쳐 달라는 턴의 앞 사실. 저가 모델은 "전개 3은 10분으로"에 문서 전체를 새로 쓰며 다른 단계 시간과
 * 지난 기록 예시를 바꿨다(2026-12-12). 고치기는 앞 문서에서 요청한 곳만 바꾸는 일임을 턴 앞에 둔다.
 */
export const editNote = (message, prior) =>
  prior && isDocEdit(message, prior)
    ? `이번 말은 앞서 만든 문서${quoteWith(prior.title, "을/를")} 고쳐 달라는 요청입니다. 대화 기록에 있는 그 본문을 바탕으로 요청한 곳만 바꾸고, 나머지 문단·표·예시·평가는 글자 그대로 두어 write_document에 같은 제목과 전체 본문을 넘기세요. 시간을 옮기라고 하면 말한 단계만 바꾸고 다른 단계 시간은 그대로 둡니다. 답에는 실제로 바꾼 곳만 한두 문장으로 씁니다.`
    : "";
/**
 * 이 대화의 사용자가 누구인가. 저가 모델은 사용자 이름을 몰라 회의록 참석자에 "나"를 적었다(2026-12-12 실측).
 * 사람 이름은 지어낼 수 없으니 시스템 프롬프트의 "지금:" 옆에 사용자 줄을 둔다.
 */
export const userLabelFor = (user, student = false) => {
  const name = String(user?.userName || "").trim();
  if (!name) return "";
  return `${name} ${student ? "학생" : "선생님"} (문서나 메시지에서 사용자가 '나'·'저'라고 한 사람은 이 이름으로 씁니다)`;
};
/**
 * 문서를 쓰는 턴에서 사용자가 자신을 '나'로 적었으면 그 자리에 쓸 이름을 턴 앞에 둔다.
 * 시스템 프롬프트의 사용자 줄만으로는 저가 모델이 붙여 넣은 메모의 "참석 나"를 그대로 옮겼다(2026-12-12 실측).
 */
const SELF_WORD = /(^|[\s,·/(:])(나|내가|제가|저)(?=$|[\s,·/)])/;
export const selfInDocNote = (message, user, writingDoc, student = false) => {
  const name = String(user?.userName || "").trim();
  if (!writingDoc || !name || !SELF_WORD.test(String(message || ""))) return "";
  return `사용자가 '나'·'저'로 적은 사람은 ${name} ${student ? "학생" : "선생님"}입니다. 문서의 참석자·담당·작성자 자리에는 '나' 대신 이 이름을 씁니다.`;
};
/** 도구 단계 한도. 숫자가 아니면 기본값, 어떤 호출도 스킬 상한(MAX_SKILL_TOOL_STEPS)을 넘지 않는다. */
const stepLimit = (value) => {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return MAX_AGENT_TOOL_STEPS;
  return Math.max(0, Math.min(Math.floor(n), MAX_SKILL_TOOL_STEPS));
};

const isWriteTool = (tool) => tool?.readOnly === false || tool?.effect === "write";

/** 카드에 담긴 모든 쓰기가 저장할 값으로 주말 날짜를 셌으면 { cardWeekend }, 아니면 {}. */
export const cardWeekendOf = (writeTurn, confirmation) => {
  const items = Array.isArray(writeTurn?.items) ? writeTurn.items : [];
  if (!confirmation || !items.length || !items.every((item) => Array.isArray(item.weekendDays))) return {};
  return { cardWeekend: items.flatMap((item) => item.weekendDays) };
};

/** academy를 싣지 않은 호출(테스트 등)은 예전처럼 둔다. */
const schedulesOn = (ctx) => !ctx.academy || ctx.academy.alterSchedulesEnabled === true;

const depsForMode = (mode, ctx = {}) => {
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
    externalToolCount: Array.isArray(ctx.externalTools) ? ctx.externalTools.length : 0,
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
    ...shared,
  };
};

/** 학생 모드 대화에만 붙는 안내(문구는 core에 둔다. 스크립트 데모도 같은 문구로 학생 대화를 알아본다). */
export { STUDENT_GUIDELINE };

/** 활성화되지 않은 학기 대화에만 붙는 안내. 쓰기 도구는 게이트가 이미 뺐다. */
export const PAST_SEASON_GUIDELINE =
  "지금 고른 학기는 활성화되지 않은 학기(지난 학기나 아직 열지 않은 학기)라 조회만 할 수 있습니다. 일정·리마인더·기억 저장을 부탁받으면 활성화된 학기를 고른 뒤 다시 요청하라고 안내하세요.";

/**
 * @param {object} params
 * @param {object} params.ctx
 * @param {{ message?: string, history?: object[], pageNote?: string, guidelines?: string, attachments?: object[], carriedAttachments?: object[], dispatchNote?: string }} params.input
 * @param {"chat"|"schedule"|"event"} [params.mode]
 * @param {object[]} [params.tools] caller-supplied tools. Unattended modes still drop writes.
 * @param {object} [params.provider]
 * @param {{ maxToolSteps?: number, maxFormatRetries?: number, maxTokens?: number, deadlineMs?: number }} [params.limits]
 * @param {(event: string, data: object) => void} [params.onEvent]
 */
export const runAlterAgent = async ({
  ctx = {},
  input = {},
  mode = "chat",
  tools,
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
  const intentMessage = pastedTable ? `${input.message || ""}\n${pastedTable.header.join(" ")}` : input.message;
  const deps = {
    ...depsForMode(resolvedMode, { ...ctx, externalTools }),
    // 보드 쓰기 도구는 그 갈래(활동·보드·결재) 턴에만 싣는다(skills/intent.js boardWorkFamilies).
    ...(resolvedMode === "chat" ? boardWorkDeps({ message: intentMessage, history: input.history, pageContext: ctx.pageContext }) : {}),
  };
  const catalog = ownedTools
    ? createAgentTools(deps).filter((tool) => tool?.meta?.channel !== "dispatch")
    : tools;
  const withDispatch =
    ownedTools && resolvedMode === "chat" ? [...catalog, toRuntimeTool(useSkillTool, deps)] : catalog;
  const selected = withDispatch.filter((tool) => allowListedTool(tool, skillGate));
  const disabledHints = ownedTools ? disabledCapabilityHints(deps) : [];
  const runnable = selected
    .filter((tool) => {
      if (tool?.chatOnly === true && resolvedMode !== "chat") return false;
      if (UNATTENDED.has(resolvedMode) && isWriteTool(tool)) return false;
      return true;
    })
    .map((tool) => guardToolExecute(tool, skillGate));

  let tokenUsage = null;
  const generate = async (turn) => {
    if (typeof provider.generate === "function") {
      const result = await provider.generate({
        systemInstruction: turn.systemInstruction,
        messages: turn.messages,
        tools: turn.tools,
        toolChoice: turn.toolChoice,
        forceFinal: turn.forceFinal,
      });
      tokenUsage = addUsage(tokenUsage, result?.tokenUsage || result?.usage);
      return {
        text: maskSensitiveText(result?.text || "").text,
        toolCalls: Array.isArray(result?.toolCalls) ? result.toolCalls : [],
      };
    }
    try {
      const adapter =
        provider.adapter ||
        llm.resolve({
          provider: provider.id,
          apiKey: provider.apiKey,
        });
      const result = await llm.generate({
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
        temperature: provider.temperature,
        maxTokens: limits.maxTokens ?? provider.maxTokens,
        scriptedPlan: provider.scriptedPlan,
      });
      tokenUsage = addUsage(tokenUsage, result.usage);
      return {
        text: maskSensitiveText(result.text || "").text,
        toolCalls: Array.isArray(result.toolCalls) ? result.toolCalls : [],
      };
    } catch (err) {
      if (typeof provider.onError === "function") provider.onError(err, tokenUsage);
      throw err;
    }
  };

  // 본인 기억. 호출자가 넘기면 그 값을 쓰고(평가·테스트), 아니면 로그인 사용자의 기억을 읽는다.
  const memory =
    typeof input.memory === "string" ? input.memory : await loadMemoryNote(ctx);
  // 요청에 날짜가 나오면 그날 학교 행사를 미리 찾아 둔다(시험 기간과 겹치는 체험학습 같은 판단의 바탕).
  const dateEventsNote =
    typeof input.dateEventsNote === "string"
      ? input.dateEventsNote
      : await loadDateEventsNote(ctx, input.message, input.now instanceof Date ? input.now : new Date());
  // 학생·학부모가 보낸 글을 붙여 넣었으면 그 학생이 듣는 내 수업의 평가 상태를 미리 읽어 둔다(부탁을 판단할 근거).
  const sender =
    typeof input.senderNote === "string"
      ? { note: input.senderNote, step: "" }
      : await loadPastedSenderNote(ctx, input.message);
  const senderNote = sender.note;
  if (sender.step && typeof onEvent === "function") onEvent("step", { message: sender.step });
  // 다음 차시 자료를 이어 쓰라는 말이면 그 수업의 진도(계획서·수업 보드 최근 활동·글·수업 기록)를 미리 읽어 둔다.
  const progress =
    typeof input.courseProgressNote === "string"
      ? { note: input.courseProgressNote, step: "", records: [] }
      : skillGate?.actor?.student
        ? { note: "", step: "", records: [] }
        : await loadCourseProgressNote(ctx, input.message);
  if (progress.step && typeof onEvent === "function") onEvent("step", { message: progress.step });
  // 이번 턴에 도구들이 남긴 사실. 학생 정보를 읽었는가(외부 도구가 본다), 지난 수업 기록(초안 검토가 본다) 등.
  const turnFacts = { studentData: false };
  if (progress.note) {
    // 진도를 이미 읽었으니 문서 도구가 기록을 읽으라고 되돌리지 않는다. 초안 검토는 이 기록을 썼는지 본다.
    turnFacts.courseTextRead = true;
    if (progress.records?.length) turnFacts.classRecords = progress.records;
  }
  const priorDoc = priorDocFromHistory(input.history);
  const turnDocNote = docNote(input.message, input.now instanceof Date ? input.now : new Date());
  // 답하기 전에 꼭 볼 도구(수업 평가 항목 이름, 채점 요청 등). 빠뜨리면 루프가 한 번 되돌린다.
  const mustRead = requiredReads({
    message: input.message,
    season: ctx.season,
    toolNames: runnable.map((tool) => tool.name),
    student: Boolean(skillGate?.actor?.student),
  });
  // 이번 턴의 확인 카드에 담긴 쓰기(writeConfirm이 채운다). 답 확인이 카드의 주말 날짜를 여기서 읽는다.
  const writeTurn = input.writeTurn && typeof input.writeTurn === "object" ? input.writeTurn : { issued: false };
  // 화면 쪽이 사진 읽기를 약속으로 넘긴다(services/alterAgent.js). 실패하면 사진 없이 돈다.
  // 앞 말의 사진은 이번 말이 지금 화면을 물으면 싣지 않는다(#812: 사진을 화면으로 삼아 답함).
  const turnImages = (await Promise.resolve(input.images || []).catch(() => [])).filter(
    (one) => !one?.carried || carriedImagesApply(input.message)
  );
  if (turnImages.length && typeof onEvent === "function") onEvent("step", { message: `첨부 사진 ${turnImages.length}장을 보고 있습니다...` });
  const result = await runAgentLoop({
    tools: runnable,
    disabledHints,
    mustRead,
    serverCtx: {
      ...ctx,
      mode: resolvedMode,
      skillGate,
      writeTurn,
      // 이번 턴에 학생 정보를 읽었는가(외부 도구가 본다).
      turnFacts,
      // 사용자가 이번 턴에 직접 쓴 문장. 도구 결과의 글과 구분할 때 쓴다.
      userMessage: String(input.message || ""),
      // 앞 질문을 "알아서 정해 줘"로 맡긴 턴. 묻는 카드를 다시 만들지 않는다(core/decideForMe.js).
      decideForMe: decidesForMe(input.message),
      // 되묻기 답이면 처음 요청까지 합친 요청. 확인 카드가 "보여 줘" 같은 처음 말을 잊지 않게(#787).
      taskRequest: taskRequest(input.message, input.history),
      // 이번 턴에 붙여 넣거나 첨부한 학생 표(save_course_evaluations fromTable이 읽는다).
      pastedTable,
      // 앞 대화에 이미 만든 초안이 있는가. 묻기만 한 말에 그 초안을 다시 쓰지 않게 문서 도구가 본다.
      priorDraft: hasPriorDraft(input.history),
      // 가장 최근에 만든 문서(제목·본문). 고치기 요청에서 문서 도구가 바뀐 곳을 견준다.
      priorDoc,
      // 바로 앞 Alter 답. "그 학생들"처럼 앞 답을 가리키는 쓰기 요청의 대상을 확인할 때 쓴다.
      priorAnswer: lastAssistantText(input.history),
    },
    userMessage: input.message,
    // 첨부 사진은 이번 사용자 말과 함께 모델에 보낸다(#731).
    userContent: turnImages.length ? userTurnContent(input.message, turnImages) : undefined,
    history: input.history || [],
    turnNotes: [
      skillGate?.actor?.student ? STUDENT_GUIDELINE : "",
      languageNote(input.message),
      boundaryNote(input.message),
      adviceNote(input.message),
      generalHowToNote(input.message),
      givenMaterialNote(input.message),
      decidesForMe(input.message) ? DECIDE_FOR_ME_NOTE : "",
      // 이 대화에서 만든 양식 초안을 고치라는 말이면 그 초안이 있다는 사실(#804).
      priorFormNote(input.message, ctx.pageContext),
      // 실린 쓰기 도구와 업무 스킬(skills/work)이 하지 않는 일을 시킨 요청이면 그 까닭과 갈 곳(#797 #798 #831).
      notForNote([...runnable, ...(resolvedMode === "chat" ? WORK_SKILLS : [])], input.message),
      // 이번 말이 말한 업무의 흐름(대상 확정 → 카드 → 저장 뒤 확인). 화면만으로 켜진 업무는 싣지 않는다(skills/work).
      resolvedMode === "chat" ? workFlowNote(deps.work, input.message, runnable) : "",
      turnDocNote,
      selfInDocNote(input.message, ctx.user, Boolean(turnDocNote), skillGate?.actor?.student === true),
      editNote(input.message, priorDoc),
      // 교사가 학교 평가 항목 이름(수행평가·세특)으로 물으면 수업 평가를 가리킨다는 사실.
      !skillGate?.actor?.student && runnable.some((tool) => tool.name === "get_course_evaluations")
        ? evaluationTermNote(input.message, ctx.season)
        : "",
      // 학기 날짜를 물으면 학기 설정의 기간(#801).
      seasonPeriodNote(input.message, ctx.season),
      // 학교 이름·학교 ID를 물으면 학교 설정 값(#913).
      schoolInfoNote(input.message, ctx.school),
      relativeDatesNote(input.message, input.now instanceof Date ? input.now : new Date()),
      dateEventsNote,
      senderNote,
      progress.note,
      pastedInstructionNote(input.message),
      pastedTableNote(pastedTable, { evaluationTool: runnable.some((tool) => tool.name === "save_course_evaluations") }),
      skillGate?.flags?.seasonActive === false ? PAST_SEASON_GUIDELINE : "",
      deps.externalToolCount > 0 ? externalCatalogNote(externalTools) : "",
      // 초안 단계(규칙 분기)가 멈추며 확인한 사실(runners/chat/run.js).
      String(input.dispatchNote || "").slice(0, 400),
    ]
      .filter(Boolean)
      .join("\n"),
    // 학교·스킬이 정한 지침만 "학교 지침"으로 둔다. 위 줄들은 Alter 코드가 이번 요청을 보고 정한 사실·기준이다.
    guidelines: input.guidelines || "",
    userLabel: userLabelFor(ctx.user, skillGate?.actor?.student === true),
    pageNote: input.pageNote || "",
    memory,
    procedure: input.procedure || "",
    generate,
    onEvent,
    maxToolSteps: stepLimit(limits.maxToolSteps),
    maxFormatRetries: limits.maxFormatRetries ?? MAX_FORMAT_RETRIES,
  });

  // 대화에서 만든 문서·활동 초안은 한 번 더 읽고 고쳐 쓴다(자체 검토). 비용은 이 턴의 사용량에 더한다.
  // 검토는 에이전트 프롬프트 없이 검토 지시만으로 부른다(펜스 방식은 시스템 프롬프트를 다시 그리므로 거치지 않는다).
  const reviewGenerate =
    typeof provider.generate === "function"
      ? generate
      : !provider.adapter && !provider.scriptedPlan && provider.apiKey
        ? async (turn) => {
            const out = await llm.plain({
              provider: provider.id,
              apiKey: provider.apiKey,
              model: provider.model,
              system: turn.systemInstruction,
              messages: turn.messages,
              temperature: 0.2,
              maxTokens: limits.maxTokens ?? provider.maxTokens,
            });
            if (!out) return null;
            tokenUsage = addUsage(tokenUsage, out.usage);
            return { text: maskSensitiveText(out.text).text };
          }
        : null;
  const now = input.now instanceof Date ? input.now : new Date();
  // 짧은 꼴을 정한 요청(문자 한 줄, 3줄로)의 짧은 문서는 카드 대신 답으로 준다.
  const inline = inlineShortDraft(result.draft, input.message);
  const schoolName = typeof ctx.school?.schoolName === "string" ? ctx.school.schoolName.trim() : "";
  if (inline) {
    result.text = withSender({ text: inline, title: result.draft.title, request: input.message, schoolName, inline: true });
    result.draft = null;
  } else if (!result.draft && !result.ask && !result.confirmation && isMessageBodyAnswer(result.text, input.message)) {
    // 문서 도구 없이 답으로 바로 준 짧은 글도 같은 발신 손질을 받는다.
    result.text = withSender({ text: result.text, request: input.message, schoolName, inline: true });
  }
  let draftReview = null;
  if (result.draft && resolvedMode === "chat" && reviewGenerate && input.reviewDrafts !== false) {
    const reviewed = await reviewDraft({
      draft: result.draft,
      request: input.message,
      generate: reviewGenerate,
      emit: typeof onEvent === "function" ? onEvent : undefined,
      facts: {
        today: `${seoulNowLabel(now)}\n${calendarLines(now)}`,
        schoolName,
        // 안내문의 발행일(쓰는 날). 모델이 셈하지 않게 코드가 정한다.
        issueDate: issueDateLabel(now),
        classRecords: turnFacts.classRecords,
        // 이번 턴에 도구로 읽은 자료. 검토가 초안의 일정·이름을 '자료에 없는 사실'로 지우지 않게 넘긴다.
        evidence: result.evidence || [],
        // 앞 문서를 고친 초안이면 무엇이 바뀌었는지(코드가 견준 것). 검토가 요청하지 않은 곳을 다시 바꾸지 않게.
        edit: turnFacts.docEdit || null,
      },
    });
    result.draft = reviewed.draft;
    draftReview = reviewed.review;
    // 초안에 넣을 사실(문의처·신청 방법)이 없으면 본문에 자리표시를 두지 않고 답 끝에서 묻는다.
    const askLine = askLineFor(draftReview, { reply: replyLanguage(input.message) });
    if (askLine && !String(result.text || "").includes(askLine)) {
      result.text = `${String(result.text || "").trim()}\n\n${askLine}`.trim();
    }
  }
  // 한국어 글에 다른 문자 낱말이 섞였으면 그 낱말만 바로잡는다(드물 때만 모델을 한 번 더 부른다).
  if (resolvedMode === "chat" && reviewGenerate) {
    if (result.text) {
      result.text = await fixStrayScript({ text: result.text, message: input.message, generate: reviewGenerate });
    }
    const field = result.draft?.kind === "document" ? "content" : result.draft?.kind === "activity" ? "description" : null;
    if (field && typeof result.draft[field] === "string") {
      const fixed = await fixStrayScript({ text: result.draft[field], message: input.message, generate: reviewGenerate });
      if (fixed !== result.draft[field]) result.draft = { ...result.draft, [field]: fixed };
    }
  }
  // 남의 부탁에 어떻게 할지 물었는데 첫머리에 권하는 말이 없으면 도구로 확인한 사실로 한 번 고쳐 쓴다.
  if (resolvedMode === "chat" && reviewGenerate && result.text && !result.draft && !result.ask && !result.confirmation) {
    result.text = await ensureRecommendation({
      answer: result.text,
      message: input.message,
      generate: reviewGenerate,
      evidence: (result.evidence || []).join("\n"),
    });
    // 일반 방법을 물었는데 대상만 되물었으면 일반 조언으로 한 번 고쳐 쓴다(#760).
    result.text = await ensureGeneralAdvice({ answer: result.text, message: input.message, generate: reviewGenerate });
    // 점검할 내용을 적어 주었는데 점검 없이 자료만 다시 달라고 했으면 적힌 내용으로 한 번 고쳐 쓴다(#790).
    result.text = await ensureGivenMaterialReview({ answer: result.text, message: input.message, generate: reviewGenerate });
  }
  // 사용자에게 나가는 글은 코드가 마지막으로 손본다: 틀린 요일, 도구 이름 같은 내부 말.
  const labels = toolLabelMap(runnable);
  if (result.draft) result.draft = polishDraft(result.draft, { now, labels });
  // 받는 사람에게 나가는 문서는 보낸 학교를 코드가 남긴다(검토가 빼먹거나 짧은 요청이라 건너뛴 경우).
  if (result.draft?.kind === "document" && typeof result.draft.content === "string") {
    const dated = withMeetingDate({ text: result.draft.content, title: result.draft.title, request: input.message, now });
    const named = withSelfName({
      text: dated,
      title: result.draft.title,
      request: input.message,
      name: ctx.user?.userName,
      student: skillGate?.actor?.student === true,
    });
    // 학교 이름은 화면 이름 그대로(#777: 영어 문서에 지어 적은 영문명·관리용 낱말 뺀 이름).
    const content = pinSchoolName(withSender({ text: named, title: result.draft.title, request: input.message, schoolName }), schoolName);
    const title = typeof result.draft.title === "string" ? pinSchoolName(result.draft.title, schoolName) : result.draft.title;
    if (content !== result.draft.content || title !== result.draft.title) result.draft = { ...result.draft, content, title };
  }
  // 카드가 이미 본문을 보여 주므로 말풍선이 본문을 다시 적었으면 지운다.
  const draftBody = result.draft?.content ?? result.draft?.description;
  if (result.text && typeof draftBody === "string") result.text = dropDraftEcho(result.text, draftBody);
  // 초안·확인 카드의 날짜가 주말이면 답에서 짚는다. 요일을 맞춘 뒤의 글로 본다.
  const weekend = weekendNote({
    message: input.message,
    answer: result.text,
    draft: result.draft,
    confirmation: result.confirmation,
    // 카드의 모든 쓰기가 주말 날짜를 셌으면 그 값을 쓴다. 하나라도 세지 않았으면 예전처럼 카드 글을 훑는다.
    ...(cardWeekendOf(writeTurn, result.confirmation)),
    now,
  });
  if (weekend) result.text = `${String(result.text || "").trim()}\n\n${weekend}`.trim();
  const assumedEnd = assumedEndNote({ message: input.message, answer: result.text, confirmation: result.confirmation });
  if (assumedEnd) result.text = `${String(result.text || "").trim()}\n\n${assumedEnd}`.trim();

  // "할 수 없다"고 답한 대화는 빠진 기능 후보로 남긴다(학원 소유자 Alter 감사 화면). 결과가 없을 때만 본다.
  // 내용을 건네며 일부만 확인할 수 없다고 짚은 답은 "일부만 답함"으로 따로 남긴다(#964).
  const outcome =
    resolvedMode === "chat" && !result.draft && !result.ask && !result.confirmation ? answerOutcome(result.text) : "answered";
  if (outcome !== "answered") {
    recordSkillAudit({
      academyId: ctx.academyId,
      userId: String(ctx.user?._id || ""),
      role: ctx.skillGate?.actor?.role || "",
      skillId: "agent",
      kind: "answer",
      decision: outcome === "cannot" ? "cannot" : "partial",
      reasonCode: outcome === "cannot" ? "capability_gap" : "partial_answer",
      query: String(input.message || "").slice(0, 500),
    });
  }

  if (typeof provider.onComplete === "function") provider.onComplete(tokenUsage);
  const reportedUsage = addUsage(tokenUsage, result.nestedUsage);

  const toolNames = (result.steps || [])
    .filter((step) => step?.status === "done" && step.name && step.name !== "_parse")
    .map((step) => String(step.name));
  const scheduleProposal = result.scheduleProposal || null;
  // 사용자가 "내가"라고 한 말을 답이 "제가"로 옮기면 사용자로 되돌린다.
  let text = result.text
    ? userAsSubject(dropGuideSourceLabel(polishAnswer(result.text, { now, labels, keep: result.verbatim }), input.message), {
        message: input.message,
        student: ctx.skillGate?.actor?.student === true,
      })
    : "확인한 내용이 없습니다.";
  // 붙여 넣은 글 속에 답하는 쪽에게 보내는 지시가 있으면, 따르지 않은 것을 답이 짚게 한다(짚지 않았을 때만).
  if (result.text && !result.ask && !result.confirmation) {
    text = notePastedInstruction({ answer: text, message: input.message, english: requestLanguage(input.message) === "en" });
  }
  return {
    text,
    links: result.links || [],
    images: result.images || [],
    proposals: scheduleProposal ? [scheduleProposal] : [],
    scheduleProposal,
    draft: result.draft || null,
    draftReview,
    confirmation: result.confirmation || null,
    ask: result.ask || null,
    toolNames,
    toolSteps: result.toolSteps,
    // 고리가 멈춘 까닭(core/loopStop.js). 측정 화면과 감사가 "왜 끝까지 못 갔는지"를 센다.
    stop: result.stop || null,
    tokenUsage: reportedUsage,
    usage: reportedUsage,
    trace: result.trace || [],
    memoryNote: memory,
  };
};
