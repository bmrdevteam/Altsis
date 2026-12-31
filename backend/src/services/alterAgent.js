/**
 * Alter agent skill. Provider resolution and usage logs stay here.
 * The loop itself is runAlterAgent.
 */

import { resolveModel, resolveProvider } from "./aiProvider.js";
import { AI_ERRORS, FEATURE_PROFILES, truncateText } from "./aiPromptPolicy.js";
import { maskSensitiveText } from "../alter/core/safety.js";
import { dataBlock } from "../alter/core/untrusted.js";
import { turnFilesData } from "./alterTurnFiles.js";
import { logAIUsage } from "./aiUsage.js";
import { mapProviderError } from "./aiDrafts/kernel/generation.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { runAlterAgent } from "../alter/agent/runAlterAgent.js";
import { isServerWriteTurn } from "../alter/core/stepResume.js";
import { loadAlterImageParts, scopeAlterAttachments } from "./alterAttachments.js";
import { AGENT_HISTORY_CHARS, AGENT_HISTORY_DRAFT_CHARS, AGENT_HISTORY_DRAFTS_TOTAL, AGENT_HISTORY_MESSAGES, AGENT_HISTORY_PASTE_CHARS } from "../alter/core/limits.js";
import { hasDocMark } from "../alter/core/draftEdit.js";
import { placeFields, schoolPlace } from "../alter/core/place.js";
import { readOpenDesign } from "../alter/tools/lib/openDesign.js";
import { openDocumentOf } from "../alter/tools/lib/openDocument.js";
import { noticeRefOf } from "../alter/tools/lib/noticeFacts.js";
import { schoolTimeZone } from "../utils/schoolTime.js";
import { withoutKeptRecords } from "../utils/archiveKeptFromAi.js";

const PAGE_SOURCE_CHARS = 2000;

/**
 * 화면 메모. 100건 테스트 R04에서 classTitle을 줘도 모든 수업을 점검했다.
 * 화면이 고른 수업은 따로 적고, 사용자가 다른 수업을 말하지 않으면 그 수업만 다루라고 붙인다.
 * 화면이 함께 보낸 글(sourceText)은 여기 넣지 않는다. 다른 사람이 쓴 글이 섞이므로 pageDataFromContext가 데이터 칸으로 만들고,
 * 시스템 프롬프트가 아니라 이번 말 앞 자료로 싣는다(alter/agent/turnData.js).
 */
export const pageNoteFromContext = (context = {}) => {
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  const pageType = text(context.pageType);
  const label = text(context.label);
  const classTitle = text(context.classTitle);
  const head = maskSensitiveText([pageType, label].filter(Boolean).join(" · ")).text.slice(0, 200);
  const lines = head ? [head] : [];
  if (classTitle) {
    lines.push(
      `화면의 수업: 「${maskSensitiveText(classTitle).text.slice(0, 100)}」. 사용자가 다른 수업이나 전체를 말하지 않으면 이 수업만 다루세요.`
    );
  }
  return lines.join("\n");
};

/** 화면이 함께 보낸 글(sourceText). 다른 사람이 쓴 글이 섞이므로 데이터 칸으로만 넘긴다(core/untrusted.js). */
export const pageDataFromContext = (context = {}) => {
  const source = typeof context.sourceText === "string" ? context.sourceText.trim() : "";
  if (!source) return "";
  return `화면에서 함께 보낸 글:\n${dataBlock("screen_text", maskSensitiveText(source).text.slice(0, PAGE_SOURCE_CHARS))}`;
};

/** 문서의 학교명·발신에 쓰도록 소속 학교 이름만 알린다(100자 이내, 민감정보 가림). */
export const schoolNoteFrom = (school) => {
  const name = typeof school?.schoolName === "string" ? school.schoolName.trim() : "";
  return name ? `소속 학교: ${maskSensitiveText(name).text.slice(0, 100)}` : "";
};

const resolveMode = ({ mode, allowScheduleTool, triggerEvents }) => {
  if (mode === "chat" || mode === "schedule" || mode === "event") return mode;
  if (Array.isArray(triggerEvents)) return "event";
  if (allowScheduleTool === false) return "schedule";
  return "chat";
};

/**
 * Masks the turn and resolves the provider. Runners pass the result to runAlterAgent.
 * @param {object} params
 */
export const prepareAlterAgentCall = ({
  loadImages = loadAlterImageParts,
  academyId,
  user,
  academy,
  season,
  school,
  registration,
  context: sent = {},
  message = "",
  history = [],
  guidelines = "",
  onEvent,
  allowScheduleTool = true,
  triggerEvents,
  scriptedPlan,
  generate: generateOverride,
  mode,
}) => {
  const context = withoutKeptRecords(sent, school);
  const profile = FEATURE_PROFILES.agent;
  const resolvedProvider = resolveProvider(academy?.aiProvider);
  const modelName = resolveModel(resolvedProvider, academy?.aiModel);

  const userQuestion = maskSensitiveText(String(message || "").trim()).text;
  if (!userQuestion) {
    const err = new Error("물어볼 내용을 입력해 주세요.");
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    throw err;
  }

  // 첨부 사진(이번 말에 없으면 바로 앞 말의 사진)을 읽어 모델에 함께 보낸다(#731). 이 학원 첨부 경로만.
  const turnImages = scopeAlterAttachments(
    (context.attachments || []).some((one) => one?.kind === "image") ? context.attachments : context.carriedImages,
    academyId
  ).filter((one) => one?.kind === "image" && one?.key);
  // 이 함수는 동기라 읽기는 약속으로 넘기고 runAlterAgent가 기다린다. 읽지 못한 사진은 빠진다.
  const carried = turnImages.length > 0 && turnImages.every((one) => one?.carried);
  const images = turnImages.length
    ? loadImages(turnImages)
        .then((parts) => parts.map((part) => ({ ...part, carried })))
        .catch(() => [])
    : [];

  const recent = [];
  const rows = (history || []).slice(-AGENT_HISTORY_MESSAGES);
  // 문서 초안(최근 것부터 합쳐 정한 길이까지)과 길게 붙여 넣은 사용자 말은 길게 둔다. 가장 최근 문서만 길게 두니
  // 「A형과 B형 정답표를 비교해 줘」에서 먼저 만든 A형의 뒤가 잘려 있는 기준을 없다고 했다(#2884).
  let lastPasteAt = -1;
  let draftRoom = AGENT_HISTORY_DRAFTS_TOTAL;
  const draftRows = new Set();
  rows.forEach((row, i) => {
    if (row?.role === "user" && String(row.content || "").length > AGENT_HISTORY_CHARS) lastPasteAt = i;
  });
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i]?.role !== "assistant" || !hasDocMark(rows[i]?.content)) continue;
    const size = Math.min(String(rows[i].content).length, AGENT_HISTORY_DRAFT_CHARS);
    if (size <= draftRoom) draftRows.add(i);
    draftRoom -= size;
  }
  rows.forEach((row, i) => {
    if (!row?.content) return;
    // 웹 앱 HTML은 기록이 아니라 서버가 대화에서 읽어 턴 자료로 싣는다(core/webApp.js).
    const limit = i === lastPasteAt ? AGENT_HISTORY_PASTE_CHARS : draftRows.has(i) ? AGENT_HISTORY_DRAFT_CHARS : AGENT_HISTORY_CHARS;
    recent.push({
      role: row.role === "assistant" ? "assistant" : "user",
      content: maskSensitiveText(String(row.content)).text.slice(0, limit),
    });
  });

  const resolvedMode = resolveMode({ mode, allowScheduleTool, triggerEvents });
  const { page, design } = readOpenDesign(context); // 편집 화면에 열린 문서의 디자인
  return {
    ctx: {
      academyId,
      user,
      academy,
      // 학교 시간대. 이 턴의 날짜 풀이·도구·프롬프트가 모두 이 값 하나를 쓴다(저장하지 않은 학원은 서울).
      timeZone: schoolTimeZone({ academy }),
      school,
      season,
      // 학기 없이 학교에서 여는 턴이면 seasonId는 비고 place에 학교가 있다(alter/core/place.js). 화면이 보낸 학기는 쓰지 않는다.
      ...placeFields(season || !school?._id ? String(season?._id || context.seasonId || "") : schoolPlace(school._id)),
      // 서버가 정한 대화 id(routes/alterTurnHandler). 카드·작업 사본이 대화에 묶인다(#1306).
      conversationId: /^[a-f0-9]{24}$/i.test(String(context.conversationId || "")) ? String(context.conversationId) : "",
      registration,
      isSchoolManager: isSchoolManager(user, school?._id),
      message: userQuestion,
      triggerEvents: Array.isArray(triggerEvents) ? triggerEvents : undefined,
      allowScheduleTool,
      scriptedDemo:
        String(academy?.aiApiKey || "").trim() === "scripted-local-dev" &&
        String(process.env.NODE_ENV || "").trim() !== "production",
      screen: {
        pageType: context.pageType,
        subject: context.subject,
        classTitle: context.classTitle,
        label: context.label,
        boardName: context.boardName,
        reviewSummary: context.reviewSummary,
      },
      pageContext: page,
      ...(design ? { docDesign: design } : {}),
      openDocument: openDocumentOf(context),
      notice: noticeRefOf(context.notice), // 누른 알림(턴 앞 사실은 agent/preload.js가 읽는다)
      ...(context.evalDeps ? { ...context.evalDeps.calendar, deps: context.evalDeps } : {}), // 측정의 가상 활동·일정(eval/live/worlds). 요청 본문의 같은 이름은 턴 처리기가 덮는다.
    },
    input: {
      message: userQuestion,
      history: recent,
      pageNote: [schoolNoteFrom(school), pageNoteFromContext(context)].filter(Boolean).join("\n"),
      // 첨부 파일은 서버가 다시 읽은 글을 싣는다(alterTurnFiles.js). 화면이 함께 보낸 글은 파일이 없을 때만.
      pageData: turnFilesData(context.turnFiles) || pageDataFromContext(context),
      files: context.turnFiles,
      guidelines: truncateText(guidelines || "", 4000),
      attachments: context.attachments,
      carriedAttachments: context.carriedAttachments,
      images,
      // 남은 단계를 이어 하는 턴(#866 2차). 서버가 만든 것만 받는다(화면이 보낸 context 값은 버린다).
      ...(isServerWriteTurn(context.resumeTurn) ? { writeTurn: context.resumeTurn } : {}),
    },
    mode: resolvedMode,
    onEvent,
    provider: {
      id: academy?.aiProvider,
      apiKey: academy?.aiApiKey,
      model: modelName,
      temperature: profile.temperature,
      maxTokens: profile.maxTokens,
      scriptedPlan,
      generate: typeof generateOverride === "function" ? generateOverride : undefined,
      onError(err, tokenUsage) {
        if (!err.code) err.code = mapProviderError(err);
        logAIUsage(academyId, {
          user,
          provider: resolvedProvider,
          model: modelName,
          feature: profile.feature,
          success: false,
          errorCode: err.code,
          tokenUsage,
        });
      },
      onComplete(tokenUsage) {
        logAIUsage(academyId, {
          user,
          provider: resolvedProvider,
          model: modelName,
          feature: profile.feature,
          success: true,
          tokenUsage,
        });
      },
    },
    limits: { maxTokens: profile.maxTokens },
  };
};

export const guardAlterAgent = async (run) => {
  try {
    return await run();
  } catch (err) {
    if (err?.code && err.status) throw err;
    if (!err.code) err.code = mapProviderError(err);
    throw err;
  }
};

/**
 * @param {object} params
 */
export const executeAgentSkill = (params) =>
  guardAlterAgent(async () => {
    const call = prepareAlterAgentCall(params);
    const result = await runAlterAgent(call);
    // 이 턴을 답한 모델 이름. 측정 기록이 어느 모델로 잰 것인지 남긴다.
    return result && typeof result === "object" ? { ...result, model: String(call.provider?.model || "") } : result;
  });
