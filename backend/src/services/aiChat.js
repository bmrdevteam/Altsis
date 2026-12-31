/**
 * AI Chat Service
 * @description AI 챗봇(Alter) 관련 비즈니스 로직
 */

import { AIChatSession, AIChatMessage } from "../models/index.js";
import {
  generateText,
  resolveProvider,
  resolveModel,
} from "./aiProvider.js";
import { withStudentNamesHidden } from "./studentNameScope.js";
import { FEATURE_PROFILES, AI_ERRORS } from "./aiPromptPolicy.js";
import { maskSensitiveText } from "./aiSafety.js";
import { logAIUsage } from "./aiUsage.js";
import { assertSeasonAiAccess } from "./aiSkills.js";
import { schoolPlace } from "./seasonAiAccess.js";
import { isSeasonScopedBoard } from "../utils/boardSeasonScope.js";
import { resolveBoardAiSeason } from "./boardAiSeason.js";
import { buildBoardAlterSystemPrompt } from "./aiAlterPublic.js";

/** 보드 Alter 세션만 (양식 aiChat form/fieldId/row 세션 제외) */
export const boardAlterSessionFilter = (boardId, studentId) => {
  const query = {
    board: boardId,
    form: { $exists: false },
  };
  if (studentId) query.student = studentId;
  return query;
};

export const getOrCreateSession = async (academyId, board, user) => {
  let session = await AIChatSession(academyId).findOne(
    boardAlterSessionFilter(board._id, user._id)
  );

  if (session) return session;

  session = await AIChatSession(academyId).create({
    board: board._id,
    student: user._id,
    studentId: user.userId,
    studentName: user.userName,
  });

  return session;
};

/**
 * 대화 이력을 기반으로 AI 프롬프트 구성
 */
export const buildAIChatContents = (board, messages) => {
  const systemInstruction = buildBoardAlterSystemPrompt(board);

  const chatMessages = messages.map((msg) => {
    const raw =
      msg.senderType === "teacher"
        ? `[교사 ${msg.senderName}] ${msg.content}`
        : msg.content;
    return {
      role: msg.senderType === "ai" ? "assistant" : "user",
      content: maskSensitiveText(raw).text,
    };
  });

  return { systemInstruction, messages: chatMessages };
};

/**
 * 보드 AI 채팅을 쓸 수 있는지. Alter 대화와 같은 검사 하나를 쓴다(학원·학교의 AI 켜짐, 역할별 허용, 학생 모드, 사용 한도).
 * 막히면 status가 있는 오류를 던진다.
 * @returns {Promise<{ academy: Object, season: Object|null, school: Object|null, registration: Object }>}
 */
export const openBoardAiChat = async (academyId, board, user, seasonId) => {
  const season = await resolveBoardAiSeason(academyId, board, user, seasonId);
  if (!season && (isSeasonScopedBoard(board) || !board?.school)) {
    throw Object.assign(new Error(AI_ERRORS.NOT_ENABLED_FOR_SEASON), {
      status: 403,
      code: AI_ERRORS.NOT_ENABLED_FOR_SEASON,
    });
  }
  // 정해진 학기가 없으면 학기 없이 학교를 쓰는 사람인지 본다(services/schoolRole.js).
  const place = season ? season._id : schoolPlace(board.school);
  return assertSeasonAiAccess(academyId, user, place, { allowStudent: true, allowSchool: "member" });
};

/** 채팅 화면에 AI 입력을 열지. 사용 한도만 찬 사람에게는 켜진 것으로 보인다(보내면 한도를 알린다). */
export const isBoardAiChatOn = async (academyId, board, user, seasonId) => {
  try {
    await openBoardAiChat(academyId, board, user, seasonId);
    return true;
  } catch (err) {
    if (!err.status) throw err;
    return err.code === AI_ERRORS.USAGE_LIMIT_EXCEEDED;
  }
};

/**
 * AI API 호출 (non-streaming)
 * @param {Object} academy openBoardAiChat이 돌려준 학원. 검사를 지나지 않으면 부를 수 없게 여기서 다시 읽지 않는다.
 */
export const callAI = async (academyId, academy, systemInstruction, messages, user) => {
  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  const profile = FEATURE_PROFILES.chat;

  try {
    const { text, tokenUsage } = await withStudentNamesHidden(academyId, () =>
      generateText({
        provider,
        apiKey: academy.aiApiKey,
        model: modelName,
        systemInstruction,
        messages,
        temperature: profile.temperature,
        maxTokens: profile.maxTokens,
      })
    );

    const safeText = maskSensitiveText(text || "").text;

    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: !!safeText.trim(),
      errorCode: safeText.trim() ? undefined : AI_ERRORS.EMPTY_RESPONSE,
      tokenUsage,
    });

    if (!safeText.trim()) {
      throw new Error(AI_ERRORS.EMPTY_RESPONSE);
    }

    return { text: safeText, tokenUsage };
  } catch (err) {
    if (
      err.message !== AI_ERRORS.EMPTY_RESPONSE &&
      err.message !== AI_ERRORS.NOT_AVAILABLE
    ) {
      logAIUsage(academyId, {
        user,
        provider,
        model: modelName,
        feature: profile.feature,
        success: false,
        errorCode:
          err.status === 404
            ? AI_ERRORS.MODEL_NOT_FOUND
            : err.status === 401 || err.status === 403
              ? AI_ERRORS.INVALID_API_KEY
              : AI_ERRORS.GENERATION_FAILED,
      });
    }
    throw err;
  }
};

/**
 * 보드의 admin/writer 유저 목록 추출
 */
export const getBoardTeacherUserIds = (board) => {
  const teacherUserIds = [];
  if (!board.altBoardRole) return teacherUserIds;

  const roleMap =
    board.altBoardRole instanceof Map
      ? board.altBoardRole
      : new Map(Object.entries(board.altBoardRole));

  for (const [userId, role] of roleMap) {
    if (role === "admin" || role === "writer") {
      teacherUserIds.push(userId);
    }
  }

  return teacherUserIds;
};
