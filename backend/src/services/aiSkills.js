/**
 * Alter AI Skill Router
 * @description 범용 Alter 대화 + 특화 Skill(강의계획서 초안·평가 초안 등)
 */

import { archivePrompt } from "./archiveDraftText.js";
import { labelLike } from "./draftLabels.js";
import { answeringGaps, askForNotes, calledName, currentTextLines, describeUnwrittenStudents, evaluationStyle, evaluationWritingRules, recordSample, saysAbout, tellsMore, withoutEvidenceTalk } from "./evaluationDraftText.js";
import { draftLeads } from "./evaluationDraftLeads.js";
import { wholeDraftFromBase } from "./formDraftApply.js";
import { baseCourseDraft, loadBaseCourse } from "./syllabusBaseCourse.js";
import { UNDECIDED_RULE, neighborBlock, undecidedFields, undecidedNote, wholeSummary } from "./syllabusChunks.js";
import { assumedNote, leavesItToMe, loadNewCourse, newCourseBlock, newCourseFields, newCourseValues, askedOpenFields, missedOpenFields, newCourseRefill } from "./syllabusNewCourse.js";
import {
  AiLibraryItem,
  Season,
  School,
  Registration,
  Syllabus,
  AltForm,
  AltSheetRow,
  Board,
} from "../models/index.js";
import { canManageForm } from "./altForms.js";
import { isCourseTeacher } from "./duty.js";
import { archiveTeacherPath } from "./archiveAuthority.js";
import { isKeptFromAi, keptFromAiText, withoutKeptRecords } from "../utils/archiveKeptFromAi.js";
import { withRecordItems } from "./schoolRecordItems.js";
import { examplesSection, loadOwnResponseExamples } from "./formResponseExamples.js";
import { generateText, resolveProvider, resolveModel } from "./aiProvider.js";
import { withStudentNamesHidden } from "./studentNameScope.js"; // 초안 스킬이 부르는 모델에게 학생 이름을 가린다
import {
  AI_ERRORS,
  PROMPT_LIMITS,
  FEATURE_PROFILES,
  normalizeGuidelines,
  normalizeExamples,
  normalizeUserInputs,
  extractSyllabusInputFields,
  extractSyllabusChoiceFields,
  pickSyllabusChoiceRequests,
  examplesFromSyllabusInfo,
  buildStyleRubricFromExamples,
  formatCurrentInfoForPrompt,
  parseSyllabusDraftJson,
  buildSyllabusDraftRetryPrompt,
  parseSyllabusReviewJson,
  buildReviewRetryPrompt,
  truncateText,
} from "./aiPromptPolicy.js";
import { maskSensitiveText } from "./aiSafety.js";
import { readActivityFieldType } from "./activityFieldType.js";
import { docResponsePromptBlock, promptCurrentResponses } from "./docResponseText.js";
import { assertGuidelinesTemplateAccess, assertSeasonAiAccess, entryOf, studentModeTurn } from "./aiEntry.js";
import { logAIUsage } from "./aiUsage.js";
import { loadCourseActivityEvidence } from "./courseActivityEvidence.js";
import {
  isStaffAuth,
  teacherExtraLearningQuery,
  TEACHER_CHAT_LEARNING_CAP,
} from "./aiLibraryAcl.js";
import {
  parseEvaluationCsv,
  buildEvaluationCsv,
  isEmptyEval,
} from "../utils/evaluationCsv.js";
import { isOwnerOrAnySchoolManager, isSchoolManager } from "../utils/schoolManager.js";
import { FORM_MEMBER_GROUPS, FORM_WRITER_GROUPS } from "../utils/formAccess.js";
import {
  isTeacherTextField,
  resolveFormEvaluation,
} from "../utils/evaluationForm.js";
import {
  FIELD_REQUIRED,
  PERMISSION_DENIED,
  __NOT_FOUND,
} from "../messages/index.js";
import {
  attachmentsToSourceText,
  buildMultimodalUserContent,
  scopeAlterAttachments,
  ALTER_HOWTO_EXAMPLE_PROMPTS,
  buildAlterChatSystemPrompt,
  detectAlterHowtoIntent,
  withAlterSafety,
  buildAlterChatPageContext,
  buildAlterChatPageData,
  answerWithGuides, chatGuideNote, chatNowNote, fitAnswer, retrieveAlterGuide, tellBlanks,
  buildAlterGuideLinks, ASK_FIRST_RULE, askFirstReply, asksFirst, asksNothing, firstRules, passesToAgent, readAskFirst, missingDocFacts, reworksDoc, reviewFindingsBlock, reviewTarget, syllabusRevision, topicAsk, topicAskRule, createNextAsk, fixStrayScript, writeLive, closeUnanswered, KNOWLEDGE_RULE, LETTER_VOICE,
} from "./aiAlterPublic.js";
import {
  isFormResponseWritableType,
  parseFormResponseDraftResponse,
} from "./formResponseDraft.js";
import { buildFormDraftDataCatalog } from "./formDraftCatalog.js";
import { loadSetting } from "./docSigns.js";
import {
  compactFormSnapshot,
  refineFormSnapshot,
  formDraftTypeRules,
  FORM_DRAFT_TYPE_LABELS,
  normalizeFormDraft,
  parseFormDraftResponse,
  formRepairRequest,
  formDraftProblems,
  describeFormRefine,
  syllabusCourseInfoNote,
  resolveFormDraftType,
  inferFormDraftType,
} from "./formDraft.js";
import { SHORT_CELL_HINT } from "./formDraftCells.js";
import { readFormSetup } from "./formDraftSetup.js";
import { activityDraftProblems, activityRepairRequest, QUIZ_CHECKS_RULE, quizAnswerNote, quizChecksNote, withQuizPoints } from "./activityDraftCheck.js";
import { fieldIdOf, getFieldRubricIds, gradePrompt, gradeSummary, readRow, settleDraft } from "./assessmentGradeText.js";
import { describePeopleForPrompt, isPeopleField, PEOPLE_TYPE_RULES, peopleOnlyFields, pickedSomeFields, settlePeopleDrafts } from "./formResponsePeople.js";
import { formalWritingRules, settleFormalDraft } from "./formalDraft.js";
import { describeRefineSlots, docResponseGapsNote, docResponseRefinePlan, keepCurrentSlotValues, readDocResponseSlotValues, unfilledDocResponseSlots } from "./docResponseRefine.js";
import {
  describeDocResponseSlotsForPrompt,
  isAcceptableMergedDocResponse,
  isBrokenDocResponseImageDump,
  looksLikeFullDocRewrite,
  mergeDocResponseTemplate,
  hasDocResponseMarkers,
  scrubDocResponseMarkers,
  pickDocResponseBase,
  parseDocResponseSlotFills,
  redactImagesForPrompt,
  resolveDocResponseSlots,
  sanitizeAiDocResponseFill,
} from "./formResponseSlots.js";
import {
  ensureChunksForItems,
  retrieveLibraryChunks,
} from "./aiLibraryChunks.js";
import {
  estimateWeekdayOccurrenceCount,
  getZonedParts,
  parseHhMm,
  zonedLocalToUtc,
} from "./weekdaySchedule.js";
import { logger } from "../log/logger.js";
import { DEFAULT_TIME_ZONE, schoolTimeZone } from "../utils/schoolTime.js";
/** Set from the route composition root so this file does not import the agent or search. */
let runRegisteredAgent = null;
let runRegisteredSearch = null;
let runRegisteredChatWeb = null;

export const registerAlterAgentRunner = (fn) => {
  runRegisteredAgent = typeof fn === "function" ? fn : null;
};

export const registerChatWeb = (fn) => {
  runRegisteredChatWeb = typeof fn === "function" ? fn : null;
};

export const registerAlterSearchRunner = (fn) => {
  runRegisteredSearch = typeof fn === "function" ? fn : null;
};

export { parseFormResponseDraftResponse } from "./formResponseDraft.js";
export { buildAlterChatPageContext, buildAlterChatPageData };

import {
  IMAGE_HINT,
  SKILL_CATALOG,
  SKILL_IDS,
  assertVisionIfNeeded,
  defaultSkillGuide,
  hasImageAttachments,
  hideStrangeContacts,
  listSkills,
  mapProviderError,
  mergeContextSourceText,
  mergeTokenUsage,
  resolveActivityGuidelines,
  resolveArchiveGuidelines,
  resolveAssessmentGradeGuidelines,
  resolveDocumentGuidelines,
  resolveDocumentReviewGuidelines,
  resolveDocumentReviewLearningRefs,
  resolveEvaluationGuidelines,
  resolveFormDraftGuidelines,
  resolveFormResponseGuidelines,
  resolveSkillId,
  resolveSkillPrepSettings,
  resolveSkillPromptPack,
  resolveSyllabusGuidelines,
  runEvaluationGeneration,
} from "./aiDrafts/kernel/index.js";
import { getDraftSkill, registerDraftSkill, runDraftSkill, toSkillTurnResult } from "./aiDrafts/registry.js";
import "./aiDrafts/skills/index.js";
import { keepDesign } from "./aiDrafts/skills/document/design.js";
import { nothingToEdit, readUpTo } from "./aiDrafts/skills/document/longEdit.js";
import { knownFacts, takeCheck, withCheck } from "./aiDrafts/skills/document/told.js";
import { readStyled, STYLED_SYSTEM, styledRule } from "./aiDrafts/skills/document/styled.js";
import { lostLines, RESTYLING } from "./aiDrafts/skills/document/restyle.js";
import { activityExemplarNote, draftShape, exemplarNote, linksForAnswer, proposalBodyNote, say, syllabusExemplarNote, wantedBasis } from "./aiAlterPublic.js";
import { activityShape, activityShapeGuide, LEARNING_ACTIVITY_TYPES, saidActivityShape } from "./activityShape.js";
import { ACTIVITY_LINK_RULE, describeActivityLinks, linkActivityFields } from "./activityLinks.js";
import { loadBoardMaterial, materialSection } from "./skillMaterials.js";
import { attachedFiles } from "./draftFiles.js";
import { loadSkillBasis } from "./skillBasis.js";
/** 커널로 옮긴 공개 이름. 기존 import 경로를 그대로 둔다(#874). */
export {
  SKILL_IDS,
  SKILL_CATALOG,
  listSkills,
  resolveSkillId,
  resolveSkillPromptPack,
  resolveSkillPrepSettings,
  mergeTokenUsage,
};

/**
 * 새 활동 초안의 충실도 기준. 예시 형식이 "짧은 설명"·빈 content였던 탓에 모델이 제목만 있는
 * 빈 양식을 만들었다(2026-12-10 사용 테스트: 「풍선 추진 종이 로켓 실험」이 장문형 칸 셋뿐).
 * 다만 설문·신청·퀴즈에 학습 목표·준비물을 억지로 넣지 않도록 활동 형태별로 기준을 나눈다.
 * 교사가 말한 구성·항목·분량이 언제나 먼저다. 학교 작성 지침이 있어도 빠지지 않게 프롬프트 본문에 둔다.
 */
const ACTIVITY_DRAFT_SYSTEM = `You are Alter, a school activity/form drafting assistant. Output only <<<JSON>>> / <<<END>>> with valid JSON for AltForm (fields, settings, rubrics). Prefer ordinary response fields for submitted answers. For assessment forms, define rubrics with keys and link fields via gradingMethod="rubric" and rubricKeys. Use \`\`\`html-app only for optional demos/games that do not need to be saved.`;

/** 요청 말로 활동 형태를 짐작한다. 모르면 null(일반 활동). */
export const inferActivityFormType = (request) => {
  const text = String(request || "");
  if (/(설문|조사(?![해하한])|만족도|의견\s*수렴)/.test(text)) return "survey"; // 「조사해서 쓰는 보고서」는 설문이 아니다
  if (/(신청|접수|참가\s*(자\s*)?모집|예약)/.test(text)) return "application";
  if (/(체크리스트|점검표|확인\s*목록)/.test(text)) return "checklist";
  if (/(퀴즈|쪽지\s*시험|문제\s*풀이|확인\s*문제|객관식)/.test(text)) return "quiz";
  if (/(평가|루브릭|수행\s*평가)/.test(text)) return "assessment";
  return null;
};

export const activityFullnessRules = (formType) => {
  const common = [
    "## 충실도 기준 (새 활동)",
    "- 교사가 구성·항목·분량을 말했으면 그대로 따르세요. 아래 기준보다 먼저입니다. 물을 것을 하나씩 말했으면 그 문항만 만들고, 말하지 않은 문항(참여 의향·만족도 등)을 더하지 마세요.",
    "- 교사가 고치지 않고 바로 쓸 수 있는 완성본을 만드세요. 제목만 있는 빈 칸 양식은 실패입니다.",
    "- 항목 라벨은 응답자가 무엇을 써야 하는지 알 수 있게 구체적으로 쓰세요. 선택형은 실제로 고를 만한 보기를 넣으세요.",
    `- 교사 요청에 없는 날짜·장소·수량 같은 사실은 지어내지 말고 ${activityExemplarNote(formType) && !["application", "consent"].includes(formType) ? "그 항목이나 줄을 두지 마세요" : '"(선생님이 채움)"으로 두세요'}.`,
    `- ${KNOWLEDGE_RULE}`,
  ];
  if (!LEARNING_ACTIVITY_TYPES.has(String(formType || "general"))) {
    return [
      ...common,
      "- 설문·신청·동의서·퀴즈·체크리스트는 간결한 양식입니다. 학습 목표·준비물·활동 순서 같은 수업 안내는 넣지 마세요.",
      ...(formType === "survey"
        ? [
            "- 설문 문항은 하나에 한 영역만 묻고, 같은 영역을 두 번 묻지 마세요. '전반 만족' 문항은 하나만 둡니다.",
            "- 대상에 맞는 영역을 고르게 다루세요(예: 학부모 만족도라면 수업·생활·소통·안전·시설 중에서). 척도형 문항은 모두 같은 보기를 쓰세요.",
          ]
        : []),
      "- 안내가 필요하면 description이나 짧은 content 한 칸(목적·대상·기한·유의 사항 중 해당하는 것)만 두고, 나머지는 목적에 필요한 항목만 만드세요.",
    ].join("\n");
  }
  return [
    ...common,
    '- 수업 활동이면 첫 필드를 type "content" 안내로 두고, 활동에 해당하는 것만 골라 마크다운으로 채우세요: 학습 목표, 준비물, 활동 순서(번호 단계), 안전·유의 사항(실험·실습일 때), 제출 방법. 해당하지 않는 소제목은 빼세요.',
    "- 생각을 돕는 단서·예시나 표가 필요하면 docResponse 응답 템플릿(소제목·표·빈칸)에 넣으세요. 측정·관찰 기록은 docResponse 표로 만드세요.",
    "- 탐구·실험 활동은 예상 → 관찰·측정 → 결과 설명 → 적용·성찰 흐름을 갖추세요. 그 밖의 활동은 목적에 맞는 흐름으로, 응답 항목 수는 목적에 필요한 만큼만 두세요.",
  ].join("\n");
};

export { assertGuidelinesTemplateAccess, assertSeasonAiAccess, studentModeTurn };

/**
 * 모범 계획서 → 스타일 기준
 */
export const resolveStyleRubric = async (
  academyId,
  userId,
  seasonId,
  context,
  fields,
  promptPack
) => {
  const fieldNames = (fields || []).map((f) =>
    typeof f === "string" ? f : f.name
  );
  let examples = {};
  let sourceLabel = "";
  const schoolId = promptPack?.schoolId || null;

  if (context?.exampleSyllabusId) {
    const exampleSyllabus = await Syllabus(academyId)
      .findById(context.exampleSyllabusId)
      .select("classTitle user season school info")
      .lean();
    const sameSeason =
      exampleSyllabus && String(exampleSyllabus.season) === String(seasonId);
    const sameSchool =
      schoolId &&
      exampleSyllabus &&
      String(exampleSyllabus.school) === String(schoolId);
    const isOwner =
      exampleSyllabus && String(exampleSyllabus.user) === String(userId);
    if (exampleSyllabus && (sameSeason || sameSchool || isOwner)) {
      examples = examplesFromSyllabusInfo(exampleSyllabus.info, fields);
      if (Object.keys(examples).length > 0) {
        sourceLabel = `${isOwner ? "내 계획서" : "모범 계획서"} 「${
          exampleSyllabus.classTitle || "제목 없음"
        }」`;
      }
    }
  }

  if (Object.keys(examples).length === 0) {
    const configuredIds = Array.isArray(promptPack?.exampleSyllabusIds)
      ? promptPack.exampleSyllabusIds
          .map((id) => String(id || "").trim())
          .filter(Boolean)
      : [];
    const merged = {};
    const labels = [];
    for (const id of configuredIds.slice(0, 2)) {
      const exampleSyllabus = await Syllabus(academyId)
        .findById(id)
        .select("classTitle season school info")
        .lean();
      if (!exampleSyllabus) continue;
      const ok = schoolId
        ? String(exampleSyllabus.school) === String(schoolId)
        : String(exampleSyllabus.season) === String(seasonId);
      if (!ok) continue;
      const part = examplesFromSyllabusInfo(exampleSyllabus.info, fields);
      Object.assign(merged, part);
      labels.push(exampleSyllabus.classTitle || "제목 없음");
    }
    if (Object.keys(merged).length > 0) {
      examples = merged;
      sourceLabel =
        labels.length === 1
          ? `모범 계획서 「${labels[0]}」`
          : `모범 계획서 ${labels.map((t) => `「${t}」`).join(" ")}`;
    }
  }

  if (Object.keys(examples).length === 0) {
    examples = normalizeExamples(promptPack?.examples || {}, fieldNames);
    if (Object.keys(examples).length > 0) {
      sourceLabel = "AI 설정 모범 문장";
    }
  }

  return {
    rubric: buildStyleRubricFromExamples(examples),
    sourceLabel,
  };
};

export const buildSyllabusDraftPrompt = (context, promptPack, focusFields) => {
  const fieldNames = (focusFields || []).map((f) =>
    typeof f === "string" ? f : f.name
  );
  const currentInfo = context.currentInfo || {};
  const sourceText = truncateText(
    String(context.sourceText || context.userBrief || "").trim(),
    PROMPT_LIMITS.SYLLABUS_DRAFT_SOURCE_CHARS
  );
  const includeSummary = context?.writesSummary !== false;

  let prompt = `당신은 한국 학교 강의계획서 작성 전문가입니다.
교사가 제공한 정보·자료·작성 지침·교과/수업명을 바탕으로, 지정된 항목의 초안을 작성하세요.
작성 대상 항목은 비어 있지 않은 value로 채우세요. 자료가 짧아도 교과·수업명·지침에 맞게 합리적인 초안을 구성합니다.
${UNDECIDED_RULE}
사실이 아닌 고유명사(실제 학교·도서·인물명)나 다른 수업의 내용을 끌어오지 마세요. 불확실한 세부 정보는 일반적인 표현으로 충분합니다.
응답은 반드시 하나의 JSON 객체만, 마크다운·코드펜스·설명 문구 없이 출력하세요.

## 작성 지침
${normalizeGuidelines(
  promptPack?.guidelines ||
    "구체성, 학습목표와 활동 연결, 평가 정합성을 중심으로 작성하세요."
)}

## 현재 수업
`;
  if (context.subject?.length) {
    prompt += `- 교과목: ${context.subject.join(" > ")}\n`;
  }
  if (context.classTitle) {
    prompt += `- 수업명: ${context.classTitle}\n`;
  }
  // 양식의 주차 칸 수. 본문은 6주 과정이라 쓰고 주차 칸은 8개를 채웠다(#907).
  if (Number(context.weekCount) > 0) {
    prompt += `- 주차 칸: ${context.weekCount}개(1~${context.weekCount}주차). 수업 기간·차시를 말하는 칸도 이 주차 수에 맞추세요.\n`;
  }

  prompt += `
## 선생님이 말한 것과 붙인 글
${sourceText || "(텍스트 자료 없음 — 수업명·교과와 지침만으로 전 항목을 합리적으로 작성)"}

## 이미 채워진 항목 (참고, 그대로 복사하지 말고 일관되게 작성)
${formatCurrentInfoForPrompt(currentInfo, focusFields) || "(없음)"}
${context.revisionBlock || syllabusExemplarNote()}${context.neighborBlock || ""}
## 작성 대상 항목 (undecided가 아니면 모두 items에 포함, field 이름은 정확히 동일, value는 비우지 말 것)
${[...(context.openNames || []), ...fieldNames].map((name) => `- ${JSON.stringify(name)}`).join("\n")}

${context.newCourseBlock || ""}
## 요청
위 대상 항목${context.newCourseBlock ? "과 수업 개설 칸" : ""}을 빠짐없이 items에 넣고 JSON만 출력하세요.
평가 비율(%)은 요청·자료에 있으면 그대로 쓰세요. 평가 요소 하나를 다른 것으로 바꿔 달라고 했으면 그 몫을 바꾼 요소가 이어받습니다. 없으면 글 칸에는 요소와 기준만 쓰고, 비율을 쓰지 않았다는 말은 value가 아니라 summary에 쓰세요.
각 value는 해당 필드에 바로 붙여넣을 수 있는 공손한 문어체 초안이며, 빈 문자열은 사용하지 마세요.
주차별·차시 항목이 있으면 순서에 맞는 학습 흐름으로 서로 다르게 작성하세요.
{
  ${
    includeSummary
      ? `"summary": "선생님에게 바로 하는 말 1~2문장. 받은 내용은 「말씀하신 비율」처럼 부르고, 없는 것은 「비율은 말씀이 없어 비워 두었습니다」처럼 씀(다른 항목은 따로 쓰므로, 목록에 없는 항목을 반영하지 않았다고 쓰지 않음)",`
      : `"summary": "",`
  }
  "items": [
    { "field": "위 목록의 항목명", "value": "초안 본문" }
  ],
  "undecided": []
}
`;

  return prompt;
};

export const mergeSyllabusDraftChunks = (chunks, fieldNames = []) => {
  const byField = new Map();
  let summary = "";

  for (const chunk of chunks) {
    if (!chunk) continue;
    if (!summary && chunk.summary) summary = chunk.summary;
    for (const item of chunk.items || []) {
      if (!item?.field) continue;
      const prev = byField.get(item.field);
      if (!prev || (!prev.value && item.value)) {
        byField.set(item.field, {
          field: item.field,
          value: String(item.value || "").trim(),
        });
      }
    }
  }

  const items =
    fieldNames.length > 0
      ? fieldNames.map((field) => byField.get(field) || { field, value: "" })
      : [...byField.values()];

  return {
    summary: summary || "제공하신 자료를 바탕으로 강의계획서 초안을 작성했습니다.",
    items,
  };
};

const draftFieldChunk = async ({
  provider,
  apiKey,
  modelName,
  profile,
  prompt,
  fieldNames,
  attachments = [],
  askRule = "",
}) => {
  const userContent = await buildMultimodalUserContent(
    `${prompt}\n\n${IMAGE_HINT}${askRule}`,
    attachments
  );
  const read = (text) => hideStrangeContacts(parseSyllabusDraftJson(text, fieldNames), prompt);
  let fullText = "";
  let tokenUsage = null;

  const syllabusSystem = withAlterSafety(
    "You are Alter, a school syllabus drafting assistant. Output a single valid JSON object only."
  );
  const result = await generateText({
    provider,
    apiKey,
    model: modelName,
    systemInstruction: syllabusSystem,
    messages: [{ role: "user", content: userContent }],
    temperature: profile.temperature,
    maxTokens: profile.maxTokens,
  });
  fullText = result.text || "";
  tokenUsage = result.tokenUsage;

  try {
    if (!fullText.trim()) {
      const err = new Error(AI_ERRORS.EMPTY_RESPONSE);
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    if (askRule && readAskFirst(fullText)) return { draft: null, asked: fullText, tokenUsage };
    return {
      draft: read(fullText),
      tokenUsage,
    };
  } catch (_) {
    const retryPrompt = buildSyllabusDraftRetryPrompt(fieldNames);
    const retryResult = await generateText({
      provider,
      apiKey,
      model: modelName,
      systemInstruction: syllabusSystem,
      messages: [
        { role: "user", content: userContent },
        ...(fullText.trim()
          ? [
              { role: "assistant", content: fullText },
              { role: "user", content: retryPrompt },
            ]
          : [{ role: "user", content: retryPrompt }]),
      ],
      temperature: 0.25,
      maxTokens: profile.maxTokens,
    });
    fullText = retryResult.text || "";
    tokenUsage = mergeTokenUsage(tokenUsage, retryResult.tokenUsage);
    return {
      draft: read(fullText),
      tokenUsage,
    };
  }
};

/**
 * syllabus-draft Skill 실행
 * @param {Object} params
 * @param {(event: string, data: any) => void} [params.onEvent]
 */
export const executeSyllabusDraftSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  context,
  message,
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.syllabusDraft;
  const emit = typeof onEvent === "function" ? onEvent : () => {};

  emit("step", { message: "작성 자료 확인 중..." });

  let fields = extractSyllabusInputFields(context?.formSyllabus);
  const weekCount = syllabusWeekCount(fields);
  // 고르는 칸(등급기준·가치분야 등)은 글 초안이 아니라 선택지 하나다. 코드가 말에서 읽어 선택지로 맞춘다(#732).
  // 말이 고르는 칸만 가리키면 글 초안 모델을 부르지 않는다(다른 칸을 새로 쓰지 않게).
  const choice = pickSyllabusChoiceRequests(context?.formSyllabus, message);
  const squashed = String(message || "").replace(/\s+/g, "");
  const namesTextField =
    /초안|\d+\s*주\s*차|주차/.test(String(message || "")) ||
    fields.some((f) => String(f.name || "").replace(/\s+/g, "").length >= 2 && squashed.includes(String(f.name).replace(/\s+/g, "")));
  if ((choice.items.length || choice.problems.length) && !namesTextField) {
    if (!choice.items.length) {
      const err = new Error(`고를 수 있는 값이 아닙니다. ${choice.problems.join(" ")}`);
      err.code = AI_ERRORS.GENERATION_FAILED;
      err.status = 400;
      throw err;
    }
    emit("step", { message: "고르는 칸 값을 맞추는 중..." });
    const choiceDraft = {
      kind: "syllabus",
      summary: `고르는 칸 ${choice.items.length}개: ${choice.items.map((it) => `${it.field} → ${it.value}`).join(", ")}${
        choice.problems.length ? ` (못 맞춘 것: ${choice.problems.join(" ")})` : ""
      }`,
      items: choice.items,
    };
    const choiceProvider = resolveProvider(academy?.aiProvider);
    return {
      draft: choiceDraft,
      text: formatSyllabusDraftAsChatText(choiceDraft, { fromServer: Boolean(context?.fromServer) }),
      provider: choiceProvider,
      modelName: resolveModel(choiceProvider, academy?.aiModel),
      tokenUsage: null,
      skill: SKILL_IDS.SYLLABUS_DRAFT,
    };
  }
  if (fields.length === 0) {
    const err = new Error("작성할 강의계획서 입력 항목이 없습니다.");
    err.code = AI_ERRORS.NEEDS_INPUT;
    err.status = 400;
    throw err;
  }
  // 이 대화의 앞 초안을 고치는 말이면 말한 칸만 쓰고 나머지는 앞 글을 남긴다(#2953).
  const revision = syllabusRevision({ fields, prior: context?.priorItems, screen: context?.currentInfo, message });
  if (revision) fields = revision.fields;

  const sourceText = mergeContextSourceText(
    context,
    message,
    PROMPT_LIMITS.SYLLABUS_DRAFT_SOURCE_CHARS
  );

  if (!sourceText && !hasImageAttachments(context)) {
    const err = new Error(
      "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  const allFieldNames = fields.map((f) => f.name);
  const chunkSize = context?.aiTaskHandoff ? Math.max(fields.length, 1) : PROMPT_LIMITS.SYLLABUS_DRAFT_CHUNK_FIELDS || 8; // 바깥 AI(AI 작업 요청)에는 한 번에
  const fieldChunks = [];
  for (let i = 0; i < fields.length; i += chunkSize) {
    fieldChunks.push(fields.slice(i, i + chunkSize));
  }

  const promptPack = await resolveSkillPromptPack(
    academyId,
    school,
    season,
    SKILL_IDS.SYLLABUS_DRAFT,
    []
  );
  const selectedGuidelines = await resolveSyllabusGuidelines(
    academyId,
    school,
    season,
    context
  );
  const draftPromptPack = {
    ...promptPack,
    guidelines: selectedGuidelines || promptPack.guidelines || "",
  };

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);

  const draftChunks = [];
  let tokenUsage = null;
  // 새 수업이라 화면 수업명이 비었으면 요청에 따옴표로 준 수업명을 쓴다(#907).
  const requestedTitle = String(context?.classTitle || "").trim() ? "" : requestedClassTitle(message);
  // 「창의융합 프로젝트처럼」: 기준 수업의 개설 칸·고르는 칸을 베끼고 글 칸은 참고 글로만 건넨다(#907).
  const base = context?.fromServer
    ? null
    : await loadBaseCourse({ academyId, schoolId: school?._id, seasonId: season?._id, message }).catch((err) => {
        logger.warn(`syllabus base course: ${err?.message || err}`);
        return null;
      });
  const baseRef = baseCourseDraft({ base, formSyllabus: context?.formSyllabus }).reference;
  // 수업 개설 화면이면 개설에 필요한 칸(수업명·교과·시간·정원·고르는 칸)도 첫 호출에서 함께 받는다.
  const newCourse = await loadNewCourse({ academyId, user, season, context: context || {}, choices: choice.items }).catch((err) => {
    logger.warn(`syllabus new course: ${err?.message || err}`);
    return null;
  });
  const openFields = newCourseFields(newCourse, allFieldNames);
  const draftContext = {
    ...(context || {}),
    sourceText: [sourceText, baseRef, await loadSkillBasis({ skill: SKILL_IDS.SYLLABUS_DRAFT, academyId, academy, user, season, school, context })].filter(Boolean).join("\n\n"),
    ...(requestedTitle ? { classTitle: requestedTitle } : {}),
    weekCount,
    revisionBlock: revision?.block || "",
  };
  const attachments = Array.isArray(context?.attachments)
    ? context.attachments
    : [];

  // 수업명·자료·이미 쓴 칸·기준 수업이 하나도 없을 때만 무엇에 관한 수업인지 먼저 묻는다(에이전트가 부른 턴은 에이전트가 묻는다).
  const known = [context?.sourceText, draftContext.classTitle, baseRef, revision?.block, ...Object.values(context?.currentInfo || {})].filter((one) => typeof one === "string").join("").trim();
  const askTurn = { hasTopic: Boolean(newCourse) && leavesItToMe(message), what: "수업", writeMode: context?.fromServer ? "refine" : "create", sourceText: known, attachments };
  for (let i = 0; i < fieldChunks.length; i++) {
    const chunkFields = fieldChunks[i];
    const chunkNames = chunkFields.map((f) => f.name);
    emit("step", {
      message:
        fieldChunks.length > 1
          ? say("think.draftChunks", { done: i + 1, total: fieldChunks.length }).text
          : "AI가 강의계획서 초안을 작성하고 있습니다...",
    });

    const writesSummary = fieldChunks.length === 1; // 나눠 쓰면 묶음마다 제 칸만 말한다. 요약은 코드가 쓴다(wholeSummary)
    const prompt = buildSyllabusDraftPrompt(
      { ...draftContext, writesSummary, newCourseBlock: i === 0 ? newCourseBlock(newCourse, openFields) : "", openNames: i === 0 ? askedOpenFields(openFields) : [], neighborBlock: neighborBlock({ written: draftChunks.flatMap((one) => one?.items || []), later: revision ? [] : allFieldNames.slice((i + 1) * chunkSize) }) },
      draftPromptPack,
      chunkFields
    );

    try {
      const { draft: chunkDraft, asked, tokenUsage: chunkUsage } =
        await draftFieldChunk({ provider, apiKey: academy.aiApiKey, modelName, profile, prompt, fieldNames: i === 0 ? [...chunkNames, ...openFields] : chunkNames, attachments, askRule: i === 0 ? topicAskRule(context, askTurn) : "" });
      tokenUsage = mergeTokenUsage(tokenUsage, chunkUsage);
      if (asked) return topicAsk(context, askTurn, { record: () => logAIUsage(academyId, { user, provider, model: modelName, feature: profile.feature, success: true, tokenUsage }), text: asked, skill: SKILL_IDS.SYLLABUS_DRAFT, provider, modelName, tokenUsage });
      if (!writesSummary) chunkDraft.summary = "";
      draftChunks.push(chunkDraft);
      if (i === 0 && missedOpenFields(newCourse, openFields, chunkDraft.items).length) {
        const again = await draftFieldChunk({ provider, apiKey: academy.aiApiKey, modelName, profile, prompt: newCourseRefill(newCourse, openFields, chunkDraft.items, sourceText), fieldNames: openFields }).catch((err) => {
          logger.warn(`syllabus new course refill: ${err?.message || err}`);
          return null;
        });
        tokenUsage = mergeTokenUsage(tokenUsage, again?.tokenUsage);
        const got = new Map((again?.draft?.items || []).filter((one) => one.value).map((one) => [one.field, one]));
        chunkDraft.items = chunkDraft.items.map((one) => (one.value ? one : got.get(one.field) || one));
      }
    } catch (chunkErr) {
      if (i === 0) throw chunkErr;
      emit("step", {
        message: say("think.fieldsSkipped", { done: i + 1, total: fieldChunks.length }).text,
      });
      draftChunks.push({
        summary: "",
        items: chunkNames.map((field) => ({ field, value: "" })),
      });
    }
  }

  let merged = mergeSyllabusDraftChunks(draftChunks, allFieldNames);

  // 빈 항목이 남으면 한 번 더 채워 전 항목 초안을 맞춘다
  const leftToTeacher = undecidedFields(draftChunks, merged.items);
  const emptyAfterFirst = merged.items
    .filter((it) => !String(it.value || "").trim() && !leftToTeacher.includes(it.field))
    .map((it) => it.field);
  if (emptyAfterFirst.length > 0 && emptyAfterFirst.length < allFieldNames.length) {
    const emptyFields = fields.filter((f) => emptyAfterFirst.includes(f.name));
    const refillChunks = [];
    for (let i = 0; i < emptyFields.length; i += chunkSize) {
      refillChunks.push(emptyFields.slice(i, i + chunkSize));
    }
    emit("step", {
      message: say("think.fillingEmpty", { n: emptyAfterFirst.length }).text,
    });
    const filledAsCurrent = {};
    for (const item of merged.items) {
      if (item?.field && item.value) filledAsCurrent[item.field] = item.value;
    }
    for (let i = 0; i < refillChunks.length; i++) {
      const chunkFields = refillChunks[i];
      const chunkNames = chunkFields.map((f) => f.name);
      try {
        const prompt = buildSyllabusDraftPrompt(
          {
            ...draftContext,
            writesSummary: false,
            currentInfo: {
              ...(draftContext.currentInfo || {}),
              ...filledAsCurrent,
            },
          },
          draftPromptPack,
          chunkFields
        );
        const { draft: chunkDraft, tokenUsage: chunkUsage } =
          await draftFieldChunk({
            provider,
            apiKey: academy.aiApiKey,
            modelName,
            profile,
            prompt,
            fieldNames: chunkNames,
            attachments,
          });
        draftChunks.push(chunkDraft);
        tokenUsage = mergeTokenUsage(tokenUsage, chunkUsage);
      } catch (err) {
        logger.warn(
          `syllabus draft refill chunk ${i + 1}/${refillChunks.length}: ${
            err?.message || err
          }`
        );
        emit("step", {
          message: say("think.emptySkipped", { done: i + 1, total: refillChunks.length }).text,
        });
      }
    }
    merged = mergeSyllabusDraftChunks(draftChunks, allFieldNames);
  }

  merged = { summary: merged.summary, items: merged.items.map((item) => ({ field: item.field, value: item.value || "" })) };

  const filled = merged.items.filter((it) => it.value).length;
  if (filled === 0) {
    const err = new Error(
      "초안을 만들지 못했습니다. 수업 정보나 자료를 더 자세히 입력해 주세요."
    );
    err.code = AI_ERRORS.GENERATION_FAILED;
    err.status = 400;
    throw err;
  }

  logAIUsage(academyId, {
    user,
    provider,
    model: modelName,
    feature: profile.feature,
    success: true,
    tokenUsage,
  });

  if (revision) merged = revision.apply(merged, fieldChunks.length);
  const opened = newCourseValues(newCourse, draftChunks[0]?.items, message);
  if (!revision && fieldChunks.length > 1) merged.summary = wholeSummary(draftContext.classTitle || opened.values.수업명, merged.items);
  const items = [...merged.items, ...choice.items, ...opened.items];
  const basics = syllabusDraftBasics({ requestedTitle, base, formSyllabus: context?.formSyllabus, items });
  items.push(...basics.choices);
  basics.values = { ...opened.values, ...basics.values };
  const draft = {
    kind: "syllabus",
    summary: [merged.summary, choice.problems.length ? `(고르는 칸 못 맞춘 것: ${choice.problems.join(" ")})` : "", undecidedNote(undecidedFields(draftChunks, merged.items)), assumedNote(opened.assumed)].filter(Boolean).join(" "),
    items,
    ...(opened.time.length ? { courseTime: opened.time } : {}),
    // 초안이 채우지 않는 칸. 카드가 「14/14항목」이라며 기본 칸이 빈 것을 숨겼다(#907).
    ...(Object.keys(basics.values).length ? { basics: basics.values } : {}),
    ...(base ? { baseCourse: base.classTitle } : {}),
    leftOut: syllabusDraftLeftOut({ formSyllabus: context?.formSyllabus, items, basics: basics.values }),
  };

  return {
    draft,
    text: formatSyllabusDraftAsChatText(draft, { fromServer: Boolean(context?.fromServer) }),
    provider,
    modelName,
    tokenUsage,
    skill: SKILL_IDS.SYLLABUS_DRAFT,
  };
};

/** 강의계획서 양식 밖의 수업 개설 칸. 초안 스킬은 이 칸을 채우지 않는다(수업 개설 화면의 입력). */
export const SYLLABUS_BASIC_FIELDS = Object.freeze(["수업명", "교과", "학점", "시간", "강의실", "수강정원"]);

const REQUESTED_TITLE_RE = /['‘"“「『]([^'’"”」』\n]{2,60})['’"”」』]\s*(?:이?라는\s*)?(?:수업|강좌|과목)/;

/** 요청에 따옴표로 준 수업명: 「'[그록 시험] AI 탐구' 수업 개설 초안」 → [그록 시험] AI 탐구. 없으면 "". */
export const requestedClassTitle = (message = "") => REQUESTED_TITLE_RE.exec(String(message || ""))?.[1]?.trim() || "";

/** 양식의 주차 칸 수(「1주차 학습내용」 같은 칸). */
export const syllabusWeekCount = (fields = []) =>
  (fields || []).filter((f) => /^\s*\d+\s*주\s*차/.test(String(f?.name || ""))).length;

/** 수업 개설 칸에 넣을 값(요청한 수업명, 기준 수업의 교과·수강정원)과 기준 수업에서 베낀 고르는 칸. */
export const syllabusDraftBasics = ({ requestedTitle = "", base = null, formSyllabus, items = [] } = {}) => {
  const values = requestedTitle ? { 수업명: requestedTitle } : {};
  const choices = [];
  for (const it of baseCourseDraft({ base, formSyllabus, items }).items) {
    if (SYLLABUS_BASIC_FIELDS.includes(it.field)) values[it.field] = it.value;
    else choices.push(it);
  }
  return { values, choices };
};

/** 초안이 채우지 않는 칸: 채우지 않은 개설 칸, 값이 없는 고르는 칸. */
export const syllabusDraftLeftOut = ({ formSyllabus, items = [], basics = {} } = {}) => {
  const filled = new Set((items || []).filter((it) => String(it?.value || "").trim()).map((it) => it.field));
  const choices = extractSyllabusChoiceFields(formSyllabus)
    .map((f) => f.name)
    .filter((name) => name && !filled.has(name));
  return { basics: SYLLABUS_BASIC_FIELDS.filter((name) => !basics?.[name]), choices };
};

export const formatSyllabusDraftAsChatText = (draft, { fromServer = false } = {}) => {
  if (!draft) return "초안을 만들지 못했습니다.";
  const items = draft.items || [];
  const filled = items.filter((it) => it.value).length;
  const left = draft.leftOut || null;
  const total = items.length + (left?.choices?.length || 0);
  const lines = [
    `**【강의계획서 초안 · ${filled}/${total}칸】**`,
    "",
    draft.summary || "",
  ];
  const basics = Object.entries(draft.basics || {});
  if (basics.length) {
    lines.push("", `수업 개설 칸에 넣을 값${draft.baseCourse ? `(기준 수업 「${draft.baseCourse}」)` : ""}: ${basics.map(([k, v]) => `${k} ${v}`).join(", ")}`);
  }
  if (left && (left.basics?.length || left.choices?.length)) {
    lines.push("", "이 초안이 채우지 않은 칸:");
    if (left.basics?.length) {
      const note = draft.baseCourse ? " 시간·강의실은 기준 수업과 겹치므로 베끼지 않았고, 학점은 시간 수로 정해집니다." : "";
      lines.push(`- 수업 개설 칸(${left.basics.join("·")}): 수업 개설 화면에서 직접 입력합니다.${note}`);
    }
    if (left.choices?.length) {
      lines.push(`- 고르는 칸(${left.choices.join("·")}): 칸마다 무엇으로 고를지 말해 주면 맞춥니다.`);
    }
  }
  // 화면 밖 초안은 반영할 화면이 없다. 저장 안내는 dispatch 저장 단계(syllabusDraftSave)가 붙인다.
  if (!fromServer) {
    lines.push("", "아래 미리보기를 확인한 뒤 「넣기」를 누르면 학습 계획서에 채워집니다.");
  }
  return lines.join("\n");
};

/** @deprecated 점검 스킬 제거 — 초안 스킬로 위임 */
export const executeSyllabusReviewSkill = async (params) => {
  const result = await executeSyllabusDraftSkill(params);
  return {
    review: null,
    draft: result.draft,
    text: result.text,
    provider: result.provider,
    modelName: result.modelName,
    tokenUsage: result.tokenUsage,
    skill: SKILL_IDS.SYLLABUS_DRAFT,
  };
};

const REVIEW_LEVEL_LABEL = {
  good: "충족",
  fair: "보통",
  needs_work: "보완 필요",
  empty: "미작성",
};

export const formatReviewAsChatText = (review) => {
  if (review?.items?.[0]?.value != null) {
    return formatSyllabusDraftAsChatText(review);
  }
  if (!review || typeof review !== "object") {
    return "문서 점검 결과가 없습니다.";
  }
  const overall =
    REVIEW_LEVEL_LABEL[review.overallLevel] || review.overallLevel || "";
  const lines = [
    overall ? `종합: ${overall}` : "",
    review.summary ? String(review.summary).trim() : "",
  ].filter(Boolean);
  const items = Array.isArray(review.items) ? review.items : [];
  for (const item of items.slice(0, 12)) {
    if (!item?.field) continue;
    const level = REVIEW_LEVEL_LABEL[item.level] || item.level || "";
    const comment = String(item.comment || "").trim();
    lines.push(
      `- ${item.field}${level ? ` (${level})` : ""}${
        comment ? `: ${comment}` : ""
      }`
    );
    const quote = String(item.quote || "").trim();
    if (quote) lines.push(`  원문: ${quote}`);
    const before = String(item.exampleBefore || "").trim();
    const after = String(item.exampleAfter || "").trim();
    if (before || after) {
      if (before) lines.push(`  변경 전: ${before}`);
      if (after) lines.push(`  변경 후: ${after}`);
    } else {
      const suggestion = String(item.suggestion || "").trim();
      if (suggestion) lines.push(`  제안: ${suggestion}`);
    }
  }
  if (items.length > 12) {
    lines.push(`…외 ${items.length - 12}개 항목`);
  }
  return lines.join("\n") || "문서 점검을 완료했습니다.";
};

/**
 * howto 모드용 스킬·예시 블록 (catalog + 예시 맵).
 * @param {string[]} [suggestedSkills]
 * @returns {{ availableSkillsText: string, examplePromptsText: string }}
 */
export const buildHowtoCoachBlocks = (suggestedSkills) => {
  const ids = Array.isArray(suggestedSkills)
    ? suggestedSkills.map((id) => resolveSkillId(id))
    : [];
  const unique = [...new Set(ids.length ? ids : [SKILL_IDS.CHAT])];

  const skillLines = unique.map((id) => {
    const meta = SKILL_CATALOG[id] || SKILL_CATALOG[SKILL_IDS.CHAT];
    return `- ${meta.name}: ${meta.description}`;
  });
  const availableSkillsText = `## 이 화면에서 쓸 수 있는 스킬\n${skillLines.join(
    "\n"
  )}`;

  const exampleLines = [];
  for (const id of unique) {
    const meta = SKILL_CATALOG[id] || SKILL_CATALOG[SKILL_IDS.CHAT];
    const prompts = ALTER_HOWTO_EXAMPLE_PROMPTS[id] || [];
    for (const p of prompts.slice(0, 2)) {
      exampleLines.push(`- [${meta.name}] ${p}`);
    }
  }
  const examplePromptsText = exampleLines.length
    ? `## 복붙용 예시\n${exampleLines.join("\n")}`
    : "";

  return { availableSkillsText, examplePromptsText };
};

const buildAlterChatSystem = (
  promptPack,
  context,
  boardTitle,
  message = "",
  guideReferences = [],
  audience = "student",
  guideNote = ""
) => {
  const howtoMode = detectAlterHowtoIntent(message);
  const coach = howtoMode
    ? buildHowtoCoachBlocks(context?.suggestedSkills)
    : { availableSkillsText: "", examplePromptsText: "" };
  return buildAlterChatSystemPrompt({
    boardTitle,
    pageContext: context,
    chatSnapshot: context?.chatSnapshot,
    guidelines: promptPack?.guidelines || "",
    references: promptPack?.references || [],
    howtoMode,
    availableSkillsText: coach.availableSkillsText,
    examplePromptsText: coach.examplePromptsText,
    guideReferences,
    audience,
    guideNote,
  });
};

/** 평가 초안 레코드 구분자 (탭보다 모델이 안정적으로 출력) */
const EVAL_DRAFT_SEP = "|||";

/** 참고/초안 텍스트를 한 줄로 정리 (탭·줄바꿈 제거) */
const flattenEvalText = (text) =>
  String(text || "")
    .replace(/[\t\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * 근거가 없다고 스스로 말하는 문장은 초안이 아니다.
 * 표에 들어가면 학생 기록에 "확인하기 어렵다"가 남는다.
 */
const NO_EVIDENCE_RE =
  /(자료|기록|정보|근거|내용)(만으로는|가|이|은|는)?\s*(따로\s*)?(부족|없|충분하지\s*않|확인되지|남아\s*있지\s*않)|확인하기\s*어렵|파악하기\s*어렵|판단하기\s*어렵|평가하기\s*어렵|작성하기\s*어렵/;
export const admitsNoEvidence = (text) =>
  NO_EVIDENCE_RE.test(String(text || "").replace(/\s+/g, " "));

/** 건너뛴 학생을 교사에게 알리는 한 문장 (이름 5명까지, 나머지는 수로) */
export const describeSkippedStudents = (rows, contextLabels = [], { activities = 0 } = {}) => {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) return "";
  const names = list
    .map((r) => String(r?.studentName || "").trim() || String(r?.studentId || ""))
    .filter(Boolean);
  const shown = names.slice(0, 5).join(", ");
  const rest = names.length > 5 ? ` 외 ${names.length - 5}명` : "";
  // 수업 활동 결과도 근거로 읽었으면, 그 활동을 하나도 내지 않았다는 것까지 말한다.
  if (activities > 0) {
    const where = contextLabels.length
      ? `참고할 기록(${contextLabels.join(", ")})이 비어 있고 이 수업 보드 활동에도 점수·코멘트·서술 답이 남은 결과가 없어`
      : "이 수업 보드 활동에 점수·코멘트·서술 답이 남은 결과가 없어";
    return `${shown}${rest} 학생은 ${where} 초안을 쓰지 않고 비워 두었습니다.`;
  }
  const where = contextLabels.length
    ? `참고할 기록(${contextLabels.join(", ")})`
    : "참고할 기록";
  return `${shown}${rest} 학생은 ${where}이 비어 있거나 근거가 모자라 초안을 쓰지 않고 비워 두었습니다.`;
};

const normalizeDraftValue = (text) => {
  let value = String(text || "")
    .replace(/\\n/gi, " ")
    .replace(/\\t/gi, " ")
    .replace(/[\t\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // 전체를 감싼 따옴표만 제거 (내용 중간의 '알고있음' 등은 유지)
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
};

/** 줄 앞 목록 표시(-, *, •, 1.)와 표의 양끝 세로줄을 떼어 낸다. */
const stripDraftLinePrefix = (line) =>
  String(line || "")
    .replace(/^\s*(?:[-*•]\s+|\d{1,3}[.)]\s+)/, "")
    .replace(/^\|(?!\|)\s*/, "")
    .replace(/\s*(?<!\|)\|$/, "");

/**
 * 레코드 시작 줄인지 판별 (validIds/validLabels와 일치할 때만)
 * 우선순위: ||| → 탭 → " | "
 * 학생 ID는 괄호·따옴표·「ID:」를 떼고, 라벨은 띄어쓰기를 빼고 맞춘다(2026-12-12 이슈 #793:
 * 저가 모델이 라벨 띄어쓰기를 바꿔 쓰면 묶음 전체를 못 읽고 「AI 응답 형식이 올바르지 않습니다」로 끝났다).
 */
const matchDraftRecordStart = (line, validIds, validLabels) => {
  const cleanId = (text) =>
    String(text || "")
      .trim()
      .replace(/^(?:학생\s*)?id\s*[:：=]\s*/i, "")
      .replace(/^[\s"'「『[(<]+|[\s"'」』\])>]+$/g, "");
  const body = stripDraftLinePrefix(line);
  const attempts = [
    {
      parts: body.split(EVAL_DRAFT_SEP),
      joinRest: (rest) => rest.join(EVAL_DRAFT_SEP),
    },
    {
      parts: body.split("\t"),
      joinRest: (rest) => rest.join(" "),
    },
    {
      parts: body.split(/\s*\|\s*/),
      joinRest: (rest) => rest.join(" "),
    },
  ];
  for (const attempt of attempts) {
    if (attempt.parts.length < 3) continue;
    const studentId = cleanId(attempt.parts[0]);
    const label = labelLike(attempt.parts[1], validLabels);
    if (!validIds.has(studentId) || !label) continue;
    return {
      studentId,
      label,
      value: normalizeDraftValue(attempt.joinRest(attempt.parts.slice(2))),
    };
  }
  return null;
};

/**
 * 줄 단위 초안 응답 파싱
 * 형식: 학생ID|||항목라벨|||초안내용 (탭/" | "도 허용), 마지막 줄 END
 * - 내용에 줄바꿈이 섞여도 이어붙임
 * - END 없이 잘리면 마지막 미완성 레코드만 버림
 * recognized: 알아본 레코드 줄 수(값이 빈 줄 포함). 0이면 형식을 못 읽은 것이다.
 */
export const parseEvaluationDraftResponse = (text, { validIds, validLabels }) => {
  const raw = String(text || "")
    .replace(/```[a-z]*\r?\n?/gi, "")
    .replace(/```/g, "");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const hasEndMark = /^END\.?$/i.test(lines[lines.length - 1] || "");
  const dataLines = hasEndMark ? lines.slice(0, -1) : lines;

  const entries = [];
  let current = null;
  let recognized = 0;
  let unread = 0;

  for (const line of dataLines) {
    if (line === "END") continue;
    const start = matchDraftRecordStart(line, validIds, validLabels);
    if (start) {
      recognized += 1;
      if (current?.value) entries.push(current);
      current = start;
      continue;
    }
    // 구분자가 둘 이상인 줄은 못 알아봤어도 다른 레코드다. 앞 학생의 글에 붙이지 않는다.
    if (line.split(EVAL_DRAFT_SEP).length > 2) {
      if (current?.value) entries.push(current);
      current = null;
      unread += 1;
      continue;
    }
    // 레코드 시작이 아니면 직전 초안의 이어지는 문장으로 취급
    if (current) {
      current.value = normalizeDraftValue(`${current.value} ${line}`);
    }
  }
  if (current?.value) entries.push(current);

  // END 없이 끊긴 응답이면 마지막 레코드는 불완전할 수 있어 제외
  if (!hasEndMark && entries.length > 1) entries.pop();
  else if (!hasEndMark && entries.length === 1) {
    const only = entries[0].value || "";
    if (only.length < 12 || /[,….\s]$/.test(only)) {
      // 너무 짧거나 문장 중간에 끊긴 형태로 보이면 버림
      if (only.length < 40) entries.pop();
    }
  }

  const byStudent = new Map();
  for (const { studentId, label, value } of entries) {
    if (!value) continue;
    if (!byStudent.has(studentId)) byStudent.set(studentId, {});
    const values = byStudent.get(studentId);
    if (values[label] == null) values[label] = value;
  }
  return {
    rows: [...byStudent.entries()].map(([studentId, values]) => ({
      studentId,
      values,
    })),
    recognized,
    ...(unread ? { unread } : {}),
  };
};

export const parseEvaluationDraftLines = (text, opts) =>
  parseEvaluationDraftResponse(text, opts).rows;

/** 형식이 어긋난 묶음을 다시 부를 때 붙이는 말: 무엇을 어떻게 적어야 하는지 그 묶음 값으로 보여 준다. */
const draftRetryNote = (chunkRows, targetLabels) => {
  const id = chunkRows[0]?.studentId || "학생ID";
  const label = targetLabels[0] || "항목";
  return [
    "앞 응답에 정해진 형식이 아니라서 읽지 못한 줄이 있습니다. 설명·표·마크다운 없이 데이터 줄만 다시 출력하세요.",
    `한 줄 형식: 학생ID${EVAL_DRAFT_SEP}항목라벨${EVAL_DRAFT_SEP}초안내용 (예: ${id}${EVAL_DRAFT_SEP}${label}${EVAL_DRAFT_SEP}…)`,
    `학생ID는 이 중에서 그대로: ${chunkRows.map((r) => r.studentId).join(", ")}`,
    `항목라벨은 이 중에서 글자 그대로: ${targetLabels.join(", ")}`,
    `근거가 모자란 칸은 학생ID${EVAL_DRAFT_SEP}항목라벨${EVAL_DRAFT_SEP}근거 없음 으로 적으세요.`,
    "마지막 줄에 END만 출력하세요.",
  ].join("\n");
};

/**
 * 한 묶음 생성 → 읽기. 못 알아본 줄이 있으면(형식이 어긋남) 무엇이 틀렸는지 적어 한 번만 다시 부른다.
 * 한 묶음이 어긋났다고 묶음 전체를, 나아가 초안 전체를 버리지 않게 한다(#793).
 */
export const generateDraftChunk = async ({ generate, messages, parseOpts, chunkLabel, emit, retryNote }) => {
  const first = await generate(messages, "");
  const parsed = parseEvaluationDraftResponse(first.text || "", parseOpts);
  if ((parsed.recognized > 0 && !parsed.unread) || !String(first.text || "").trim()) {
    return { ...parsed, tokenUsage: first.tokenUsage };
  }
  logger.warn(
    `draft chunk unreadable (${chunkLabel}): ${maskSensitiveText(String(first.text || "").slice(0, 200)).text.replace(/\s+/g, " ")}`
  );
  say("think.chunkRetry", { n: Number.parseInt(chunkLabel, 10) || 0 }); emit("step", { message: `${chunkLabel} 응답 형식이 어긋나 한 번 다시 씁니다.` }); // 줄이 틀과 같은 글자면 종류가 붙는다
  const second = await generate(
    [
      ...messages,
      { role: "assistant", content: String(first.text || "").slice(0, 1500) },
      { role: "user", content: retryNote },
    ],
    " (다시 쓰기)"
  );
  const again = parseEvaluationDraftResponse(second.text || "", parseOpts);
  const known = new Set(parsed.rows.map((row) => row.studentId)); // 처음에 읽은 학생의 글은 그대로 둔다
  return {
    rows: [...parsed.rows, ...again.rows.filter((row) => !known.has(row.studentId))],
    recognized: parsed.recognized + again.recognized,
    tokenUsage: mergeTokenUsage(first.tokenUsage, second.tokenUsage),
  };
};

const resolveEvaluationFieldMeta = (formEvaluation, label) =>
  (formEvaluation || []).find((f) => f && f.label === label) || null;

/**
 * 요청 글이 「이 학생만」이라고 이름을 들어 좁혔으면 그 학생들. 아니면 빈 배열.
 * 평가 초안 패널은 처음에 학생 8명을 골라 두는데, 입력칸에 「홍길동03만」이라고 적어도 8명분을 썼다(#794).
 * 이름이 나오고 「만·다른 학생은·나머지는」처럼 좁히는 말이 있을 때만 좁힌다. 이름만 나오면 참고 말로 둔다.
 * 「홍길동1」이 「홍길동17」 안에 걸리지 않게, 더 긴 이름과 겹치는 짧은 이름은 버린다.
 */
export const namedStudentsOnly = (message, rows) => {
  const text = String(message || "");
  if (!text.trim() || !Array.isArray(rows)) return [];
  const narrows = /만(?=\s|$|[.,!?)」]|\s*(?:초안|써|작성|해|채워|부탁))|다른\s*학생|나머지\s*학생|\bonly\b/i;
  if (!narrows.test(text)) return [];
  const spans = [];
  for (const row of rows) {
    const name = calledName(row);
    if (name.length < 2) continue;
    let at = text.indexOf(name);
    while (at >= 0) {
      const next = text[at + name.length] || "";
      if (!/[0-9A-Za-z]/.test(next)) spans.push({ row, from: at, to: at + name.length });
      at = text.indexOf(name, at + 1);
    }
  }
  const kept = spans.filter(
    (one) => !spans.some((other) => other !== one && other.to - other.from > one.to - one.from && other.from <= one.from && other.to >= one.to)
  );
  return [...new Set(kept.map((one) => one.row))];
};

/**
 * evaluation-draft Skill 실행
 */
export const executeEvaluationDraftSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  registration,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.evaluationDraft;
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  const maxStudents = PROMPT_LIMITS.EVAL_DRAFT_MAX_STUDENTS || 30;

  emit("step", { message: "평가 권한 확인 중..." });

  const syllabusId = String(context.syllabusId || "").trim();
  if (!syllabusId) {
    const err = new Error(FIELD_REQUIRED("syllabusId"));
    err.status = 400;
    err.code = FIELD_REQUIRED("syllabusId");
    throw err;
  }

  // evalDeps는 측정이 서버 안에서만 넣는 가상 자료다. 함수로만 받아 요청 본문(JSON)으로는 넣을 수 없다.
  const syllabus = (await context.evalDeps?.draftSyllabus?.({ season, user })) || (await Syllabus(academyId).findById(syllabusId).lean());
  if (!syllabus) {
    const err = new Error(__NOT_FOUND("syllabus"));
    err.status = 404;
    err.code = __NOT_FOUND("syllabus");
    throw err;
  }
  if (String(syllabus.season) !== String(season._id)) {
    const err = new Error(PERMISSION_DENIED);
    err.status = 403;
    err.code = PERMISSION_DENIED;
    throw err;
  }

  const isMentor = isCourseTeacher(user, syllabus);
  const isManager = isSchoolManager(user, syllabus.school || season.school);
  if (!registration?.permissionEvaluationV2 && !isManager) {
    const err = new Error(PERMISSION_DENIED);
    err.status = 403;
    err.code = PERMISSION_DENIED;
    throw err;
  }
  if (!isMentor && !isManager) {
    const err = new Error(PERMISSION_DENIED);
    err.status = 403;
    err.code = PERMISSION_DENIED;
    throw err;
  }

  const fromContext =
    Array.isArray(context.formEvaluation) && context.formEvaluation.length > 0
      ? context.formEvaluation
      : null;
  const formEvaluation =
    fromContext ||
    resolveFormEvaluation(registration.formEvaluation, season.formEvaluation);

  const teacherEditable = formEvaluation.filter((f) =>
    isTeacherTextField(f)
  );
  const isFreeText = (label) => !["select", "input-number"].includes(teacherEditableByLabel.get(label)?.type);
  const teacherEditableByLabel = new Map(
    teacherEditable.map((f) => [f.label, f])
  );

  let targetLabels = Array.isArray(context.targetLabels)
    ? context.targetLabels.map((l) => String(l || "").trim()).filter(Boolean)
    : [];
  if (targetLabels.length === 0) {
    targetLabels = teacherEditable
      .filter((f) => f.type === "input")
      .map((f) => f.label);
  }

  targetLabels = targetLabels.filter((label) => {
    const meta = teacherEditableByLabel.get(label);
    return !!meta;
  });

  if (targetLabels.length === 0) {
    const err = new Error("초안을 작성할 평가 항목이 없습니다.");
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  // 작성 대상 필드도 기존 값이 있으면 참고로 사용 가능
  const contextLabels = (
    Array.isArray(context.contextLabels) ? context.contextLabels : []
  )
    .map((l) => String(l || "").trim())
    .filter((label) => {
      if (!label) return false;
      return (
        teacherEditableByLabel.has(label) ||
        formEvaluation.some((f) => f?.label === label)
      );
    });

  const fillEmptyOnly = context.fillEmptyOnly !== false;
  const allowedLabels = new Set([
    ...teacherEditable.map((f) => f.label),
    ...formEvaluation.map((f) => f.label).filter(Boolean),
  ]);

  emit("step", { message: "평가 데이터 확인 중..." });

  const { rows: parsedRows } = parseEvaluationCsv(
    context.csv || "",
    allowedLabels
  );
  if (parsedRows.length === 0) {
    const err = new Error("평가 CSV에서 학생 행을 찾지 못했습니다.");
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  const studentIdFilter = Array.isArray(context.studentIds)
    ? new Set(
        context.studentIds.map((id) => String(id || "").trim()).filter(Boolean)
      )
    : null;

  let workRows = parsedRows;
  // 요청 글이 이름을 들어 「이 학생만」이라고 했으면 패널 선택보다 그 말을 따른다(#794).
  const namedOnly = namedStudentsOnly(message, parsedRows);
  let namedNote = "";
  if (namedOnly.length > 0) {
    workRows = namedOnly;
    const names = namedOnly.map((r) => r.studentName).join(", ");
    const picked = studentIdFilter?.size || 0;
    const same = picked === namedOnly.length && namedOnly.every((r) => studentIdFilter.has(r.studentId));
    namedNote = same
      ? ""
      : `요청에 적은 ${names} 학생만 대상으로 했습니다${picked ? `(패널에서 고른 ${picked}명 대신)` : ""}.`;
    if (namedNote) say(picked ? "think.namedOnlyPicked" : "think.namedOnly", { names, ...(picked ? { picked } : {}) }); // 줄이 틀과 같은 글자면 종류가 붙는다
    if (namedNote) emit("step", { message: namedNote });
  } else if (studentIdFilter && studentIdFilter.size > 0) {
    workRows = workRows.filter((r) => studentIdFilter.has(r.studentId));
  }

  if (fillEmptyOnly) {
    workRows = workRows.filter((r) =>
      targetLabels.some((label) => isEmptyEval(r.evaluation?.[label]))
    );
  }

  workRows = workRows.slice(0, maxStudents);

  // 그 수업 보드에서 학생이 실제로 낸 활동 결과(퀴즈 점수·평가 점수·교사 코멘트·서술 답)를 근거로 읽는다.
  // 평가 표의 다른 칸만 보면, 교사가 옮겨 적지 않은 활동은 초안에 닿지 않았다(services/courseActivityEvidence.js).
  let activity = { byStudent: new Map(), activities: 0 };
  const readsResults = wantedBasis(SKILL_IDS.EVALUATION_DRAFT, context.basis).includes("results");
  if (readsResults) emit("step", { message: "수업 활동 결과 확인 중..." });
  try {
    if (readsResults) activity = await loadCourseActivityEvidence({
      academyId,
      syllabusId: String(syllabus._id),
      studentIds: workRows.map((r) => r.studentId),
    });
  } catch (error) {
    // 활동 근거를 못 읽어도 평가 표 근거로는 초안을 만든다. 근거 관문은 아래에서 그대로 건다.
    logger.warn(`evaluation draft: activity evidence failed: ${error?.message || error}`);
  }
  const hasActivity = (r) => activity.byStudent.has(r.studentId);

  // 근거 관문: 근거(참고 칸, 이 수업 활동 결과)가 하나도 없는 학생은 초안을 쓰지 않고 건너뛴다.
  // 근거 없이 쓴 세특은 "자료만으로는 확인하기 어렵다" 같은 빈말이 되거나 지어낸 내용이 된다.
  // 참고 칸도 활동도 없는 수업이면 관문을 걸지 않는다(교사 요청만으로 쓰는 예전 동작).
  const evidenceLabels = [
    ...contextLabels,
    ...(fillEmptyOnly ? [] : targetLabels),
  ];
  const skippedRows = [];
  const leadsFor = async (rows, said) => [said, await draftLeads({ rows, title: context.classTitle || syllabus.classTitle, academyId, syllabusId: syllabus._id, seasonId: season._id, schoolId: syllabus.school || season.school, userId: user._id, schoolWide: isManager, labels: targetLabels })].filter(Boolean).join("\n\n");
  const files = attachedFiles(context, { use: "record", modelName: resolveModel(resolveProvider(academy.aiProvider), academy.aiModel) });
  const told = files.given || tellsMore(message, targetLabels); // 「모두 텃밭을 가꿨어」처럼 부탁에 내용이 있으면 쓸 것이 있는지 모델이 본다(없으면 「근거 없음」)
  if (contextLabels.length > 0 || activity.activities > 0) {
    const withEvidence = [];
    for (const r of workRows) {
      if (told || hasActivity(r) || saysAbout(message, r) || evidenceLabels.some((label) => !isEmptyEval(r.evaluation?.[label]))) {
        withEvidence.push(r);
      } else {
        skippedRows.push(r);
      }
    }
    if (withEvidence.length === 0 && skippedRows.length > 0) {
      // 어디를 채우는지와 누가 비었는지를 말한다. 말하지 않으면 Alter가 근거 자리를 지어냈고, 선생님이 평가 표를 다시 열어 찾아야 했다(2026-12-12).
      const err = Object.assign(new Error(await leadsFor(skippedRows, askForNotes(skippedRows, contextLabels))), { needsNotes: true });
      err.status = 400;
      err.code = AI_ERRORS.GENERATION_FAILED;
      throw err;
    }
    workRows = withEvidence;
  }
  if (workRows.length === 0) {
    const err = new Error(
      fillEmptyOnly
        ? "채울 빈 칸이 있는 학생이 없습니다."
        : "초안을 작성할 학생이 없습니다."
    );
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  const classTitle =
    context.classTitle || syllabus.classTitle || "수업";
  const guidelines = await resolveEvaluationGuidelines(
    academyId,
    school,
    season,
    context
  );

  const schemaLines = targetLabels.map((label) => {
    const meta = resolveEvaluationFieldMeta(formEvaluation, label);
    const type = meta?.type || "input";
    if (type === "select") {
      const opts = (meta.options || []).join(" | ");
      return `- ${label} (select, 옵션: ${opts || "없음"})`;
    }
    if (type === "input-number") {
      return `- ${label} (number)`;
    }
    return `- ${label} (text)`;
  });

  const userHint = truncateText(
    String(message || "").trim(),
    PROMPT_LIMITS.EVAL_DRAFT_USER_HINT_CHARS ||
      PROMPT_LIMITS.USER_GOAL_CHARS ||
      1800
  );

  // 학생별 수업 활동 기록. 코드가 센 사실 줄이므로 숫자를 다시 계산하지 않게 그대로 넘긴다.
  const activityBlock = (row) => {
    const lines = activity.byStudent.get(row.studentId) || [];
    if (!lines.length) return []; // 없다고 적어 주면 그 말을 학생 글에 옮겨 적는다
    return [
      `수업 활동 기록(이 수업 보드에서 학생이 실제로 낸 결과. 사실 근거로만 쓰고 점수를 나열하지 말 것):\n${lines
        .map((line) => `  - ${truncateText(flattenEvalText(line), 260)}`)
        .join("\n")}`,
    ];
  };

  const buildStudentBlocks = (rows) =>
    rows.map((row, idx) => {
      const contextParts = contextLabels
        .map((label) => {
          // 줄바꿈·탭을 미리 제거해 모델이 구조를 흉내 내지 않게 함
          const val = truncateText(
            flattenEvalText(row.evaluation?.[label] || ""),
            PROMPT_LIMITS.EVAL_DRAFT_CONTEXT_CHARS
          );
          return val ? `  - ${label}: ${val}` : null;
        })
        .filter(Boolean);
      const emptyTargets = targetLabels.filter((label) =>
        fillEmptyOnly ? isEmptyEval(row.evaluation?.[label]) : true
      );
      return [
        `### 학생 ${idx + 1}`,
        `- ID: ${row.studentId}`,
        `- 이름: ${row.studentName || ""}`,
        `- 학년: ${row.studentGrade || ""}`,
        contextParts.length
          ? `참고 평가(사실·성장 포인트 종합용. 문장을 그대로 복사하지 말 것):\n${contextParts.join(
              "\n"
            )}`
          : "참고 평가: (없음)",
        ...(rewriteMode ? currentTextLines(row, targetLabels.filter(isFreeText)) : []),
        ...activityBlock(row),
        fillEmptyOnly
          ? `작성할 항목(비어 있는 칸만): ${
              emptyTargets.join(", ") || "(없음)"
            }`
          : `작성할 항목(참고를 종합해 교사 시점으로 새로 쓸 칸): ${
              emptyTargets.join(", ") || "(없음)"
            }`,
      ].join("\n");
    });

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  const systemInstruction = `You are Alter, an evaluation drafting assistant. Synthesize reference evaluations into a NEW teacher-voice draft. Never copy reference sentences verbatim. Output only data lines: studentId${EVAL_DRAFT_SEP}label${EVAL_DRAFT_SEP}draft, then END.`;

  // 한 묶음의 칸 수(학생 × 작성 항목)를 제한해 응답 잘림을 방지
  const cellBudget = Math.max(1, PROMPT_LIMITS.EVAL_DRAFT_CHUNK_CELLS || 12);
  const chunkSize = Math.min(
    Math.max(1, PROMPT_LIMITS.EVAL_DRAFT_CHUNK_SIZE || 10),
    Math.max(3, Math.floor(cellBudget / Math.max(1, targetLabels.length)))
  );
  const chunks = [];
  for (let i = 0; i < workRows.length; i += chunkSize) {
    chunks.push(workRows.slice(i, i + chunkSize));
  }

  const rewriteMode = !fillEmptyOnly;
  const style = evaluationStyle(parsedRows, targetLabels);
  const taskRules = rewriteMode
    ? `역할: 참고 평가(자기평가·기존 멘토평가 등)를 종합해 작성 항목을 교사 시점으로 새로 작성합니다.
- 참고 문장을 그대로 복사·붙여넣기·약간만 바꿔 쓰지 마세요. 반드시 새 문장으로 재작성하세요.
- 자기평가의 1인칭("나는~")을 교사 평가 문체로 바꾸세요.
- 「지금 쓰인 글」은 교사가 본 사실입니다. 그 사실을 하나도 빠뜨리지 말고 다른 근거와 합쳐 새 문장으로 쓰세요.
- 사실·성장 포인트·관찰 가능한 행동만 남기고 중복은 줄이세요.
- 수업 활동 기록이 있으면 그 활동에서 드러난 사실(무엇을 했고 어떻게 해냈는지)을 근거로 쓰세요. 기록에 없는 활동·점수·행동은 지어내지 마세요.
- 지정된 학생·작성 항목만 출력하세요.`
    : `역할: 참고 평가를 바탕으로 비어 있는 작성 항목만 교사 시점으로 초안을 씁니다.
- 참고 문장을 그대로 복사하지 말고 새 문장으로 작성하세요.
- 자기평가의 1인칭을 교사 평가 문체로 바꾸세요.
- 이미 값이 있는 작성 칸은 출력하지 마세요.
- 수업 활동 기록이 있으면 그 활동에서 드러난 사실(무엇을 했고 어떻게 해냈는지)을 근거로 쓰세요. 기록에 없는 활동·점수·행동은 지어내지 마세요.
- 지정된 학생·작성 항목만 출력하세요.`;

  // 공통 컨텍스트는 앞부분에 고정 배치 (provider 프롬프트 캐시 활용)
  const sharedPrompt = `당신은 학교 수업 평가 작성 보조입니다. 교사가 검토·수정할 초안만 작성합니다.

${taskRules}
${evaluationWritingRules(style)}

## 수업
${classTitle}

## 작성 지침
${guidelines}

${recordSample("course")}

## 작성할 항목 스키마
${schemaLines.join("\n")}

## 교사 요청
${
  userHint ||
  (rewriteMode
    ? "참고 평가를 종합해 교사 시점 초안을 새로 작성해 주세요."
    : "빈 칸에 간결한 초안을 작성해 주세요.")
}${files.section}

## 출력 형식 (필수)
- 한 줄에 한 칸씩: 학생ID${EVAL_DRAFT_SEP}항목라벨${EVAL_DRAFT_SEP}초안내용
- 예시: 1253${EVAL_DRAFT_SEP}멘토평가${EVAL_DRAFT_SEP}${style.sample}
- 구분자 ${EVAL_DRAFT_SEP} 는 정확히 세 개의 세로줄(|)입니다. 내용 안에는 ${EVAL_DRAFT_SEP}·탭·줄바꿈을 넣지 마세요.
- 따옴표(' ")는 써도 되지만 초안 전체를 따옴표로 감싸지 마세요.
- 각 내용은 4문장 안에서 간결하게, 반드시 한 줄로 작성하세요. 주차별·목록형으로 줄을 나누지 마세요.
- 설명·마크다운·머리글·JSON 없이 데이터 줄만 출력하세요.
- 모든 칸을 출력한 뒤 마지막 줄에 END 만 출력하세요.`;

  const validLabels = new Set(targetLabels);
  let tokenUsage = null;
  const aiParsedRows = [];
  const chunkErrors = [];
  let doneStudents = 0;

  emit("step", {
    message: say("think.evalDrafting", { n: workRows.length, chunks: chunks.length }).text,
  });

  const runChunk = async (idx) => {
    const chunkRows = chunks[idx];
    const validIds = new Set(chunkRows.map((r) => r.studentId));
    const prompt = `${sharedPrompt}

## 학생 목록 (${chunkRows.length}명)
${buildStudentBlocks(chunkRows).join("\n\n")}

이번에 출력할 학생 ID: ${chunkRows.map((r) => r.studentId).join(", ")}
작성할 항목 라벨: ${targetLabels.join(", ")}`;

    const generated = await generateDraftChunk({
      generate: (messages, suffix) =>
        runEvaluationGeneration({
          provider,
          apiKey: academy.aiApiKey,
          modelName,
          profile,
          systemInstruction,
          messages,
          onEvent: emit,
          progressLabel: suffix ? `평가 초안 작성 중 (${idx + 1}/${chunks.length}묶음${suffix})` : say("think.label.evalChunk", { done: idx + 1, total: chunks.length }).text,
        }),
      messages: [{ role: "user", content: await files.content(prompt) }],
      parseOpts: { validIds, validLabels },
      chunkLabel: `${idx + 1}묶음`,
      emit,
      retryNote: draftRetryNote(chunkRows, targetLabels),
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
    return generated.rows;
  };

  let nextChunk = 0;
  const worker = async () => {
    while (nextChunk < chunks.length) {
      const idx = nextChunk;
      nextChunk += 1;
      try {
        const rows = await runChunk(idx);
        if (rows.length > 0) {
          aiParsedRows.push(...rows);
          doneStudents += rows.length;
          emit("step", {
            message: say("say.step.draftProgress", { done: doneStudents, total: workRows.length }).text,
          });
        } else {
          emit("step", {
            message: say("think.chunkUnreadable", { n: idx + 1 }).text,
          });
        }
      } catch (err) {
        if (err?.code === "AI_TIMEOUT") {
          err.message =
            err.message ||
            "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.";
        }
        if (!err.code) err.code = mapProviderError(err);
        chunkErrors.push(err);
        emit("step", {
          message: say("think.chunkFailed", { n: idx + 1 }).text,
        });
      }
    }
  };

  const concurrency = Math.max(1, PROMPT_LIMITS.EVAL_DRAFT_CONCURRENCY || 3);
  await Promise.all(
    Array.from({ length: Math.min(concurrency, chunks.length) }, worker)
  );

  if (!aiParsedRows.length) {
    const err = chunkErrors[0] || new Error(AI_ERRORS.INVALID_JSON);
    if (!err.code) err.code = AI_ERRORS.INVALID_JSON;
    if (!err.status) err.status = 502;
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }

  const workById = new Map(workRows.map((r) => [r.studentId, r]));
  const draftRows = [];
  const compactEvalText = (text) =>
    flattenEvalText(text).replace(/\s+/g, "").toLowerCase();
  /** 참고/기존 칸을 그대로 복사한 응답은 초안에서 제외 */
  const isNearCopyOfReferences = (draftText, srcRow, targetLabel) => {
    const draftCompact = compactEvalText(draftText);
    if (draftCompact.length < 20) return false;
    // 지금 쓰인 글은 그 사실을 살려 다시 쓰라고 준 것이라, 글자까지 같을 때만 베낀 것으로 본다.
    if (draftCompact === compactEvalText(srcRow.evaluation?.[targetLabel])) return true;
    const sources = [];
    for (const label of contextLabels) {
      if (!isEmptyEval(srcRow.evaluation?.[label])) {
        sources.push(srcRow.evaluation[label]);
      }
    }
    for (const srcText of sources) {
      const srcCompact = compactEvalText(srcText);
      if (!srcCompact) continue;
      if (draftCompact === srcCompact) return true;
      // 긴 원문의 연속 구간을 거의 그대로 쓴 경우
      if (
        draftCompact.length >= 40 &&
        srcCompact.includes(draftCompact) &&
        draftCompact.length / srcCompact.length >= 0.5
      ) {
        return true;
      }
      if (
        srcCompact.length >= 40 &&
        draftCompact.includes(srcCompact) &&
        srcCompact.length / draftCompact.length >= 0.7
      ) {
        return true;
      }
    }
    return false;
  };

  for (const row of aiParsedRows) {
    const studentId = String(row?.studentId || "").trim();
    if (!studentId || !workById.has(studentId)) continue;
    const src = workById.get(studentId);
    const rawValues =
      row.values && typeof row.values === "object" ? row.values : {};
    const given = [userHint, guidelines, files.section, ...buildStudentBlocks([src])].join("\n"); // 이 학생에 관해 준 글(다른 학생의 연락처는 준 것으로 보지 않는다)
    const values = {};

    for (const label of targetLabels) {
      if (fillEmptyOnly && !isEmptyEval(src.evaluation?.[label])) continue;
      let val = rawValues[label];
      if (val == null) continue;
      val = hideStrangeContacts(String(val), given);
      val = truncateText(val, PROMPT_LIMITS.EVAL_DRAFT_CELL_CHARS).trim();
      if (!val) continue;
      if (isNearCopyOfReferences(val, src, label)) continue;

      const meta = teacherEditableByLabel.get(label);
      if (meta?.type === "select") {
        const options = (meta.options || []).map(String);
        if (!options.includes(val)) continue;
      } else if (meta?.type === "input-number") {
        if (!/^-?\d+(\.\d+)?$/.test(val)) continue;
      }

      if (isFreeText(label)) val = withoutEvidenceTalk(val, admitsNoEvidence);
      if (!val || admitsNoEvidence(val)) continue;

      values[label] = val;
    }

    if (Object.keys(values).length === 0) continue;
    draftRows.push({
      studentId,
      studentName: src.studentName || "",
      studentGrade: src.studentGrade || "",
      values,
    });
  }

  const written = new Set(draftRows.map((r) => r.studentId));
  const unwritten = workRows.filter((r) => !written.has(r.studentId));
  if (draftRows.length === 0) {
    // 모두 근거가 모자라 비웠으면 형식 오류가 아니다. 누가 왜 비었는지 말한다(#793).
    const err = new Error(
      await leadsFor([...skippedRows, ...unwritten], [describeSkippedStudents(skippedRows, contextLabels, { activities: activity.activities }), describeUnwrittenStudents(unwritten)].filter(Boolean).join(" "))
    );
    Object.assign(err, { needsNotes: true, tokenUsage });
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }

  // 묶음은 끝나는 순서대로 모이므로, 표에 있던 순서로 되돌린다.
  const orderOf = new Map(parsedRows.map((r, i) => [r.studentId, i]));
  const byTableOrder = (a, b) =>
    (orderOf.get(a.studentId) ?? 0) - (orderOf.get(b.studentId) ?? 0);
  draftRows.sort(byTableOrder);
  skippedRows.sort(byTableOrder);

  const csv = buildEvaluationCsv(draftRows, targetLabels);
  const summary = await leadsFor([...skippedRows, ...unwritten], [
    namedNote,
    `${draftRows.length}명 · ${targetLabels.join(", ")} 초안을 만들었습니다.`,
    activity.activities > 0
      ? `이 수업 보드 활동 ${activity.activities}개의 결과를 근거로 읽었습니다.`
      : "",
    describeSkippedStudents(skippedRows, contextLabels, { activities: activity.activities }),
    describeUnwrittenStudents(unwritten),
  ]
    .filter(Boolean)
    .join(" "));

  logAIUsage(academyId, {
    user,
    provider,
    model: modelName,
    feature: profile.feature,
    success: true,
    tokenUsage,
  });

  return {
    skill: SKILL_IDS.EVALUATION_DRAFT,
    provider,
    modelName,
    tokenUsage,
    text: summary,
    draft: {
      kind: "evaluation",
      // 평가 화면 밖에서 만든 초안을 그 수업 평가 표로 가져가 넣는다(alter/tools/lib/evaluationDraftTarget.js).
      syllabusId: String(syllabus._id),
      classTitle,
      targetLabels,
      fillEmptyOnly,
      csv,
      rows: draftRows.map((r) => ({
        studentId: r.studentId,
        studentName: r.studentName || "",
        studentGrade: r.studentGrade || "",
        values: r.values,
      })),
      skipped: [...skippedRows, ...unwritten].map((r) => ({
        studentId: r.studentId,
        studentName: r.studentName || "",
      })),
    },
  };
};

/**
 * 동일 문구 모드 파싱: 항목라벨|||초안내용 (+ END)
 */
const parseSameTextArchiveDraftLines = (text, { validLabels }) => {
  const raw = String(text || "")
    .replace(/```[a-z]*\r?\n?/gi, "")
    .replace(/```/g, "");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const hasEndMark = lines[lines.length - 1] === "END";
  const dataLines = hasEndMark ? lines.slice(0, -1) : lines;
  const values = {};
  let current = null;
  for (const line of dataLines) {
    if (line === "END") continue;
    const parts = line.split(EVAL_DRAFT_SEP);
    if (parts.length >= 2) {
      const label = String(parts[0] || "").trim();
      if (validLabels.has(label)) {
        if (current?.label && current.value) {
          values[current.label] = current.value;
        }
        current = {
          label,
          value: normalizeDraftValue(parts.slice(1).join(EVAL_DRAFT_SEP)),
        };
        continue;
      }
    }
    if (current) {
      current.value = normalizeDraftValue(`${current.value} ${line}`);
    }
  }
  if (current?.label && current.value) {
    values[current.label] = current.value;
  }
  return values;
};

/**
 * archive-draft Skill 실행 (object 기록 양식)
 */
export const executeArchiveDraftSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  registration,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.archiveDraft;
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  const maxStudents = PROMPT_LIMITS.ARCHIVE_DRAFT_MAX_STUDENTS || 30;

  emit("step", { message: "기록 권한 확인 중..." });

  const archiveLabel = String(
    context.archiveLabel || context.label || ""
  ).trim();
  if (!archiveLabel) {
    const err = new Error(FIELD_REQUIRED("archiveLabel"));
    err.status = 400;
    err.code = FIELD_REQUIRED("archiveLabel");
    throw err;
  }

  const formItem = (context.evalDeps?.draftArchiveForms?.() || school?.formArchive || []).find(
    (fa) => fa && fa.label === archiveLabel
  );
  if (!formItem) {
    const err = new Error(__NOT_FOUND("formArchive_Item"));
    err.status = 404;
    err.code = __NOT_FOUND("formArchive_Item");
    throw err;
  }
  if (isKeptFromAi(formItem)) throw Object.assign(new Error(keptFromAiText(archiveLabel)), { status: 403, code: AI_ERRORS.NEEDS_INPUT });

  const isManager =
    isSchoolManager(user, school?._id) &&
    formItem.authManager === "viewAndEdit";
  // 초안은 쓰기라서 교사 「보기만」 권한으로는 만들지 않는다.
  const isTeacherEditor =
    registration?.role === "teacher" && Boolean(archiveTeacherPath(formItem));
  if (!isManager && !isTeacherEditor) {
    const err = new Error(PERMISSION_DENIED);
    err.status = 403;
    err.code = PERMISSION_DENIED;
    throw err;
  }

  const formFields =
    (Array.isArray(context.formArchive) && context.formArchive.length > 0
      ? context.formArchive
      : null) ||
    formItem.fields ||
    [];
  const inputFields = formFields.filter(
    (f) => f?.label && f.type === "input"
  );
  const referenceFields = formFields.filter(
    (f) =>
      f?.label &&
      (f.type === "input" || f.type === "input-number" || f.type === "select")
  );
  const inputByLabel = new Map(inputFields.map((f) => [f.label, f]));
  const referenceByLabel = new Map(referenceFields.map((f) => [f.label, f]));

  let targetLabels = Array.isArray(context.targetLabels)
    ? context.targetLabels.map((l) => String(l || "").trim()).filter(Boolean)
    : [];
  if (targetLabels.length === 0) {
    targetLabels = inputFields.map((f) => f.label);
  }
  targetLabels = targetLabels.filter((label) => inputByLabel.has(label));
  if (targetLabels.length === 0) {
    const err = new Error("초안을 작성할 기록 항목이 없습니다.");
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  let contextLabels = (
    Array.isArray(context.contextLabels) ? context.contextLabels : []
  )
    .map((l) => String(l || "").trim())
    .filter((label) => label && referenceByLabel.has(label));
  // 미지정이면 작성 대상(+참고 가능 항목)의 기존 내용을 기본 참고
  if (contextLabels.length === 0) {
    contextLabels = [
      ...new Set([...targetLabels, ...referenceFields.map((f) => f.label)]),
    ];
  }

  const fillEmptyOnly = context.fillEmptyOnly !== false;
  const writeMode =
    context.writeMode === "sameText" ? "sameText" : "perStudent";

  emit("step", { message: "기록 데이터 확인 중..." });

  const rawRows = Array.isArray(context.rows) ? context.rows : [];
  const studentIdFilter = Array.isArray(context.studentIds)
    ? new Set(
        context.studentIds.map((id) => String(id || "").trim()).filter(Boolean)
      )
    : null;

  let workRows = rawRows
    .map((r) => ({
      studentId: String(r?.studentId || "").trim(),
      studentName: r?.studentName || "",
      studentGrade: r?.studentGrade || "",
      registrationId: r?.registrationId
        ? String(r.registrationId)
        : undefined,
      values:
        r?.values && typeof r.values === "object" ? r.values : {},
    }))
    .filter((r) => r.studentId);

  const namedOnly = namedStudentsOnly(message, workRows); // 「나루만」이라고 적었으면 패널에서 고른 학생보다 그 말을 따른다(#794와 같게)
  if (namedOnly.length > 0) workRows = namedOnly;
  else if (studentIdFilter && studentIdFilter.size > 0) {
    workRows = workRows.filter((r) => studentIdFilter.has(r.studentId));
  }

  // 담당 학생만 가능한 양식이면 등록정보로 필터
  if (!isManager && archiveTeacherPath(formItem) === "mine") {
    const regs = await Registration(academyId)
      .find({
        season: season._id,
        role: "student",
        $or: [{ teacher: user._id }, { subTeacher: user._id }],
      })
      .select("user")
      .lean();
    const allowedUsers = new Set(regs.map((r) => String(r.user)));
    workRows = workRows.filter((r) => allowedUsers.has(r.studentId));
  }

  if (workRows.length === 0) {
    const err = new Error("초안을 작성할 학생이 없습니다.");
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  if (fillEmptyOnly) {
    workRows = workRows.filter((r) =>
      targetLabels.some((label) => isEmptyEval(r.values?.[label]))
    );
    if (workRows.length === 0) {
      const err = new Error(
        "채울 빈 칸이 있는 학생이 없습니다. 「빈 칸만 채우기」를 끄거나 미작성 학생을 선택해 주세요."
      );
      err.status = 400;
      err.code = AI_ERRORS.NEEDS_INPUT;
      throw err;
    }
  }

  workRows = workRows.slice(0, maxStudents);

  // 근거 관문(평가 초안과 같음): 참고 기록도 요청에 적은 말도 없는 학생은 쓰지 않고 알린다. 전에는 빈 칭찬을 지어 썼다.
  const files = attachedFiles(context, { use: "record", modelName: resolveModel(resolveProvider(academy.aiProvider), academy.aiModel) });
  const told = files.given || tellsMore(message, [...targetLabels, archiveLabel]);
  const hasNotes = (r) => told || saysAbout(message, r) || contextLabels.some((label) => !isEmptyEval(r.values?.[label]));
  const skippedRows = writeMode === "perStudent" ? workRows.filter((r) => !hasNotes(r)) : [];
  if (skippedRows.length && skippedRows.length === workRows.length) {
    const memoLabels = contextLabels.filter((label) => !targetLabels.includes(label));
    throw Object.assign(new Error(askForNotes(skippedRows, memoLabels)), { needsNotes: true, status: 400, code: AI_ERRORS.NEEDS_INPUT });
  }
  workRows = workRows.filter((r) => !skippedRows.includes(r));

  const guidelines = await resolveArchiveGuidelines(
    academyId,
    school,
    season,
    context
  );
  const userHint = truncateText(
    String(message || "").trim(),
    PROMPT_LIMITS.ARCHIVE_DRAFT_USER_HINT_CHARS || 1800
  );

  const schemaLines = targetLabels.map((label) => `- ${label} (text)`);
  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  const validLabels = new Set(targetLabels);
  let tokenUsage = null;

  const buildContextLines = (row) =>
    contextLabels
      .map((label) => {
        const val = truncateText(
          flattenEvalText(row.values?.[label] || ""),
          PROMPT_LIMITS.ARCHIVE_DRAFT_CONTEXT_CHARS
        );
        if (!val) return null;
        const isTarget = targetLabels.includes(label);
        return `  - ${label}${isTarget ? " (작성 대상 기존값)" : ""}: ${val}`;
      })
      .filter(Boolean);

  const finalizeValues = (rawValues, srcRow) => {
    const values = {};
    const given = [userHint, guidelines, files.section, ...buildContextLines(srcRow)].join("\n"); // 이 학생에 관해 준 글(공통 문구에는 학생 기록이 빠진다)
    for (const label of targetLabels) {
      if (fillEmptyOnly && !isEmptyEval(srcRow?.values?.[label])) continue;
      let val = rawValues?.[label];
      if (val == null) continue;
      val = hideStrangeContacts(String(val), given);
      val = withoutEvidenceTalk(truncateText(val, PROMPT_LIMITS.ARCHIVE_DRAFT_CELL_CHARS).trim(), admitsNoEvidence);
      if (!val || admitsNoEvidence(val)) continue;
      values[label] = val;
    }
    return values;
  };

  let draftRows = [];

  if (writeMode === "sameText") {
    emit("step", {
      message: say("think.commonRecord", { n: workRows.length }).text,
    });
    const sampleNotes = workRows
      .slice(0, 5)
      .map((row, idx) => {
        const notes = buildContextLines(row);
        return [
          `### 예시 학생 ${idx + 1}`,
          `- 이름: ${row.studentName || ""}`,
          `- 학년: ${row.studentGrade || ""}`,
          notes.length
            ? `기존 내용(참고만, 복사 금지):\n${notes.join("\n")}`
            : "기존 내용: (없음)",
        ].join("\n");
      })
      .join("\n\n");

    const prompt = `당신은 학교 생활기록 작성 보조입니다. 선택한 모든 학생에게 동일하게 넣을 문구 초안을 만듭니다.

역할:
- 아래에 주어진 기존 기록 내용을 참고하되, 문장을 그대로 복사하지 마세요.
- 개인 특성이 드러나지 않게 일반화한 공통 문구로 작성하세요.

## 기록 양식
${archiveLabel}

## 작성 지침
${guidelines || defaultSkillGuide(SKILL_IDS.ARCHIVE_DRAFT)}

## 작성할 항목
${schemaLines.join("\n")}

## 참고할 항목
${contextLabels.join(", ") || "(없음)"}

## 교사 요청
${userHint || "선택 학생 전원에게 쓸 동일한 기록 문구를 작성해 주세요."}

## 참고(개인 특성이 드러나지 않게 일반화)
${sampleNotes || "(없음)"}${files.section}

## 출력 형식 (필수)
- 한 줄에 한 칸: 항목라벨${EVAL_DRAFT_SEP}초안내용
- 구분자 ${EVAL_DRAFT_SEP} 는 정확히 세 개의 세로줄(|)입니다. 내용에 ${EVAL_DRAFT_SEP}·줄바꿈을 넣지 마세요.
- 학생 이름·개별 사실을 넣지 말고, 전원에게 공통으로 쓸 수 있는 문장으로 쓰세요.
- 설명·마크다운·JSON 없이 데이터 줄만 출력하고 마지막 줄에 END 를 출력하세요.`;

    try {
      const generated = await runEvaluationGeneration({
        provider,
        apiKey: academy.aiApiKey,
        modelName,
        profile,
        systemInstruction: `You are Alter, a school archive drafting assistant. Write ONE shared draft phrase per field for all selected students. Output label${EVAL_DRAFT_SEP}draft lines then END.`,
        messages: [{ role: "user", content: await files.content(prompt) }],
        onEvent: emit,
        progressLabel: "공통 기록 문구 작성 중",
      });
      tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
      const shared = parseSameTextArchiveDraftLines(generated.text || "", {
        validLabels,
      });
      const sharedValues = finalizeValues(shared, { values: {} });
      if (Object.keys(sharedValues).length === 0) {
        const err = new Error("생성 가능한 초안이 없습니다. 다시 시도해 주세요.");
        err.status = 502;
        err.code = AI_ERRORS.EMPTY_RESPONSE;
        throw err;
      }
      draftRows = workRows.map((row) => ({
        studentId: row.studentId,
        studentName: row.studentName || "",
        studentGrade: row.studentGrade || "",
        values: finalizeValues(sharedValues, row),
      })).filter((r) => Object.keys(r.values).length > 0);
    } catch (err) {
      if (!err.code) err.code = mapProviderError(err);
      logAIUsage(academyId, {
        user,
        provider,
        model: modelName,
        feature: profile.feature,
        success: false,
        errorCode: err.code,
        tokenUsage,
      });
      throw err;
    }
  } else {
    const cellBudget = Math.max(
      1,
      PROMPT_LIMITS.ARCHIVE_DRAFT_CHUNK_CELLS || 12
    );
    const chunkSize = Math.min(
      Math.max(1, PROMPT_LIMITS.ARCHIVE_DRAFT_CHUNK_SIZE || 10),
      Math.max(3, Math.floor(cellBudget / Math.max(1, targetLabels.length)))
    );
    const chunks = [];
    for (let i = 0; i < workRows.length; i += chunkSize) {
      chunks.push(workRows.slice(i, i + chunkSize));
    }

    const sharedPrompt = archivePrompt({
      archiveLabel, schemaLines, contextLabels, fillEmptyOnly, request: userHint, files: files.section, sep: EVAL_DRAFT_SEP,
      guidelines: guidelines || defaultSkillGuide(SKILL_IDS.ARCHIVE_DRAFT),
      style: evaluationStyle(rawRows.map((r) => ({ evaluation: r?.values })), targetLabels),
    });

    emit("step", {
      message: say("think.recordDrafting", { n: workRows.length, chunks: chunks.length }).text,
    });

    const aiParsedRows = [];
    const chunkErrors = [];
    let doneStudents = 0;

    const runChunk = async (idx) => {
      const chunkRows = chunks[idx];
      const validIds = new Set(chunkRows.map((r) => r.studentId));
      const studentBlocks = chunkRows
        .map((row, i) => {
          const notes = buildContextLines(row);
          const emptyTargets = targetLabels.filter((label) =>
            fillEmptyOnly ? isEmptyEval(row.values?.[label]) : true
          );
          return [
            `### 학생 ${i + 1}`,
            `- ID: ${row.studentId}`,
            `- 이름: ${row.studentName || ""}`,
            `- 학년: ${row.studentGrade || ""}`,
            notes.length
              ? `참고 기록(사실·성장 포인트 종합용. 문장 복사 금지):\n${notes.join(
                  "\n"
                )}`
              : "참고 기록: (없음)",
            `작성할 항목: ${emptyTargets.join(", ") || "(없음)"}`,
          ].join("\n");
        })
        .join("\n\n");

      const prompt = `${sharedPrompt}

## 학생 목록 (${chunkRows.length}명)
${studentBlocks}

이번에 출력할 학생 ID: ${chunkRows.map((r) => r.studentId).join(", ")}
작성할 항목 라벨: ${targetLabels.join(", ")}
참고할 항목 라벨: ${contextLabels.join(", ")}`;

      const generated = await generateDraftChunk({
        generate: (messages, suffix) =>
          runEvaluationGeneration({
            provider,
            apiKey: academy.aiApiKey,
            modelName,
            profile,
            systemInstruction: `You are Alter, a school archive drafting assistant. Synthesize selected reference archive fields into NEW per-student drafts. Never copy reference sentences verbatim. Output studentId${EVAL_DRAFT_SEP}label${EVAL_DRAFT_SEP}draft lines then END.`,
            messages,
            onEvent: emit,
            progressLabel: suffix ? `기록 초안 작성 중 (${idx + 1}/${chunks.length}묶음${suffix})` : say("think.label.recordChunk", { done: idx + 1, total: chunks.length }).text,
          }),
        messages: [{ role: "user", content: await files.content(prompt) }],
        parseOpts: { validIds, validLabels },
        chunkLabel: `${idx + 1}묶음`,
        emit,
        retryNote: draftRetryNote(chunkRows, targetLabels),
      });
      tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
      return generated.rows;
    };

    let nextChunk = 0;
    const worker = async () => {
      while (nextChunk < chunks.length) {
        const idx = nextChunk;
        nextChunk += 1;
        try {
          const rows = await runChunk(idx);
          if (rows.length > 0) {
            aiParsedRows.push(...rows);
            doneStudents += rows.length;
            emit("step", {
              message: say("say.step.draftProgress", { done: doneStudents, total: workRows.length }).text,
            });
          }
        } catch (err) {
          if (!err.code) err.code = mapProviderError(err);
          chunkErrors.push(err);
          emit("step", {
            message: say("think.chunkFailed", { n: idx + 1 }).text,
          });
        }
      }
    };

    const concurrency = Math.max(
      1,
      PROMPT_LIMITS.ARCHIVE_DRAFT_CONCURRENCY || 3
    );
    await Promise.all(
      Array.from({ length: Math.min(concurrency, chunks.length) }, worker)
    );

    if (!aiParsedRows.length) {
      const err = chunkErrors[0] || new Error(AI_ERRORS.INVALID_JSON);
      if (!err.code) err.code = AI_ERRORS.INVALID_JSON;
      if (!err.status) err.status = 502;
      logAIUsage(academyId, {
        user,
        provider,
        model: modelName,
        feature: profile.feature,
        success: false,
        errorCode: err.code,
        tokenUsage,
      });
      throw err;
    }

    const workById = new Map(workRows.map((r) => [r.studentId, r]));
    for (const row of aiParsedRows) {
      const studentId = String(row?.studentId || "").trim();
      if (!studentId || !workById.has(studentId)) continue;
      const src = workById.get(studentId);
      const values = finalizeValues(row.values || {}, src);
      if (Object.keys(values).length === 0) continue;
      draftRows.push({
        studentId,
        studentName: src.studentName || "",
        studentGrade: src.studentGrade || "",
        values,
      });
    }
  }

  const writtenIds = new Set(draftRows.map((r) => r.studentId));
  const unwritten = workRows.filter((r) => !writtenIds.has(r.studentId));
  const leftOut = [describeSkippedStudents(skippedRows, contextLabels), describeUnwrittenStudents(unwritten)].filter(Boolean).join(" ");
  if (draftRows.length === 0) {
    const err = Object.assign(new Error(leftOut || "생성 가능한 초안이 없습니다. 다시 시도해 주세요."), leftOut ? { needsNotes: true, tokenUsage } : {});
    err.status = 502;
    err.code = AI_ERRORS.EMPTY_RESPONSE;
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }

  const summary =
    writeMode === "sameText"
      ? `${draftRows.length}명에게 동일 문구 초안을 만들었습니다. (${targetLabels.join(
          ", "
        )})`
      : [`${draftRows.length}명 · ${targetLabels.join(", ")} 기록 초안을 만들었습니다.`, leftOut].filter(Boolean).join(" ");

  logAIUsage(academyId, {
    user,
    provider,
    model: modelName,
    feature: profile.feature,
    success: true,
    tokenUsage,
  });

  return {
    skill: SKILL_IDS.ARCHIVE_DRAFT,
    provider,
    modelName,
    tokenUsage,
    text: summary,
    draft: {
      kind: "archive",
      writeMode,
      targetLabels,
      fillEmptyOnly,
      rows: draftRows,
    },
  };
};

/**
 * 요청 맨 앞의 [꼬리표](예: "[Muse 시험] 안내 공지문을 써줘")는 대화를 구분하는 표시다.
 * 꼬리표를 시험 이름으로 읽어 "Muse 시험에 필요한 준비물"을 쓴 일(#786). 꼬리표가 있으면 그것이 내용이 아니라고 알린다.
 */
export const leadingTagNote = (request) => {
  const tag = String(request || "").trim().match(/^\[([^\]\n]{1,30})\]/);
  return tag ? `\n- 요청 맨 앞의 「[${tag[1]}]」는 요청을 구분하는 꼬리표입니다. 문서 내용(행사·시험 이름 등)으로 쓰지 마세요.` : "";
};

/** 응답 전체를 감싼 ```markdown ... ``` 한 겹만 제거 (본문 코드펜스는 유지) */
const unwrapOuterMarkdownFence = (text) => {
  const t = String(text || "").trim();
  const m = t.match(/^```(?:markdown|md)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  return m ? m[1].trim() : t;
};

const CANVAS_JSON_START_RE = /\{\s*"(?:v|html)"\s*:/;

const looksLikeCanvasJson = (text) => {
  const s = String(text || "").trim();
  if (!s) return false;
  const fenced = s.match(
    /^```(?:html-app|canvas)(?::(?:\d+|auto))?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/
  );
  const body = fenced ? fenced[1].trim() : s;
  const start = body.search(CANVAS_JSON_START_RE);
  if (start < 0) return false;
  const json = body.slice(start);
  const end = json.lastIndexOf("}");
  if (end < 0) return false;
  try {
    const parsed = JSON.parse(json.slice(0, end + 1));
    return Boolean(
      parsed &&
        typeof parsed === "object" &&
        !Array.isArray(parsed) &&
        (parsed.v === 1 ||
          "html" in parsed ||
          "css" in parsed ||
          "javascript" in parsed ||
          "js" in parsed)
    );
  } catch {
    return false;
  }
};

/**
 * 에디터가 렌더할 수 있도록, 펜스 없이 나온 인터랙티브 HTML을 ```html-app```으로 감싼다.
 * ```canvas``` JSON은 자르지 않는다.
 */
export const normalizeDocumentDraftContent = (content) => {
  const text = unwrapOuterMarkdownFence(content);
  if (!text.trim()) return text;
  if (/```(?:html-app|canvas)(?::(?:\d+|auto))?\b/.test(text)) return text;
  if (looksLikeCanvasJson(text)) return text;

  const looksLikeHtmlApp =
    /<script[\s>]/i.test(text) ||
    /<!DOCTYPE\s+html/i.test(text) ||
    /<html[\s>]/i.test(text) ||
    (/<style[\s>]/i.test(text) &&
      /<\/style>/i.test(text) &&
      /<(?:div|section|main|body)\b/i.test(text));
  if (!looksLikeHtmlApp) return text;

  const startMatch = text.match(
    /<(?:!DOCTYPE\s+html|html\b|head\b|body\b|style\b|script\b|div\b|section\b|main\b)[\s>]/i
  );
  if (!startMatch || startMatch.index == null) return text;

  const before = text.slice(0, startMatch.index).trimEnd();
  // 펜스 조기 종료 방지: HTML 안의 ``` 를 깨진 형태가 아닌 문자로 치환
  const html = text
    .slice(startMatch.index)
    .trim()
    .replace(/```/g, "`\u200b``");
  const fenced = `\`\`\`html-app\n${html}\n\`\`\``;
  return before ? `${before}\n\n${fenced}` : fenced;
};

/**
 * AI 문서 초안 응답 파싱
 * 형식:
 * <<<TITLE>>>
 * 제목
 * <<<CONTENT>>>
 * 마크다운 본문
 * <<<END>>>
 */
export const parseDocumentDraftResponse = (text) => {
  // 주의: 본문의 ```html-app / 코드블록을 지우면 안 되므로 전역 ``` 제거 금지
  const raw = unwrapOuterMarkdownFence(text);
  if (!raw) return { title: "", content: "" };

  const titleMatch = raw.match(
    /<<<TITLE>>>\s*([\s\S]*?)\s*<<<CONTENT>>>/i
  );
  const contentMatch = raw.match(
    /<<<CONTENT>>>\s*([\s\S]*?)\s*(?:<<<END>>>|<\/(?:CONTENT|END)>\s*$|$)/i
  );
  if (titleMatch || contentMatch) {
    return {
      title: String(titleMatch?.[1] || "")
        .split(/\r?\n/)[0]
        .trim(),
      content: normalizeDocumentDraftContent(
        String(contentMatch?.[1] || "").trim()
      ),
    };
  }

  // fallback: 첫 줄이 # 제목이면 분리
  const lines = raw.split(/\r?\n/);
  if (lines[0] && /^#\s+/.test(lines[0])) {
    return {
      title: lines[0].replace(/^#\s+/, "").trim(),
      content: normalizeDocumentDraftContent(lines.slice(1).join("\n").trim()),
    };
  }
  return { title: "", content: normalizeDocumentDraftContent(raw) };
};

/**
 * document-draft Skill 실행 (보드 문서 마크다운 초안)
 */
export const executeDocumentDraftSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.documentDraft;
  const emit = typeof onEvent === "function" ? onEvent : () => {};

  emit("step", { message: "문서 작성 준비 중..." });

  const writeMode = context.writeMode === "refine" ? "refine" : "create";
  const picked = draftShape("document", context.docType); // 고르지 않았으면 요청에서 정한다
  const docType = picked?.id || "";
  const docTypeLabel = picked?.name || "문서";
  const material = writeMode === "create" ? await loadBoardMaterial({ academyId, user, boardId: context.boardId, wanted: wantedBasis(SKILL_IDS.DOCUMENT_DRAFT, context.basis) }) : "";
  const boardName = String(context.boardName || context.label || "").trim();

  const currentTitle = String(context.currentTitle || "").trim();
  const kept = keepDesign(context, writeMode); // 열린 문서에 디자인이 있으면 번호 붙은 글로 보내고 답에 다시 입힌다
  const currentContent = kept.current;
  const sourceText = mergeContextSourceText(
    context,
    "",
    PROMPT_LIMITS.DOCUMENT_DRAFT_SOURCE_CHARS || 12000
  );
  const userHint = truncateText(
    String(message || "").trim(),
    PROMPT_LIMITS.DOCUMENT_DRAFT_USER_HINT_CHARS || 2000
  );
  const attachments = Array.isArray(context.attachments)
    ? context.attachments
    : [];

  if (
    writeMode === "create" &&
    !userHint &&
    !sourceText &&
    !hasImageAttachments(context)
  ) {
    const err = new Error(
      "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }
  if (writeMode === "refine" && !currentContent.trim() && !userHint) {
    const err = new Error(
      "다듬을 본문이 없습니다. 에디터에 내용을 쓰거나 요청을 입력해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    throw err;
  }

  const guidelines = await resolveDocumentGuidelines(
    academyId,
    school,
    season,
    context
  );

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);

  const editorCatalog = `에디터가 지원하는 마크다운을 적극 활용하세요.
- 제목: # ## ###
- 목록: - 또는 1.
- 할 일: - [ ] / - [x]
- 표: GFM 테이블
- 인용: >
- 코드: \`\`\`언어 ... \`\`\`
- 강조: **굵게** *기울임* ~~취소선~~ \`인라인코드\`
- 링크: [텍스트](https://...)
- 수식: $인라인$ 또는 $$블록$$
- 구분선: ---
- 인터랙티브 HTML(퀴즈·계산기·학습 도구 등): 반드시 아래 형식으로만 넣으세요.
\`\`\`html-app
<!-- HTML/CSS/JS 전체. 닫는 펜스(\`\`\`)는 이 블록 안에 넣지 마세요 -->
\`\`\`
  · 높이 지정: \`\`\`html-app:500
  · script/style 포함 가능. 바깥에 생 HTML을 그대로 두지 마세요.
이미지·멘션·유튜브(\`![youtube](...)\` / \`![embed](...)\`)는 넣지 마세요. 필요하면 「(여기에 이미지)」처럼 자리만 남기세요.`;

  const exemplar = writeMode === "create" ? exemplarNote(userHint, docType) : ""; // 이 종류의 잘 쓴 견본(alter/core/exemplars.js)
  const sharedRules = `- ${KNOWLEDGE_RULE}
- 근거 없는 사실·개인정보·민감정보는 넣지 마세요. 요청에 없는 발행일·학교장·문의처 줄을 붙이거나 되묻는 말을 덧붙이지 마세요(#2551).
- 요청·자료·원문에 없는 학교 사실(행사·시험·과목 이름, 날짜·시각·장소, 준비물·제출물 목록, 금액·인원·권수·기간)은 지어내지 말고 ${exemplar ? "그 항목이나 줄을 두지 마세요(빈 칸으로도 남기지 않습니다. 교사가 비워 두라고 한 칸만 이름을 적고 값은 「(선생님이 채움)」으로 둡니다). 다만 받은 값이 거의 없어 이대로면 두세 줄짜리 글이 될 때는, 그 글을 읽는 사람이 꼭 알아야 하는 것(언제·어디서·누가·무엇을)을 다섯 칸 안에서 이름과 「(선생님이 채움)」으로 두고, 교사가 보고 고칠 수 있는 진행 순서나 준비는 요청에 맞게 써서 「(제안)」이라고 적습니다(이어지는 제안이면 줄마다 붙이지 말고 그 제목이나 표 이름에 한 번만)" : "그 자리를 「(선생님이 채움)」으로 두세요(새로 쓰기·다듬기 모두, #2595). 예를 들어 준비물을 말하지 않았으면 준비물 목록을 만들지 말고 「준비물: (선생님이 채움)」으로 둡니다. 다만 읽는 사람에게 꼭 있어야 하는 값만 그렇게 두고, 없어도 되는 칸은 만들지 않습니다. 방법·할 일·순서처럼 교사가 보고 고칠 수 있는 것은 비우지 말고 요청에 맞게 제안하고 「(제안)」이라고 적습니다(이어지는 제안이면 줄마다 붙이지 말고 그 제목이나 표 이름에 한 번만)"}.
- 누가 그렇게 말했을 뿐 교사가 확인하지 못한 일은 있었던 일처럼 적거나 인정하지 말고, 「…라고 말씀해 주신 것」처럼 그 사람의 말로 적으세요.
- 문자나 메신저로 보낼 글은 표와 빈칸 없이 말하듯 쓰고, 모르는 것은 빈칸 대신 그 말을 뺍니다. 보내는 교사 자신이 할 일은 이름 대신 「제가」로 적습니다. 정한 줄 수가 있으면 인사까지 세어 맞추되, 정한 것·못 정한 것·받는 사람이 할 일·다음 모임은 빼지 않습니다. 자리가 모자라면 그렇게 정한 까닭과 바뀌기 전 이야기부터 뺍니다.
- ${LETTER_VOICE}${leadingTagNote(userHint)}`;
  const taskRules =
    writeMode === "refine"
      ? `역할: 기존 문서를 요청대로 고친 완성본 마크다운을 만듭니다.
- 요청이 가리키는 부분만 고치고 나머지 문장은 글자 그대로 두세요(예: 「둘째 문단만」이면 그 문단만). 요청이 전체 다듬기이거나 문서를 다른 주제로 바꾸는 것이면 문장·구성을 모두 고치세요.
- 제목·소제목·목록·표·체크리스트로 구조를 바꾸는 것은 요청이 있을 때만 하세요(#2595). 꾸밈을 바꾸라는 요청에 문서를 HTML이나 html-app으로 바꾸지 마세요. 문서 형태는 ${docTypeLabel}입니다.
${sharedRules}`
      : `역할: 요청·자료를 바탕으로 새 문서 마크다운 초안을 만듭니다.
- ${docType ? `문서 형태(${docTypeLabel})` : "요청한 문서의 종류"}에 맞는 구조로 작성하세요. 표는 견줄 값이 있을 때, 체크리스트는 읽는 사람이 실제로 할 일이 있을 때만 쓰고, 이미 적은 내용을 되묻는 확인란은 만들지 마세요.
- 주어진 내용으로 채울 수 없는 소제목은 만들지 마세요(「기타」만 있고 비어 있는 칸 등). 회의록은 정한 것을 「결정」으로 드러내고 할 일은 담당·기한과 함께 적으세요.
${sharedRules}`;

  const known = writeMode === "create" ? await knownFacts({ academyId, school }) : "";
  // 교사가 준 글. 여기에 있던 연락처는 초안에도 그대로 두고, 없던 연락처만 가린다
  const given = [userHint, sourceText, guidelines, currentTitle, context.currentContent].filter(Boolean).join("\n");
  const askTurn = { what: "문서", writeMode, sourceText, attachments };
  const prompt = `당신은 학교 보드 문서 작성 보조입니다. 교사가 에디터에서 바로 검토·수정할 마크다운 초안만 작성합니다.

${taskRules}

## 작성 지침
${guidelines || defaultSkillGuide(SKILL_IDS.DOCUMENT_DRAFT)}

## 문서 형태
${docType ? docTypeLabel : "(요청에서 정함)"}

## 보드
${boardName || "(미지정)"}
${known}
## 에디터 문법 가이드
${editorCatalog}

${exemplar}

## 교사 요청
${userHint || "(없음)"}

## 첨부·참고 자료
${sourceText || "(없음)"}${materialSection(material)}

${IMAGE_HINT}

## 현재 문서 (참고)
제목: ${currentTitle || "(없음)"}
본문:
${currentContent || "(없음)"}

## 출력 형식 (필수)
${known ? withCheck(kept.format) : kept.format}${kept.rule}${styledRule(kept.styling, writeMode)}${topicAskRule(context, askTurn)}`;

  emit("step", {
    message:
      writeMode === "refine"
        ? "AI가 문서를 다듬고 있습니다..."
        : "AI가 문서 초안을 작성하고 있습니다...",
  });

  let tokenUsage = null;
  try {
    const userContent = await buildMultimodalUserContent(prompt, attachments);
    const generated = await kept.write(runEvaluationGeneration, {
      provider, modelName, profile,
      apiKey: academy.aiApiKey,
      systemInstruction: `You are Alter, a school document drafting assistant. Output only <<<TITLE>>> / <<<CONTENT>>> / <<<END>>> blocks with markdown the school's Tiptap editor can render. Interactive HTML/CSS/JS must be inside a \`\`\`html-app fenced block, never as raw HTML outside fences.${styledRule(kept.styling, writeMode) && STYLED_SYSTEM}`,
      messages: [{ role: "user", content: userContent }],
      onEvent: emit,
      progressLabel: writeMode === "refine" ? "문서 다듬는 중" : "문서 초안 작성 중",
      brief: { rules: taskRules, guidelines, request: userHint, sourceText, known: given }, // 긴 문서를 나눠 고칠 때 부분마다 싣는 것
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);

    const asked = topicAsk(context, askTurn, { record: () => logAIUsage(academyId, { user, provider, model: modelName, feature: profile.feature, success: true, tokenUsage }), text: generated.text, skill: SKILL_IDS.DOCUMENT_DRAFT, provider, modelName, tokenUsage });
    if (asked) return asked;
    const { text: written, check, more } = takeCheck(generated.text);
    const styled = readStyled(written, ...(generated.restyled ? [RESTYLING, "create"] : [kept.styling, writeMode]), `${userHint}\n${sourceText}\n${guidelines}\n${school?.schoolName || ""}${generated.restyled ? `\n${currentContent}` : ""}`);
    if (generated.restyled && styled) styled.skipped = [...styled.skipped, ...lostLines(currentContent, `${styled.title}\n${styled.doc.kicker}\n${styled.content}`)];
    const joined = generated.document; // 긴 문서: 바뀐 곳만 받아 원문에 이은 것
    if (joined && !joined.changed) throw nothingToEdit();
    const parsed = joined || styled || parseDocumentDraftResponse(written);
    let title = truncateText(
      hideStrangeContacts(parsed.title || "", given),
      PROMPT_LIMITS.DOCUMENT_DRAFT_TITLE_CHARS || 120
    ).trim();
    // 파서·마스킹 후에도 생 HTML이면 html-app으로 재정규화. 이은 문서의 고치지 않은 곳은 원문이라 손대지 않는다
    const clean = joined ? joined.content : normalizeDocumentDraftContent(hideStrangeContacts(parsed.content || "", given).trim());
    const worn = styled ? { content: clean } : kept.wear(clean, joined); // 새 스타일을 입힌 답에 열린 문서의 옛 디자인을 다시 입히지 않는다
    const { content } = worn;
    if (!content) {
      const err = new Error("생성 가능한 문서 초안이 없습니다. 다시 시도해 주세요.");
      err.status = 502;
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    if (!title) {
      title =
        currentTitle ||
        content
          .split(/\r?\n/)
          .find((l) => l.trim())
          ?.replace(/^#+\s*/, "")
          .slice(0, 80) ||
        "제목 없음";
    }

    const summary =
      writeMode === "refine"
        ? `「${title}」 문서를 다듬었습니다.${joined?.readChars ? ` ${readUpTo(joined.readChars)} 그 뒤는 그대로 두었습니다.` : ""}`
        : `「${title}」 ${docTypeLabel} 초안을 만들었습니다.`;

    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: true,
      tokenUsage,
    });

    return {
      skill: SKILL_IDS.DOCUMENT_DRAFT,
      provider,
      modelName,
      tokenUsage,
      text: ((said) => (writeMode === "create" ? tellBlanks(said, content) : said))(check ? `${summary}\n\n${hideStrangeContacts(check, given)}` : summary),
      more: writeMode === "create" ? [...more, ...(styled?.more || [])] : [], // 따로 부탁한 나머지 문서(routes/alterTurnDocs.js)
      draft: {
        kind: "document",
        writeMode,
        docType,
        title,
        ...worn,
        ...(styled && { look: styled.look, doc: styled.doc, skipped: styled.skipped, numbers: styled.numbers }),
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }
};

/**
 * 교사 요청에 따옴표로 준 점검할 문장 가운데 문서에 없는 것(#821).
 * "'수업에 적극적으로 참여함' 문장을 점검해 줘"에 "요청하신 문장은 이 문서에 포함되어 있지 않아 평가하지 않았습니다"로 끝냈다.
 * 띄어쓰기 없는 한 낱말(보드·양식 이름)은 문장이 아니라 뺀다.
 */
export const givenReviewSentences = (hint, documentText = "") => {
  const out = [];
  const doc = String(documentText || "");
  for (const m of String(hint || "").matchAll(/['"‘“「『]([^'"’”」』\n]{6,400})['"’”」』]/g)) {
    const sentence = m[1].trim();
    if (!/\s/.test(sentence) || doc.includes(sentence) || out.includes(sentence)) continue;
    out.push(sentence);
  }
  return out.slice(0, 5);
};

/**
 * document-review Skill — 문서함·보드 문서를 지침 기준으로 점검
 */
export const executeDocumentReviewSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.documentReview;
  const emit = typeof onEvent === "function" ? onEvent : () => {};

  emit("step", { message: "문서 점검 준비 중..." });

  const pageType = String(context.pageType || "").trim();
  const target = reviewTarget({
    title: String(context.documentTitle || context.currentTitle || context.label || "").trim(),
    text: String(context.documentText || context.currentContent || ""),
    message,
  });
  const documentTitle = target.title;
  const documentText = truncateText(target.text, PROMPT_LIMITS.DOCUMENT_READ_CHARS);
  const sourceText = mergeContextSourceText(
    context,
    "",
    PROMPT_LIMITS.DOCUMENT_DRAFT_SOURCE_CHARS || 12000
  );
  const userHint = truncateText(
    String(message || "").trim(),
    PROMPT_LIMITS.DOCUMENT_REVIEW_USER_HINT_CHARS || 2000
  );
  const attachments = Array.isArray(context.attachments)
    ? context.attachments
    : [];
  const fieldNames = (
    Array.isArray(context.fieldNames) ? context.fieldNames : []
  )
    .map((f) => String(f || "").trim())
    .filter(Boolean)
    .slice(0, PROMPT_LIMITS.DOCUMENT_REVIEW_FIELD_COUNT || 40);

  const givenSentences = givenReviewSentences(userHint, documentText);

  if (!documentText.trim() && !sourceText && !hasImageAttachments(context) && !givenSentences.length) {
    const err = new Error(
      "점검할 문서 내용이 없습니다. 문서함에서 학생·양식을 선택하거나 보드 문서를 열어 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  const guidelines = await resolveDocumentReviewGuidelines(
    academyId,
    school,
    season,
    context
  );
  const learningRefs = await resolveDocumentReviewLearningRefs(
    academyId,
    school,
    context,
    user?._id
  );
  const learningBlock =
    learningRefs.length > 0
      ? learningRefs
          .map((r) => `### ${r.title || "학습정보"}\n${r.content || ""}`)
          .join("\n\n")
      : "(없음)";

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);

  const fieldFocus =
    fieldNames.length > 0
      ? `\nitems.field는 "섹션 · 구체 대상" 형식으로 쓰되, 가능하면 다음 섹션명을 접두로 사용하세요: ${fieldNames
          .map((n) => JSON.stringify(n))
          .join(", ")}`
      : '\nitems.field는 "섹션 · 구체 대상" 형식으로 쓰세요 (예: "수상경력 · 한국사경시대회", "평가 · 국어/문학").';

  const prompt = `당신은 학교 문서 점검 보조입니다. 제공된 문서와 작성 지침을 비교해 준수 여부를 점검하고 JSON 리포트만 출력합니다.

## 역할
- 지침 충족·부분 충족·미충족·미작성을 구체 항목별로 판단합니다. 섹션 단위로만 뭉뚱그리지 마세요.
- 근거는 문서에 실제로 있는 내용만 사용하세요. 추측하지 마세요.
- 학습정보(참고 자료)는 점검 배경으로만 쓰고, 문서에 없는 사실을 만들어 내지 마세요.
- 학생을 존중하는 공손한 문어체 기준을 적용하고, 낙인·민감정보·과장·비구체성을 지적하세요.
- needs_work·fair 항목에는 문제된 원문(quote)과 변경 전·후 예시(exampleBefore/exampleAfter)를 넣으세요.
- 예시 문장은 해당 문서 내용을 바탕으로 1~2문장만 고친 형태입니다. 긴 전문 재작성은 하지 마세요. 한 줄에 문제가 여럿이면(날짜와 요일 등) 항목 하나로 묶고, exampleAfter에는 모두 고친 한 줄만 쓰세요. 같은 원문을 두 항목에서 고치지 마세요.
- good·empty 항목은 quote/example를 비워도 됩니다.
- 예시(exampleAfter)에 문서에 없는 날짜·시각·장소·금액·이름을 만들어 넣지 마세요. 확인해야 정할 수 있는 값은 「일시: (날짜·요일 확인)」처럼 그 값 전체를 괄호 하나로 바꿔 두고(「12. (날짜 확인).(요일 확인)」처럼 토막 내지 않음), 무엇을 확인할지 suggestion에 적으세요. 괄호를 끼운 문장도 그대로 옮겨 쓸 수 있게 자연스러워야 하고, 원문에 없던 학생 이름을 주어로 넣지 마세요.
- 이대로 내보내면 잘못되는 것(틀린 사실·모순·근거 없는 단정·쓰면 안 되는 내용)을 먼저, 있으면 좋은 보충은 뒤에 두세요. 보충은 3개까지만 쓰고, 문제가 없는 문장에 흠을 만들지 마세요. 제목 앞 대괄호 꼬리표는 점검 대상이 아닙니다.
- 맞춤법·띄어쓰기만 부탁했으면 그 고침만 하고, exampleAfter에는 틀린 곳만 고친 원래 문장을 쓰세요(내용을 바꾸거나 ○○를 넣지 않음).
- 학교생활기록부에 들어가는 글이면 공인어학시험 점수·교외 수상·부모 직업처럼 기재가 제한되는 내용을 「기재 제한 항목」이라고 밝혀 지적하세요.
- 빼야 하는 문장(기재 제한 항목·근거 없는 단정)은 exampleAfter에 「(삭제)」라고 쓰세요. 문서에 없는 활동이나 태도로 바꿔 쓰지 마세요.

## 작성 지침 (점검 기준)
${guidelines || defaultSkillGuide(SKILL_IDS.DOCUMENT_REVIEW)}

## 학습정보 (참고)
${learningBlock}

## 문서 정보
- 화면: ${pageType || "(미지정)"}
- 제목: ${documentTitle || "(없음)"}

## 교사 요청
${userHint || "(전체 점검)"}
${
    givenSentences.length
      ? `
## 교사가 준 점검할 문장
문서에 없어도 아래 문장을 점검 대상에 넣으세요. 문장마다 items 하나(field는 "교사가 준 문장 · 앞 10자")로 구체성·근거·표현을 판단하고, needs_work·fair면 quote에 그 문장, exampleAfter에 고친 예시를 넣으세요. 근거가 될 활동이 문장에 없으면 무엇을 더 적어야 하는지 suggestion에 적으세요.
${givenSentences.map((one) => `- ${one}`).join("\n")}
`
      : ""
  }
## 첨부·참고 자료
${sourceText || "(없음)"}

${IMAGE_HINT}

## 점검 대상 문서
${documentText || "(본문 없음 — 첨부·이미지만 참고)"}${reviewFindingsBlock([documentText, sourceText, target.text === message ? "" : userHint].join("\n"), academy)}${target.aside}

## 출력 형식 (필수)
설명·마크다운·코드펜스 없이 JSON 객체 하나만 출력하세요.
각 comment는 1문장. 항목은 최대 ${PROMPT_LIMITS.REVIEW_MAX_ITEMS || 24}개.
{
  "summary": "총평 2~3문장",
  "overallLevel": "good|fair|needs_work",
  "items": [
    {
      "field": "섹션 · 구체 대상",
      "level": "good|fair|needs_work|empty",
      "comment": "짧은 코멘트",
      "quote": "문제된 원문 한 줄(없으면 \\"\\")",
      "suggestion": "수정 방향 한 줄(없으면 \\"\\")",
      "exampleBefore": "변경 전 예시(없으면 \\"\\")",
      "exampleAfter": "변경 후 예시(없으면 \\"\\")"
    }
  ]
}${fieldFocus}`;

  emit("step", { message: "AI가 문서를 점검하고 있습니다..." });

  let tokenUsage = null;
  try {
    const userContent = await buildMultimodalUserContent(prompt, attachments);
    let generated = await runEvaluationGeneration({
      provider,
      apiKey: academy.aiApiKey,
      modelName,
      profile,
      systemInstruction:
        "You are Alter, a school document review assistant. Output a single valid JSON object only. No markdown fences.",
      messages: [{ role: "user", content: userContent }],
      onEvent: emit,
      progressLabel: "문서 점검 중",
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);

    const parseOpts = { openFields: true };
    let review;
    try {
      review = parseSyllabusReviewJson(
        generated.text || "",
        fieldNames,
        parseOpts
      );
    } catch (parseErr) {
      emit("step", { message: "점검 형식을 교정하는 중..." });
      const retry = await runEvaluationGeneration({
        provider,
        apiKey: academy.aiApiKey,
        modelName,
        profile,
        systemInstruction:
          "You are Alter, a school document review assistant. Output a single valid JSON object only.",
        messages: [
          { role: "user", content: userContent },
          {
            role: "assistant",
            content: truncateText(generated.text || "", 6000),
          },
          {
            role: "user",
            content: buildReviewRetryPrompt(fieldNames, parseOpts),
          },
        ],
        onEvent: emit,
        progressLabel: "문서 점검 재시도",
      });
      tokenUsage = mergeTokenUsage(tokenUsage, retry.tokenUsage);
      review = parseSyllabusReviewJson(
        retry.text || "",
        fieldNames,
        parseOpts
      );
    }

    const safeReview = hideStrangeContacts(
      {
        summary: review.summary || "",
        overallLevel: review.overallLevel,
        items: (review.items || []).map((item) => ({
          field: String(item.field || "").trim(),
          level: item.level,
          comment: item.comment || "",
          suggestion: item.suggestion || "",
          quote: item.quote || "",
          exampleBefore: item.exampleBefore || "",
          exampleAfter: item.exampleAfter || "",
        })),
      },
      prompt
    );

    const cut = documentText !== target.text;
    const text = `${formatReviewAsChatText(safeReview)}${cut ? `\n\n${readUpTo(PROMPT_LIMITS.DOCUMENT_READ_CHARS)} 그 뒤는 점검하지 못했습니다.` : ""}`;

    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: true,
      tokenUsage,
    });

    return {
      skill: SKILL_IDS.DOCUMENT_REVIEW,
      provider,
      modelName,
      tokenUsage,
      text,
      review: safeReview,
      draft: null,
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }
};

/**
 * form-response-draft Skill — 양식 응답 필드 초안
 */
export const executeFormResponseDraftSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.formResponseDraft;
  const emit = typeof onEvent === "function" ? onEvent : () => {};

  emit("step", { message: "양식 응답 초안 준비 중..." });

  const writeMode = context.writeMode === "refine" ? "refine" : "create";
  const fillEmptyOnly = !!context.fillEmptyOnly;
  const formTitle = String(context.formTitle || context.label || "").trim();
  const boardName = String(context.boardName || "").trim();
  const allFields = Array.isArray(context.fields) ? context.fields : [];
  const targetIds = Array.isArray(context.targetFieldIds)
    ? context.targetFieldIds.map(String).filter(Boolean)
    : [];
  const targetSet = new Set(targetIds);
  const openFields = allFields.filter((f) => f && isFormResponseWritableType(f.type) && (targetSet.size === 0 || targetSet.has(String(f.fieldId))));
  // 결재·회람만 부탁하면 그 칸만 쓴다: 다른 칸까지 쓰라고 하면 모델이 묻지 않은 제목을 지어냈다(#1313, 화면이 보낸 칸 전부는 고른 칸이 아님).
  const writableFields = (!pickedSomeFields(allFields.filter((f) => f && isFormResponseWritableType(f.type)), targetSet) && peopleOnlyFields(openFields, context.userAsk || message)) || openFields;
  const userCandidates = Array.isArray(context.userCandidates) ? context.userCandidates : [];

  if (writableFields.length === 0) {
    // 응답 화면이 칸을 보내지 않은 요청이다. 내부 낱말 대신 무엇을 하면 되는지 말한다(#830).
    const err = new Error("이 화면에서 양식의 응답 칸을 읽지 못해 응답 초안을 만들지 않았습니다. 그 양식의 응답 화면을 연 뒤 다시 요청해 주세요.");
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  const currentResponses = context.currentResponses || context.responses || {};
  const sourceText = mergeContextSourceText(
    context,
    "",
    PROMPT_LIMITS.FORM_RESPONSE_DRAFT_SOURCE_CHARS || 12000
  );
  const userHint = truncateText(String(message || "").trim(), PROMPT_LIMITS.FORM_RESPONSE_DRAFT_USER_HINT_CHARS || 2000);
  const attachments = Array.isArray(context.attachments) ? context.attachments : [];
  const askFirst = asksFirst(context); // 빠진 사실은 쓰기 전에 묻기(alterFormResponseAsk.js)

  const hasCurrent = writableFields.some((f) => {
    const v = currentResponses[f.fieldId];
    if (v == null) return false;
    if (typeof v === "string") return !!v.trim();
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  });
  const hasDocTemplate = writableFields.some(
    (f) =>
      String(f?.type || "") === "docResponse" &&
      !!String(f.template || "").trim()
  );

  if (writeMode === "create" && !userHint && !sourceText && !hasImageAttachments(context)) {
    const err = new Error("초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요.");
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    throw err;
  }
  if (writeMode === "refine" && !hasCurrent && !hasDocTemplate && !userHint) {
    const err = new Error(
      "다듬을 응답이 없습니다. 필드에 내용을 쓰거나 요청을 입력해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    throw err;
  }

  const guidelines = await resolveFormResponseGuidelines(
    academyId,
    school,
    season,
    context
  );

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);

  const templateLimit = PROMPT_LIMITS.FORM_RESPONSE_DRAFT_TEMPLATE_CHARS || 12000;
  const pastExamples = context.noPastResponses ? "" : examplesSection(await loadOwnResponseExamples({ academyId, user, formId: context.formId, writableFields })); // 내 지난 응답으로 말투·형식 맞추기

  /** @type {Record<string, string>} fieldId → baseDocument for merge */
  const docResponseBases = {};
  /** @type {Record<string, string[]>} fieldId → 칸별로 지킬 값(다듬기의 지금 값, 재시도 때는 앞서 채운 값, #868) */
  const docResponseKeep = {};
  let anyDocSlots = false;
  let anyInferredSlots = false;
  const slottedDocs = new Set();

  const fieldBlocks = writableFields
    .map((f) => {
      const opts = Array.isArray(f.options) ? f.options : [];
      const cur = currentResponses[f.fieldId];
      const type = String(f.type || "");
      if (type === "docResponse") {
        const template = String(f.template || "").trim();
        const currentStr =
          typeof cur === "string"
            ? cur
            : cur == null
              ? ""
              : JSON.stringify(cur);
        // 「새로 작성」은 양식 원본(빈 기안문 표)에서 시작한다. 전에 채운 응답을 바탕으로 쓰면 작성 칸이 이미 채워져
        // 빈 칸이 공개 행 같은 엉뚱한 칸뿐이라, 표 안 제목·본문은 옛 값으로 남고 새 글이 공개 행에 들어갔다(#851).
        // 다듬기는 지금 응답을 양식의 작성 칸에 맞춰 칸별 값으로 읽고, 양식 원본에 칸별로 다시 넣는다(#868).
        const refine = docResponseRefinePlan({ writeMode, template, current: currentStr });
        const baseDocument = refine ? refine.base : pickDocResponseBase({ writeMode, template, current: currentStr });
        docResponseBases[String(f.fieldId)] = baseDocument;
        if (refine?.currentValues) docResponseKeep[String(f.fieldId)] = refine.currentValues;
        const slotDesc = describeDocResponseSlotsForPrompt(baseDocument);
        if (refine) slotDesc.list = describeRefineSlots(baseDocument, refine.currentValues, !!currentStr.trim()); // 맞추지 못한 옛 응답은 참고만(#2481)
        if (slotDesc.list) {
          anyDocSlots = true;
          slottedDocs.add(String(f.fieldId));
          if (slotDesc.inferred) anyInferredSlots = true;
        }
        // base64 로고 등은 프롬프트에서 자리만 남기고, 병합은 원본 base 사용
        const promptTemplate = redactImagesForPrompt(template);
        const promptBase = redactImagesForPrompt(baseDocument);
        return `- id=${f.fieldId} | type=${f.type} | label=${f.label || ""}
${docResponsePromptBlock({ handoff: !!context.aiTaskHandoff, slotted: !!slotDesc.list, template: promptTemplate, base: promptBase, limit: templateLimit })}
  writeSlots=
${slotDesc.list || "(작성 칸 없음 — 골격 유지하며 빈칸만 채우기)"}
  imageNote=본문의 <<KEEP_IMAGE_n>> 은 기존 로고/이미지 자리입니다. 절대 data:image나 base64로 다시 쓰지 마세요.`;
      }
      return `- id=${f.fieldId} | type=${f.type} | label=${f.label || ""}
  options=${opts.length ? JSON.stringify(opts) : "(없음)"}
  template=${truncateText(String(f.template || ""), 800) || "(없음)"}
  current=${truncateText(JSON.stringify(cur ?? null), 600)}${describePeopleForPrompt(f)}`;
    })
    .join("\n");

  const currentJson = truncateText(JSON.stringify(promptCurrentResponses(currentResponses, writableFields, !!context.aiTaskHandoff, slottedDocs), null, 2), PROMPT_LIMITS.FORM_RESPONSE_DRAFT_CURRENT_CHARS || 12000);

  const contentFields = allFields
    .filter((f) => f?.type === "content")
    .map(
      (f) =>
        `### ${f.label || "안내"}\n${truncateText(String(f.template || f.content || ""), 1500)}`
    )
    .join("\n\n");

  const candidatesText = userCandidates
    .slice(0, 80)
    .map((u) => `${u.userName}(${u.userId}) oid=${u.user}`)
    .join("\n");

  const typeRules = `타입별 출력 본문 규칙:
- text/textarea/date/time: 본문 raw 문자열
- docResponse: 아래 「작성 칸」규칙을 따르세요 (마크다운, html-app은 \`\`\`html-app 펜스)
- number/rating/scale/counter: JSON 숫자
- checkbox: JSON true/false
- select/radio: 옵션 문자열 그대로 (options에 있는 값만)
- multiSelect/multiDate: JSON 문자열 배열
- link: JSON {"url":"https://..."}
- userSelect: JSON {"user":"oid","userId":"...","userName":"..."} 또는 배열 (후보 목록에서만)
${PEOPLE_TYPE_RULES}
- file 필드는 출력하지 마세요.`;

  const inferredSlotNote = anyInferredSlots
    ? `- writeSlots에 \`(추론)\`이 붙은 항목은 빈칸 추정입니다. 해당 위치만 채우고 표·양식 골격을 다시 쓰지 마세요. 원하는 칸만 쓰려면 양식에 \`(작성)\`을 넣으세요.\n`
    : "";

  const docFillRules =
    hasDocTemplate || anyDocSlots
      ? `## docResponse(기안문) 작성 칸 채우기 (필수)
- 양식의 표·제목란·수신/경유/결재란·로고/이미지 골격은 절대 새로 쓰지 마세요.
- \`<table>\`·HTML·마크다운 표 전체를 FIELD에 넣지 마세요.
- 채울 자리: \`(작성)\`/\`(본문 작성)\`/\`(금액 작성)\`/\`(기입)\`/\`(입력)\`/\`(내용)\`/\`(이곳에 입력하세요.)\`, 또는 writeSlots의 추론 빈칸.
- **필수 출력**: writeSlots가 있으면 FIELD 본문에 <<<SLOT …>>>/<<<END_SLOT>>> 만 넣으세요.
<<<SLOT (작성)>>>
채운 짧은 문구
<<<END_SLOT>>>
<<<SLOT (본문 작성)>>>
채운 본문 마크다운
<<<END_SLOT>>>
- writeSlots에 적힌 칸을 빠짐없이, 양식에 나온 순서·표기(또는 라벨) 그대로 사용하세요.
${inferredSlotNote}${Object.keys(docResponseKeep).length ? "- `지금 값`이 붙은 칸은 바꿀 칸만 SLOT으로 쓰세요. 쓰지 않은 칸은 지금 값이 그대로 남습니다.\n" : ""}- <<KEEP_IMAGE_n>>·로고·기존 이미지를 data:image/base64로 출력하지 마세요. 첨부 사진은 참고만 하고 본문에 붙이지 마세요.
- 본문 자리에는 한 줄에 한 항목(1. → 가. → 1) 순서)으로 쓰고, 내역은 마크다운 표로 쓰세요(코드가 양식의 표로 바꿉니다). 결재 문서면 마지막 글 끝에 「끝.」을 쓰세요.
- 「견본 이름」「견본 날짜」 자리는 코드가 채우니 쓰지 마세요.
- 첨부 이미지·요청은 칸에 넣을 글의 근거로만 사용하세요.`
      : "";

  const writingRules = await formalWritingRules({ academyId, school, user, fields: allFields, about: `${formTitle} ${userHint} ${sourceText.slice(0, 1000)}` });
  const taskRules =
    writeMode === "refine"
      ? anyDocSlots
        ? `역할: 양식의 작성 칸(또는 추론 빈칸)만 채워 완성본을 만듭니다. 지정 필드만 출력하세요.`
        : `역할: 기존 응답(또는 양식 템플릿)을 요청에 맞게 다듬어/채워 완성본을 만듭니다. 지정 필드만 출력하세요.`
      : hasDocTemplate || anyDocSlots
        ? `역할: 요청·자료를 바탕으로 지정 필드 초안을 만듭니다. docResponse는 작성 칸/추론 빈칸만 <<<SLOT>>>으로 채우세요.`
        : `역할: 요청·자료를 바탕으로 지정 필드의 응답 초안을 만듭니다.`;

  // 날짜·금액처럼 글자로 확인되는 빠진 사실은 코드가 먼저 묻는다. 모델을 부르지 않는다(alterDocResponseFacts.js).
  const factGaps = askFirst && !hasImageAttachments(context) ? missingDocFacts(Object.entries(docResponseBases).filter(([id, base]) => !reworksDoc(writeMode, base, currentResponses[id])).map(([, base]) => base), `${userHint}\n${sourceText}\n${currentJson}`) : null;
  if (factGaps && !context.mayPass) return { skill: SKILL_IDS.FORM_RESPONSE_DRAFT, provider, modelName, tokenUsage: null, draft: null, ...askFirstReply(factGaps, formTitle) };
  const prompt = `당신은 학교 양식 응답 작성 보조입니다. 응답자가 바로 검토·수정할 필드 값만 작성합니다.

${taskRules}
${fillEmptyOnly ? "- 이미 값이 있는 필드는 건너뛰고 빈 칸만 채우세요." : ""}

## 작성 지침
${guidelines || defaultSkillGuide(SKILL_IDS.FORM_RESPONSE_DRAFT)}

${docFillRules}

${writingRules}
${anyDocSlots && !pastExamples ? proposalBodyNote(`${userHint} ${formTitle} ${sourceText.slice(0, 1000)}`) : ""}
## 양식
제목: ${formTitle || "(미지정)"}
보드: ${boardName || "(미지정)"}

## 안내 문서 (참고, 출력 금지)
${contentFields || "(없음)"}

## 작성 대상 필드
${fieldBlocks}

## 사용자 후보 (userSelect용)
${candidatesText || "(없음)"}

## ${typeRules}

${pastExamples}## 응답자 요청
${userHint || "(없음)"}

## 첨부·참고 자료
${sourceText || "(없음)"}

${IMAGE_HINT}

## 현재 응답 JSON (참고)
${currentJson || "{}"}

## 출력 형식 (필수)
필드마다 아래 블록을 반복하세요. 설명·머리말 없이 블록만 출력합니다.
<<<FIELD fieldId type=타입>>>
본문또는JSON
<<<END_FIELD>>>
- FIELD 바로 다음에 작성 대상의 id를 그대로 쓰세요. 예: <<<FIELD 19cf85ff-7393-4416-8799-d40d1630e07b type=text>>>
- \`id=\` 접두사·한국어 라벨을 FIELD 키로 쓰지 마세요.
- docResponse에 writeSlots가 있으면 FIELD 안에 <<<SLOT …>>>/<<<END_SLOT>>> 만 넣는 것이 필수입니다. 표·양식 HTML 전체를 쓰지 마세요.
- 본문에 <<<FIELD / <<<END_FIELD>>> 마커를 넣지 마세요.\n\n${firstRules(context)}`;

  emit("step", {
    message:
      writeMode === "refine"
        ? hasDocTemplate || anyDocSlots
          ? "AI가 양식 작성 칸을 채우고 있습니다..."
          : "AI가 응답을 다듬고 있습니다..."
        : "AI가 응답 초안을 작성하고 있습니다...",
  });

  const fieldMetaForParse = writableFields.map((f) => ({
    fieldId: String(f.fieldId),
    type: f.type,
    label: f.label,
    options: f.options,
    validation: f.validation,
    people: f.people,
  }));
  // 결재·회람은 요청에 사람이 있을 때만 쓰므로 빠져도 다시 묻지 않는다(#868).
  const targetFieldIds = writableFields.filter((f) => !isPeopleField(f)).map((f) => String(f.fieldId));
  const contentLimit = PROMPT_LIMITS.FORM_RESPONSE_DRAFT_CONTENT_CHARS || 14000;

  const applyParsedFields = (parsedByField) => {
    const byField = {};
    const slotViolations = [];
    const gaps = {};
    for (const [fid, val] of Object.entries(parsedByField || {})) {
      if (typeof val === "string") {
        const aiFill = truncateText(hideStrangeContacts(val, prompt), contentLimit);
        if (Object.prototype.hasOwnProperty.call(docResponseBases, fid)) {
          const base = String(docResponseBases[fid] || "");
          if (base.trim()) {
            const hasSlots = resolveDocResponseSlots(base).length > 0;
            const hasSlotFills =
              parseDocResponseSlotFills(aiFill).length > 0;
            if (
              hasSlots &&
              !hasSlotFills &&
              looksLikeFullDocRewrite(aiFill)
            ) {
              slotViolations.push(fid);
              continue;
            }
            const merged = mergeDocResponseTemplate(base, aiFill);
            if (merged.trim() === base.trim()) {
              if (hasSlots && !hasSlotFills) {
                slotViolations.push(fid);
              }
              continue;
            }
            if (!isAcceptableMergedDocResponse(base, merged)) continue;
            // 내부 표시가 남은 병합본은 반영하지 않는다(빠진 칸으로 알린다, #851).
            if (hasDocResponseMarkers(merged, base)) continue;
            // 모델이 쓰지 않은 칸은 지킬 값으로 채우고, 그래도 빈 작성 칸은 다시 묻는다(#868).
            byField[fid] = keepCurrentSlotValues(base, merged, docResponseKeep[fid]);
            const left = unfilledDocResponseSlots(byField[fid]);
            if (left.length) gaps[fid] = left;
          } else {
            const cleaned = sanitizeAiDocResponseFill(aiFill);
            if (!cleaned.trim() || isBrokenDocResponseImageDump(cleaned)) {
              continue;
            }
            byField[fid] = cleaned;
          }
        } else if (scrubDocResponseMarkers(aiFill).trim()) {
          // 글 칸에도 내부 표시(SLOT·(추론))가 남지 않게 지운다(#868).
          byField[fid] = scrubDocResponseMarkers(aiFill);
        }
      } else if (val != null) {
        byField[fid] = val;
      }
    }
    const missing = targetFieldIds.filter((id) => !(id in byField));
    return { byField, slotViolations, missing, gaps };
  };

  const systemInstruction = `You are Alter, a school form-response drafting assistant. Output ONLY <<<FIELD <fieldId> type=...>>> / <<<END_FIELD>>> blocks — no preamble. Put the exact field id from the prompt right after FIELD (e.g. <<<FIELD 19cf85ff-... type=text>>>). Do NOT write id= before the field id. Do not use Korean labels as ids. Follow field types and options strictly. For docResponse with writeSlots, you MUST use <<<SLOT …>>> fills inside the FIELD and MUST NOT rewrite the whole template or emit <table>/full HTML. Never output data:image or base64. Never drop logos/tables/수신·경유.`;

  let tokenUsage = null;
  try {
    let userContent = await buildMultimodalUserContent(prompt, attachments);
    const write = () => runEvaluationGeneration({
      provider,
      apiKey: academy.aiApiKey,
      modelName,
      profile,
      systemInstruction,
      messages: [{ role: "user", content: userContent }],
      onEvent: emit,
      progressLabel:
        writeMode === "refine"
          ? hasDocTemplate || anyDocSlots
            ? "작성 칸 채우는 중"
            : "응답 다듬는 중"
          : "응답 초안 작성 중",
    });
    let generated = await write();
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
    if (askFirst && asksNothing(generated.text)) {
      userContent = await buildMultimodalUserContent(prompt.replace(ASK_FIRST_RULE, ""), attachments);
      generated = await write();
      tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);
    }
    if (context.mayPass && passesToAgent(generated.text)) {
      logAIUsage(academyId, { user, provider, model: modelName, feature: profile.feature, success: true, tokenUsage });
      return { skill: SKILL_IDS.FORM_RESPONSE_DRAFT, tokenUsage, draft: null, text: "", passed: true };
    }
    const askItems = factGaps || (askFirst ? readAskFirst(generated.text) : null);
    if (askItems) {
      logAIUsage(academyId, { user, provider, model: modelName, feature: profile.feature, success: true, tokenUsage });
      return { skill: SKILL_IDS.FORM_RESPONSE_DRAFT, provider, modelName, tokenUsage, draft: null, ...askFirstReply(askItems, formTitle) };
    }
    const parsed = parseFormResponseDraftResponse(
      generated.text || "",
      fieldMetaForParse,
      userCandidates
    );

    let { byField, slotViolations, missing, gaps } = applyParsedFields(
      parsed.byField
    );
    const gapIds = Object.keys(gaps);
    // 재시도는 빈 칸만 쓰므로, 앞서 채운 칸을 지킬 값으로 넘긴다.
    for (const fid of gapIds) {
      docResponseKeep[fid] = readDocResponseSlotValues(docResponseBases[fid], byField[fid]) || docResponseKeep[fid];
    }

    if (missing.length > 0 || slotViolations.length > 0 || gapIds.length > 0) {
      emit("step", { message: "누락·형식 오류 필드를 다시 작성하는 중..." });
      const retryIds = [...new Set([...missing, ...slotViolations, ...gapIds])];
      const retryPrompt = `이전 출력이 불완전합니다. 아래 필드만 <<<FIELD <fieldId> type=...>>> / <<<END_FIELD>>> 블록으로 다시 출력하세요 (id= 접두사 금지). 다른 설명은 금지합니다.
- 누락 필드 id: ${missing.length ? missing.join(", ") : "(없음)"}
- 슬롯 위반 필드 id (표·양식 전체 재작성 금지, <<<SLOT …>>>/<<<END_SLOT>>> 만): ${
        slotViolations.length ? slotViolations.join(", ") : "(없음)"
      }
- 빈 작성 칸이 남은 필드: ${gapIds.length ? gapIds.map((id) => `${id} ${gaps[id].join(", ")}`).join(" / ") : "(없음)"} (이 칸만 SLOT 블록으로)
- 대상: ${retryIds.join(", ")}
- writeSlots가 있는 docResponse는 SLOT 블록만 넣으세요.`;
      const retried = await runEvaluationGeneration({
        provider,
        apiKey: academy.aiApiKey,
        modelName,
        profile,
        systemInstruction,
        messages: [
          { role: "user", content: userContent },
          { role: "assistant", content: String(generated.text || "") },
          { role: "user", content: retryPrompt },
        ],
        onEvent: emit,
        progressLabel: "누락 필드 재작성 중",
      });
      tokenUsage = mergeTokenUsage(tokenUsage, retried.tokenUsage);
      const parsedRetry = parseFormResponseDraftResponse(
        retried.text || "",
        fieldMetaForParse,
        userCandidates
      );
      const second = applyParsedFields(parsedRetry.byField);
      byField = { ...byField, ...second.byField };
    }

    if (Object.keys(byField).length === 0) {
      const rawPreview = String(generated.text || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
      const err = new Error(
        rawPreview
          ? `응답 초안 형식을 해석하지 못했습니다. 다시 시도해 주세요. (${rawPreview}…)`
          : "AI가 빈 응답을 반환했습니다. 이미지·요청을 단순화해 다시 시도해 주세요."
      );
      err.status = 502;
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }

    const checkNote = await settleFormalDraft({ academyId, fields: allFields, byField, bases: docResponseBases, user });
    const peopleNote = settlePeopleDrafts(writableFields, byField);
    const filledCount = Object.keys(byField).length;
    const filledTargets = targetFieldIds.filter((id) => id in byField).length;
    const gapsNote = docResponseGapsNote(
      writableFields
        .filter((f) => String(f.fieldId) in docResponseBases && typeof byField[String(f.fieldId)] === "string")
        .map((f) => ({ label: f.label, slots: unfilledDocResponseSlots(byField[String(f.fieldId)]), total: unfilledDocResponseSlots(docResponseBases[String(f.fieldId)]).length }))
    );
    const partialNote = (filledTargets < targetFieldIds.length ? ` (${filledTargets}/${targetFieldIds.length}개 필드만 반영)` : "") + gapsNote + checkNote + peopleNote;
    const summary =
      writeMode === "refine"
        ? hasDocTemplate || anyDocSlots
          ? `${filledCount}개 필드에 양식 내용을 채웠습니다.${partialNote}`
          : `${filledCount}개 필드 응답을 다듬었습니다.${partialNote}`
        : `${filledCount}개 필드 응답 초안을 만들었습니다.${partialNote}`;

    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: true,
      tokenUsage,
    });

    return {
      skill: SKILL_IDS.FORM_RESPONSE_DRAFT,
      provider,
      modelName,
      tokenUsage,
      text: summary,
      draft: {
        kind: "form-response",
        writeMode,
        fillEmptyOnly,
        byField,
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }
};


const OPTION_FIELD_TYPES = new Set(["select", "multiSelect", "radio"]);

const newFieldId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `f_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

/** 프롬프트용 현재 시각 (학교 시간대, YYYY-MM-DDTHH:mm) */
const formatKstDateTimeLocal = (date = new Date(), zone = DEFAULT_TIME_ZONE) => {
  const p = getZonedParts(date, zone);
  const pad = (n) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
};

/**
 * 초안 openAt/closeAt 파싱 → ISO. 타임존 없는 YYYY-MM-DDTHH:mm 은 학교 시각으로 해석(프롬프트의 기준 시각과 같은 시간대).
 * @returns {string}
 */
const normalizeDraftDateTime = (raw, zone = DEFAULT_TIME_ZONE) => {
  const str = String(raw || "").trim();
  if (!str) return "";
  const localMatch = str.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2})?(?:\.\d+)?$/
  );
  if (localMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(str)) {
    const d = zonedLocalToUtc(
      Number(localMatch[1]),
      Number(localMatch[2]),
      Number(localMatch[3]),
      Number(localMatch[4]),
      Number(localMatch[5]),
      zone
    );
    return Number.isNaN(d.getTime()) ? "" : d.toISOString();
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
};

const DEFAULT_DRAFT_WEEKDAY_SCHEDULE = {
  enabled: false,
  daysOfWeek: [1, 2, 3, 4, 5],
  startTime: "09:00",
  endTime: "18:00",
  endDayOffset: 0,
};

/**
 * 초안용 요일마다 — 형식 오류 시 enabled만 끄고 초안은 유지.
 */
const normalizeDraftWeekdaySchedule = (raw, { openAt, closeAt }) => {
  const fallback = { ...DEFAULT_DRAFT_WEEKDAY_SCHEDULE };
  if (!raw || typeof raw !== "object") return fallback;

  const daysOfWeek = [
    ...new Set(
      (Array.isArray(raw.daysOfWeek) ? raw.daysOfWeek : [])
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    ),
  ].sort((a, b) => a - b);

  const startTime =
    typeof raw.startTime === "string" && parseHhMm(raw.startTime.trim())
      ? raw.startTime.trim()
      : fallback.startTime;
  const endTime =
    typeof raw.endTime === "string" && parseHhMm(raw.endTime.trim())
      ? raw.endTime.trim()
      : fallback.endTime;
  const offsetRaw = Number(raw.endDayOffset);
  const endDayOffset =
    Number.isInteger(offsetRaw) && offsetRaw >= 0 && offsetRaw <= 14
      ? offsetRaw
      : fallback.endDayOffset;

  const base = {
    enabled: false,
    daysOfWeek: daysOfWeek.length ? daysOfWeek : fallback.daysOfWeek,
    startTime,
    endTime,
    endDayOffset,
  };

  if (!raw.enabled) return base;

  const start = parseHhMm(startTime);
  const end = parseHhMm(endTime);
  const openOk = !!openAt && !Number.isNaN(new Date(openAt).getTime());
  const closeOk = !!closeAt && !Number.isNaN(new Date(closeAt).getTime());
  const sameDayInvalid =
    endDayOffset === 0 &&
    start &&
    end &&
    end.hours * 60 + end.minutes <= start.hours * 60 + start.minutes;
  if (
    !daysOfWeek.length ||
    !start ||
    !end ||
    !openOk ||
    !closeOk ||
    sameDayInvalid
  ) {
    return base;
  }

  return { ...base, enabled: true, daysOfWeek };
};

/**
 * AI 활동 초안 JSON 파싱·검증
 * 형식: <<<JSON>>> ... <<<END>>>
 */
export const parseActivityDraftResponse = (text) => {
  let raw = unwrapOuterMarkdownFence(text);
  if (!raw) return null;

  const marker = raw.match(/<<<JSON>>>\s*([\s\S]*?)\s*(?:<<<END>>>|$)/i);
  if (marker) raw = marker[1].trim();
  else {
    const fence = raw.match(/```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```/i);
    if (fence) raw = fence[1].trim();
  }

  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
};

const DEFAULT_ACTIVITY_RUBRIC = {
  key: "default",
  title: "평가 루브릭",
  levels: [
    { label: "우수", description: "기대 수준을 충족하거나 뛰어남", points: 3 },
    { label: "보통", description: "기본 기대를 충족함", points: 2 },
    { label: "노력 필요", description: "추가 연습·지도가 필요함", points: 1 },
  ],
};

const RUBRIC_TARGET_TYPES = new Set([
  "textarea",
  "docResponse",
  "text",
  "file",
  "content",
]);

/** 필드가 가리키는 루브릭 참조를 새 id 목록으로 해석 */
const resolveRubricIdRefs = (f, rubricIdByRef) => {
  const refs = [];
  if (Array.isArray(f?.rubricIds)) refs.push(...f.rubricIds);
  if (f?.rubricId != null) refs.push(f.rubricId);
  if (Array.isArray(f?.rubricKeys)) refs.push(...f.rubricKeys);
  if (f?.rubricKey != null) refs.push(f.rubricKey);
  if (Array.isArray(f?.rubricTitles)) refs.push(...f.rubricTitles);
  if (f?.rubricTitle != null) refs.push(f.rubricTitle);
  if (Array.isArray(f?.rubricIndexes)) refs.push(...f.rubricIndexes);
  if (typeof f?.rubricIndex === "number") refs.push(f.rubricIndex);

  const ids = [];
  for (const ref of refs) {
    if (ref == null || ref === "") continue;
    const raw = String(ref).trim();
    const resolved =
      rubricIdByRef.get(raw) ||
      rubricIdByRef.get(raw.toLowerCase()) ||
      rubricIdByRef.get(`index:${raw}`);
    if (resolved && !ids.includes(resolved)) ids.push(resolved);
  }
  return ids;
};

const ACTIVITY_DRAFT_MAX_LINKS = 10;
const ACTIVITY_DRAFT_LINK_TITLE_CHARS = 80;

const sanitizeDraftHttpUrl = (raw) => {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
};

const normalizeDraftFieldLinks = (raw) => {
  if (!Array.isArray(raw)) return undefined;
  const out = [];
  for (const item of raw.slice(0, ACTIVITY_DRAFT_MAX_LINKS)) {
    const url = sanitizeDraftHttpUrl(
      item && typeof item === "object" ? item.url : item
    );
    if (!url) continue;
    const title = truncateText(
      String(item && typeof item === "object" ? item.title || "" : "").trim(),
      ACTIVITY_DRAFT_LINK_TITLE_CHARS
    );
    out.push(title ? { url, title } : { url });
  }
  return out.length ? out : undefined;
};

const emptyAccessGroups = () => ({
  manager: false,
  teacher: false,
  student: false,
});

const hasAnyAccessGroup = (groups) =>
  !!groups && FORM_MEMBER_GROUPS.some((id) => groups[id]);

/**
 * "board" | { groups }. 사람 users는 버림. parent는 대상에만 있고 켰을 때만 담는다.
 * @returns {"board"|{ groups: { manager: boolean, teacher: boolean, student: boolean, parent?: true } }|undefined}
 */
export const normalizeActivityDraftAccessSide = (raw, allowed = FORM_MEMBER_GROUPS) => {
  if (raw == null || raw === false) return undefined;
  if (raw === true || raw === "board") return "board";
  if (typeof raw === "string" && raw.trim().toLowerCase() === "board") {
    return "board";
  }
  const flags = emptyAccessGroups();
  const applyId = (id) => {
    const k = String(id || "")
      .trim()
      .toLowerCase();
    if (allowed.includes(k)) flags[k] = true;
  };
  if (Array.isArray(raw)) {
    raw.forEach(applyId);
  } else if (typeof raw === "object") {
    if (Array.isArray(raw.groups)) {
      raw.groups.forEach(applyId);
    } else if (raw.groups && typeof raw.groups === "object") {
      allowed.filter((id) => raw.groups[id]).forEach(applyId);
    } else {
      allowed.filter((id) => raw[id]).forEach(applyId);
    }
  } else {
    return undefined;
  }
  if (!hasAnyAccessGroup(flags)) return undefined;
  return { groups: flags };
};

/**
 * @returns {{ members?: object, writers?: object }|undefined}
 */
export const normalizeActivityDraftAccess = (raw) => {
  if (raw === "board") {
    return { members: "board", writers: "board" };
  }
  if (raw == null || typeof raw !== "object") return undefined;
  let members = normalizeActivityDraftAccessSide(raw.members);
  let writers = normalizeActivityDraftAccessSide(raw.writers, FORM_WRITER_GROUPS);
  if (
    members &&
    members !== "board" &&
    writers &&
    writers !== "board"
  ) {
    const next = emptyAccessGroups();
    for (const id of FORM_WRITER_GROUPS) {
      next[id] = !!(writers.groups[id] && members.groups[id]);
    }
    writers = hasAnyAccessGroup(next) ? { groups: next } : undefined;
  }
  if (!members && !writers) return undefined;
  return {
    ...(members ? { members } : {}),
    ...(writers ? { writers } : {}),
  };
};

/**
 * 필드·설정·루브릭을 에디터/저장 가능한 형태로 정규화.
 * assessment 모드에서는 rubrics를 만들고 필드 rubricIds에 연결한다.
 * @param {object} parsed
 * @param {{ formType?: string, zone?: string, known?: string }} [opts] known은 모델에 준 글. 거기 없는 연락처는 가린다.
 */
export const normalizeActivityDraft = (parsed = {}, opts = {}) => {
  const maxFields = PROMPT_LIMITS.ACTIVITY_DRAFT_MAX_FIELDS || 40;
  const maxContent = PROMPT_LIMITS.ACTIVITY_DRAFT_FIELD_CONTENT_CHARS || 12000;
  const formType = String(opts.formType || "general").trim();
  const safe = (value) => hideStrangeContacts(String(value || ""), opts.known || "");

  const title = truncateText(
    safe(parsed.title),
    PROMPT_LIMITS.ACTIVITY_DRAFT_TITLE_CHARS || 120
  ).trim();
  const description = truncateText(
    safe(parsed.description),
    PROMPT_LIMITS.ACTIVITY_DRAFT_DESCRIPTION_CHARS || 2000
  ).trim();

  const s = parsed.settings && typeof parsed.settings === "object"
    ? parsed.settings
    : {};
  let quizMode = !!s.quizMode;
  const rawRubrics = Array.isArray(parsed.rubrics) ? parsed.rubrics : [];
  let assessmentMode =
    !!s.assessmentMode ||
    formType === "assessment" ||
    rawRubrics.length > 0;
  if (quizMode && assessmentMode) {
    // 상호 배타 — 퀴즈 우선
    assessmentMode = false;
  }

  /** @type {Map<string, string>} */
  const rubricIdByRef = new Map();
  let rubrics = [];
  if (assessmentMode) {
    const source =
      rawRubrics.length > 0 ? rawRubrics : [DEFAULT_ACTIVITY_RUBRIC];
    rubrics = source.slice(0, 10).map((r, ri) => {
      const newId = newFieldId();
      const rTitle = truncateText(
        String(r?.title || `루브릭 ${ri + 1}`),
        120
      ).trim();
      const key = String(r?.key || r?.id || "").trim();
      if (key) {
        rubricIdByRef.set(key, newId);
        rubricIdByRef.set(key.toLowerCase(), newId);
      }
      rubricIdByRef.set(String(ri), newId);
      rubricIdByRef.set(`index:${ri}`, newId);
      if (rTitle) rubricIdByRef.set(rTitle.toLowerCase(), newId);
      const levels = Array.isArray(r?.levels) && r.levels.length > 0
        ? r.levels.slice(0, 8).map((lv, li) => ({
            id: newFieldId(),
            label: truncateText(String(lv?.label || `수준 ${li + 1}`), 80),
            description: truncateText(String(lv?.description || ""), 400),
            points:
              typeof lv?.points === "number" && Number.isFinite(lv.points)
                ? lv.points
                : undefined,
          }))
        : DEFAULT_ACTIVITY_RUBRIC.levels.map((lv) => ({
            id: newFieldId(),
            ...lv,
          }));
      return { id: newId, title: rTitle || `루브릭 ${ri + 1}`, levels };
    });
  }

  const defaultRubricIds = rubrics.length > 0 ? [rubrics[0].id] : [];
  const rawFields = Array.isArray(parsed.fields) ? parsed.fields : [];
  const fields = [];
  const rawOf = new Map();
  for (const f of rawFields.slice(0, maxFields)) {
    const { type } = readActivityFieldType(f); // 모르는 이름도 빠뜨리지 않고 읽는다(activityFieldType.js)
    const label = truncateText(
      safe(f?.label),
      200
    ).trim();
    if (!label && type !== "content" && type !== "docResponse") continue;

    const permission =
      f?.permission === "owner" ? "owner" : "respondent";
    let options = Array.isArray(f?.options)
      ? f.options.map((o) => String(o ?? "").trim()).filter(Boolean).slice(0, 30)
      : [];
    if (OPTION_FIELD_TYPES.has(type) && options.length === 0) {
      options = ["옵션 1", "옵션 2"];
    }
    if (!OPTION_FIELD_TYPES.has(type)) options = [];

    let content;
    if (type === "content" || type === "docResponse" || type === "aiChat") {
      content = normalizeDocumentDraftContent(
        truncateText(safe(f?.content), maxContent)
      );
    }

    const field = {
      _id: newFieldId(),
      label:
        label ||
        (type === "content"
          ? "안내"
          : type === "docResponse"
            ? "응답 문서"
            : type === "aiChat"
              ? "AI 챗봇"
              : "항목"),
      type,
      permission,
      visibleToRespondent:
        permission === "owner" ? !!f?.visibleToRespondent : false,
      required: !!f?.required,
      options,
      order: fields.length,
    };
    if (content !== undefined) field.content = content;
    if (type === "content" || type === "docResponse" || type === "aiChat") {
      const links = normalizeDraftFieldLinks(f?.links);
      if (links) field.links = links;
    }
    if (type === "approval") {
      field.approvalLine = {
        steps: [{ order: 0, label: "1차 승인", mode: "pick" }],
      };
    }
    if (type === "circulation") {
      field.circulation = { mode: "pick", users: [] };
    }
    if (typeof f?.points === "number" && Number.isFinite(f.points)) {
      field.points = Math.max(0, Math.min(100, f.points));
    }
    if (f?.correctAnswer !== undefined && f?.correctAnswer !== null) {
      field.correctAnswer = f.correctAnswer;
    }
    const gm = String(f?.gradingMethod || "");
    if (["none", "completion", "manual_score", "rubric"].includes(gm)) {
      field.gradingMethod = gm;
    }

    if (assessmentMode && rubrics.length > 0) {
      const linked = resolveRubricIdRefs(f, rubricIdByRef);
      if (field.gradingMethod === "rubric" || linked.length > 0) {
        field.gradingMethod = "rubric";
        field.rubricIds = linked.length > 0 ? linked : [...defaultRubricIds];
      }
    }

    fields.push(field);
    rawOf.set(field, f);
  }
  linkActivityFields(fields, rawOf);

  // 평가 모드인데 아무 필드도 루브릭에 안 묶였으면 적합한 필드에 기본 루브릭 지정
  if (assessmentMode && rubrics.length > 0) {
    const hasLinked = fields.some(
      (f) => f.gradingMethod === "rubric" && f.rubricIds?.length
    );
    if (!hasLinked) {
      let assigned = 0;
      for (const field of fields) {
        if (!RUBRIC_TARGET_TYPES.has(field.type)) continue;
        if (field.type === "content") continue;
        field.gradingMethod = "rubric";
        field.rubricIds = [...defaultRubricIds];
        assigned += 1;
        if (assigned >= 5) break;
      }
      // 그래도 없으면 첫 응답 필드에라도 연결
      if (assigned === 0 && fields.length > 0) {
        const target =
          fields.find((f) => f.type !== "content") || fields[0];
        target.gradingMethod = "rubric";
        target.rubricIds = [...defaultRubricIds];
      }
    }
  }

  if (!assessmentMode) {
    for (const field of fields) {
      if (field.gradingMethod === "rubric") delete field.gradingMethod;
      delete field.rubricIds;
    }
  }

  const openAt = normalizeDraftDateTime(s.openAt, opts.zone);
  const closeAt = normalizeDraftDateTime(s.closeAt, opts.zone);

  let requiredMode = !!s.requiredMode;
  let allowMultipleResponses = !!s.allowMultipleResponses;
  const wantsWeekday =
    s.weekdaySchedule &&
    typeof s.weekdaySchedule === "object" &&
    !!s.weekdaySchedule.enabled;
  if (wantsWeekday) {
    requiredMode = true;
    allowMultipleResponses = true;
  }

  const weekdaySchedule = normalizeDraftWeekdaySchedule(s.weekdaySchedule, {
    openAt,
    closeAt,
  });

  let requiredResponseCount =
    typeof s.requiredResponseCount === "number" &&
    Number.isFinite(s.requiredResponseCount)
      ? Math.max(1, Math.min(50, Math.floor(s.requiredResponseCount)))
      : 2;

  if (weekdaySchedule.enabled) {
    const est = estimateWeekdayOccurrenceCount({
      settings: {
        requiredMode: true,
        allowMultipleResponses: true,
        openAt,
        closeAt,
        weekdaySchedule,
      },
    }, opts.zone);
    if (est != null && est >= 1) {
      requiredResponseCount = Math.max(1, Math.min(50, est));
    }
  }

  const settings = {
    allowResubmit: !!s.allowResubmit,
    allowMultipleResponses,
    requiredMode,
    requiredResponseCount,
    openAt,
    closeAt,
    weekdaySchedule,
    quizMode,
    quizSettings: {
      scoreReveal: ["immediately", "afterGrading", "afterDeadline", "never"].includes(
        s.quizSettings?.scoreReveal
      )
        ? s.quizSettings.scoreReveal
        : "immediately",
      answerReveal: ["immediately", "afterDeadline", "never"].includes(
        s.quizSettings?.answerReveal
      )
        ? s.quizSettings.answerReveal
        : "afterDeadline",
      showWrongMarks: s.quizSettings?.showWrongMarks !== false,
    },
    assessmentMode,
    assessmentSettings: {
      revealOn: "finalized",
      finalEvaluation: { mode: "both" },
    },
    directInputMode: !!s.directInputMode,
    shareResponses: !!s.shareResponses,
    showOwnerFields: !!s.showOwnerFields,
    showOwnResponse: s.showOwnResponse !== false,
  };

  const access = normalizeActivityDraftAccess(parsed.access);

  return {
    title,
    description,
    fields,
    settings,
    rubrics,
    ...(access ? { access } : {}),
  };
};

/**
 * activity-draft Skill 실행 (보드 활동/양식 초안)
 */
export const executeActivityDraftSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.activityDraft;
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  // 프롬프트의 기준 시각, 받은 글의 시각 읽기, 회차 수 세기가 모두 이 학교 시간대 하나를 쓴다(저장하지 않은 학원은 서울 — 글자가 전과 같다).
  const zone = schoolTimeZone({ academy });

  emit("step", { message: "활동 양식 작성 준비 중..." });

  const writeMode = context.writeMode === "refine" ? "refine" : "create";
  // 채팅에서 온 요청은 형태가 비어 있다. 요청 말로 짐작해 설문·신청에 수업 안내를 넣지 않게 한다.
  const shape = activityShape(context.formType, saidActivityShape(message) || inferActivityFormType(message));
  const { formType, label: formTypeLabel } = shape;
  const material = writeMode === "create" ? await loadBoardMaterial({ academyId, user, boardId: context.boardId, wanted: wantedBasis(SKILL_IDS.ACTIVITY_DRAFT, context.basis) }) : "";
  const boardName = String(context.boardName || context.label || "").trim();

  const currentSnapshot = truncateText(
    JSON.stringify({
      title: context.currentTitle || "",
      description: context.currentDescription || "",
      fields: describeActivityLinks(context.currentFields),
      settings: context.currentSettings || {},
      rubrics: context.currentRubrics || [],
      access: context.currentAccess || undefined,
    }),
    PROMPT_LIMITS.ACTIVITY_DRAFT_CURRENT_CHARS || 14000
  );
  const sourceText = mergeContextSourceText(
    context,
    "",
    PROMPT_LIMITS.ACTIVITY_DRAFT_SOURCE_CHARS || 12000
  );
  const userHint = truncateText(
    String(message || "").trim(),
    PROMPT_LIMITS.ACTIVITY_DRAFT_USER_HINT_CHARS || 2000
  );
  const attachments = Array.isArray(context.attachments)
    ? context.attachments
    : [];

  if (
    writeMode === "create" &&
    !userHint &&
    !sourceText &&
    !hasImageAttachments(context)
  ) {
    const err = new Error(
      "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }
  if (
    writeMode === "refine" &&
    !String(context.currentTitle || "").trim() &&
    !(Array.isArray(context.currentFields) && context.currentFields.length) &&
    !userHint
  ) {
    const err = new Error(
      "다듬을 양식이 없습니다. 에디터에 내용을 쓰거나 요청을 입력해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }

  const guidelines = await resolveActivityGuidelines(
    academyId,
    school,
    season,
    context
  );

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);

  const fieldCatalog = `허용 필드 type (정확히 이 값만):
text, textarea, number, date, multiDate, time, file, select, multiSelect, checkbox, radio, userSelect, rating, scale, counter, approval, circulation, link, content, docResponse, aiChat, signature, drawing, location
- select/multiSelect/radio 는 options: string[] 필수
- signature: 응답자 손글씨 서명(동의서·확인서). drawing: 응답자가 펜으로 그려 내는 그림. location: 응답자가 지도에서 고르는 위치. 세 유형은 설정값 없이 label만 둔다.
- content: 읽기 전용 안내 마크다운(제목·목록·표 등). 기본은 일반 마크다운.
- docResponse: 학생이 마크다운 에디터에서 편집하는 응답 템플릿. 기본은 일반 마크다운 초안(빈칸·소제목·안내 문구).
- aiChat: 학생용 학습 챗봇. content에 지침, links에 참고 URL. 교사가 AI 권한이 있을 때만 사용.
- html-app(\`\`\`html-app ... \`\`\`)은 제출이 필요 없는 데모·게임·시각 효과일 때만 content에 사용. docResponse에는 교사가 명시적으로 요청한 경우에만.
- 중요: html-app 안의 입력값·퀴즈 점수는 양식 제출 데이터에 저장되지 않습니다. 수집·채점이 필요하면 반드시 text/textarea/radio/select/number 등 일반 필드를 만드세요.
- approval 은 approvalLine을 넣지 마세요(서버가 기본값 부여)
- circulation 은 circulation 설정을 넣지 마세요(서버가 기본 지정 회람을 부여)
- quizMode 와 assessmentMode 는 동시에 true 금지
- 퀴즈(quizMode true): 고르는 문항(select/radio/multiSelect)·number마다 "correctAnswer"(options에 쓴 보기 글 그대로, multiSelect는 배열)와 "points"를 넣으세요. 정답이 하나로 정해지는 문항만 만들고, 정답 보기의 자리를 문항마다 바꾸세요.${writeMode === "create" && formType === "quiz" ? QUIZ_CHECKS_RULE : ""}
- 평가 활동(assessmentMode true 또는 활동 형태가 평가):
  · rubrics 배열에 루브릭을 정의하세요. 각 항목: { "key": "r1", "title": "...", "levels": [{ "label", "description", "points" }] }
  · 채점할 필드에 "gradingMethod": "rubric" 과 "rubricKeys": ["r1"] (또는 rubricIndexes: [0]) 를 넣으세요.
  · 루브릭이 비어 있으면 서버가 기본 루브릭을 만들고 서술형/응답 문서 필드에 연결합니다.
- 설정 키: allowResubmit, allowMultipleResponses, requiredMode, requiredResponseCount, openAt, closeAt, weekdaySchedule{enabled, daysOfWeek, startTime, endTime, endDayOffset}, quizMode, quizSettings{scoreReveal,answerReveal,showWrongMarks}, assessmentMode, directInputMode, shareResponses, showOwnerFields, showOwnResponse
- allowResubmit 와 allowMultipleResponses 는 동시에 true 가능. allowResubmit=true 이면 응답자가 제출한 건을 수정·삭제할 수 있음(복수 응답이면 건별).
- permission: respondent(제출자 작성) | owner(관리자 필드). 관리자 전용 항목은 owner.
- content/docResponse 에 links: [{ "url": "https://...", "title": "선택 제목" }] (http/https만, 최대 10). attachments(파일 키)는 출력하지 마세요 — 교사가 빌더에서 업로드합니다.
- 양식 멤버·작성 권한은 settings가 아니라 루트 access. "board" 또는 { "groups": ["student"] } (manager|teacher|student, members에는 parent도). 사람 id/userId는 넣지 마세요. writers 그룹은 members 그룹의 부분집합. 생략 시 새 작성은 보드와 동일, 다듬기는 현재 값 유지.
- weekdaySchedule.daysOfWeek: 0=일 … 6=토 (월요일=1). startTime/endTime은 HH:mm (${zone}). endDayOffset은 출제일로부터 며칠 뒤 마감인지(0=당일, 최대 14).
- 반복·매주·요일마다 제출 요청:
  · 필드로 회차/주차를 만들지 마세요(예: 「1주차」「제출 요일」 select/radio 금지).
  · openAt·closeAt(기간) + weekdaySchedule.enabled=true 로 설정하세요.
  · 이 경우 requiredMode=true, allowMultipleResponses=true 필수. allowResubmit는 별개(회차 제출을 고치게 하려면 true).
  · 회차 시각이 없으면 startTime="09:00", endTime="23:59", endDayOffset=0.
  · 「매주 월요일 내고 수요일까지」처럼 N일 숙제면 daysOfWeek에 출제일만 넣고 endDayOffset=2.
  · openAt/closeAt은 ISO 8601 또는 YYYY-MM-DDTHH:mm (${zone === DEFAULT_TIME_ZONE ? "KST" : zone} 의미). 「오늘부터 N주/한달」은 아래 기준 시각으로 계산.
  · requiredResponseCount는 대략 넣거나 생략 가능(서버가 기간·요일로 보정).${ACTIVITY_LINK_RULE}`;

  const preferFieldsRule = `필드 우선순위:
1) 답·선택·점수·참석 여부 등 제출이 필요한 항목 → text/textarea/radio/select/multiSelect/checkbox/number/rating/scale 등 일반 필드
2) 읽기 안내 → content (일반 마크다운)
3) 긴 서술·보고서형 응답 → docResponse (편집용 마크다운 템플릿)
4) html-app → 제출 불필요한 체험/데모일 때만 (기본 사용 금지). 교사 요청에 "게임/테트리스/인터랙티브 HTML" 등이 있을 때만.`;

  const taskRules =
    writeMode === "refine"
      ? `역할: 기존 활동 양식을 요청대로 고쳐 완성본 JSON을 만듭니다.
- 요청이 특정 부분(설명 한 줄, 마감, 문항 하나 등)을 말하면 그 부분만 바꾸세요. 말하지 않은 문항·보기·설정·설명 문장은 현재 값을 글자 그대로 옮기세요(문항을 빼거나 "기존 문항" 같은 자리표시로 바꾸지 마세요).
- 요청이 전반적인 다듬기일 때만 기존 의도를 유지하며 필드·설정을 개선하세요.
- ${preferFieldsRule}
- 불필요하게 content/docResponse를 html-app으로 바꾸지 마세요.
- 결과는 고친 완성본 JSON 하나만 출력하세요.`
      : `역할: 요청·자료를 바탕으로 새 활동 양식 JSON 초안을 만듭니다.
- 아래 「활동 형태」에 맞는 필드·설정을 구성하세요.
- ${preferFieldsRule}
- 퀴즈/설문/신청은 객관식·단답 등 일반 필드 중심으로 구성하세요.
- 근거 없는 사실·개인정보·민감정보는 넣지 마세요.`;

  const kstNow = formatKstDateTimeLocal(new Date(), zone);

  const askTurn = { what: "활동", writeMode, sourceText, attachments };
  const prompt = `당신은 학교 보드 활동(양식) 작성 보조입니다. 교사가 에디터에서 바로 검토·반영할 JSON 초안만 작성합니다.

${taskRules}

## 작성 지침
${guidelines || defaultSkillGuide(SKILL_IDS.ACTIVITY_DRAFT)}

## 활동 형태
${formTypeLabel}
${
  formType === "interactive"
    ? "- 이 형태는 체험용 도구를 포함할 수 있지만, 기록·제출이 필요하면 일반 필드를 함께 두세요. html-app만으로 답을 받지 마세요."
    : formType === "assessment"
      ? "- 평가 활동입니다. assessmentMode를 true로 두고, rubrics를 정의한 뒤 채점 대상 필드에 gradingMethod=rubric 과 rubricKeys로 연결하세요."
      : "- 이 형태에서는 html-app을 기본으로 쓰지 마세요. 교사가 명시할 때만 예외적으로 추가하세요."
}${writeMode === "create" ? activityShapeGuide(formType, context.mustHave) : ""}

## 보드
${boardName || "(미지정)"}

## 기준 시각 (${zone})
${kstNow} (오늘 — 「오늘부터」「이번 주」 등 상대 기간은 이 시각 기준으로 계산)

## 필드·설정 스키마
${fieldCatalog}

${writeMode === "refine" ? "" : activityFullnessRules(formType) + activityExemplarNote(formType)}

## 교사 요청
${userHint || "(없음)"}

## 첨부·참고 자료
${sourceText || "(없음)"}${materialSection(material)}

${IMAGE_HINT}

## 현재 양식 (참고)
${currentSnapshot}

## 출력 형식 (필수)
<<<JSON>>>
{
  "title": "활동 제목",
  "description": "활동 목적을 한두 문장으로",
  "fields": [
    {
      "label": "안내",
      "type": "content",
      "content": "(활동 목적에 맞는 안내 마크다운. 필요 없으면 이 필드를 빼세요)"
    },
    {
      "label": "항목 라벨",
      "type": "textarea",
      "required": true,
      "permission": "respondent",
      "options": [],
      "content": "",
      "links": [{ "url": "https://example.com", "title": "참고" }],
      "gradingMethod": "rubric",
      "rubricKeys": ["r1"]
    }
  ],
  "access": {
    "members": "board",
    "writers": "board"
  },
  "settings": {
    "allowResubmit": false,
    "allowMultipleResponses": false,
    "requiredMode": false,
    "requiredResponseCount": 2,
    "openAt": "",
    "closeAt": "",
    "weekdaySchedule": {
      "enabled": false,
      "daysOfWeek": [1, 2, 3, 4, 5],
      "startTime": "09:00",
      "endTime": "18:00",
      "endDayOffset": 0
    },
    "quizMode": ${formType === "quiz" ? "true" : "false"},
    "quizSettings": {
      "scoreReveal": "immediately",
      "answerReveal": "afterDeadline",
      "showWrongMarks": true
    },
    "assessmentMode": ${formType === "assessment" ? "true" : "false"},
    "directInputMode": false,
    "shareResponses": false,
    "showOwnerFields": false,
    "showOwnResponse": true
  },
  "rubrics": [
    {
      "key": "r1",
      "title": "평가 루브릭",
      "levels": [
        { "label": "우수", "description": "", "points": 3 },
        { "label": "보통", "description": "", "points": 2 },
        { "label": "노력 필요", "description": "", "points": 1 }
      ]
    }
  ]
}
<<<END>>>
- 설명·머리말 없이 위 형식만 출력하세요.
- fields는 1개 이상이어야 합니다.
- 평가가 아니면 assessmentMode=false, rubrics=[], gradingMethod/rubricKeys를 생략하세요.
- 기본은 일반 응답 필드입니다. html-app은 예외적으로만 쓰고, 쓸 경우 HTML/JS는 \`\`\`html-app 펜스 안에만 넣으세요.${topicAskRule(context, askTurn)}`;

  emit("step", {
    message:
      writeMode === "refine"
        ? "AI가 활동 양식을 다듬고 있습니다..."
        : "AI가 활동 양식 초안을 작성하고 있습니다...",
  });

  let tokenUsage = null;
  try {
    const userContent = await buildMultimodalUserContent(prompt, attachments);
    const generated = await runEvaluationGeneration({
      provider,
      apiKey: academy.aiApiKey,
      modelName,
      profile,
      systemInstruction: ACTIVITY_DRAFT_SYSTEM,
      messages: [{ role: "user", content: userContent }],
      onEvent: emit,
      progressLabel:
        writeMode === "refine" ? "활동 양식 다듬는 중" : "활동 양식 초안 작성 중",
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);

    const asked = topicAsk(context, askTurn, { record: () => logAIUsage(academyId, { user, provider, model: modelName, feature: profile.feature, success: true, tokenUsage }), text: generated.text, skill: SKILL_IDS.ACTIVITY_DRAFT, provider, modelName, tokenUsage });
    if (asked) return asked;
    const parsed = parseActivityDraftResponse(generated.text || "");
    if (!parsed) {
      const err = new Error(
        "활동 초안 형식을 해석하지 못했습니다. 다시 시도해 주세요."
      );
      err.status = 502;
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    let draft = normalizeActivityDraft(parsed, { formType, zone, known: prompt });
    // 설문은 겹치는 문항·섞인 척도를 코드로 세고, 있으면 한 번만 고쳐 쓰게 한다(2026-12-11 실측: 같은 '전반 만족'
    // 문항 두 개). 고친 결과는 문제가 줄고 문항이 줄지 않았을 때만 받는다. 실패하면 처음 초안을 쓴다.
    const repair = activityRepairRequest(draft, formType);
    if (repair) {
      try {
        emit("step", { message: draft.settings?.quizMode ? "퀴즈 정답이 모두 있는지 확인하고 있습니다..." : "설문 문항이 겹치지 않는지 확인하고 있습니다..." });
        const fixed = await runEvaluationGeneration({
          provider,
          apiKey: academy.aiApiKey,
          modelName,
          profile,
          systemInstruction: ACTIVITY_DRAFT_SYSTEM,
          messages: [
            { role: "user", content: userContent },
            { role: "assistant", content: generated.text || "" },
            { role: "user", content: repair },
          ],
          onEvent: emit,
          progressLabel: draft.settings?.quizMode ? "퀴즈 정답 확인 중" : "설문 문항 확인 중",
        });
        tokenUsage = mergeTokenUsage(tokenUsage, fixed.tokenUsage);
        const fixedParsed = parseActivityDraftResponse(fixed.text || "");
        const fixedDraft = fixedParsed ? normalizeActivityDraft(fixedParsed, { formType, zone, known: prompt }) : null;
        if (
          fixedDraft?.fields.length >= draft.fields.length &&
          activityDraftProblems(fixedDraft, formType).length <
            activityDraftProblems(draft, formType).length
        ) {
          draft = fixedDraft;
        }
      } catch {
        // 고쳐 쓰기는 덤이다.
      }
    }
    if (!draft.fields.length) {
      const err = new Error("생성 가능한 활동 필드가 없습니다. 다시 시도해 주세요.");
      err.status = 502;
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    if (writeMode === "create") draft = withQuizPoints(draft);
    if (!draft.title) draft.title = String(context.currentTitle || "").trim() || shape.nameOf(draft);

    const summary =
      writeMode === "refine"
        ? `「${draft.title}」 활동 양식을 다듬었습니다.`
        : [`「${draft.title}」 ${shape.nameOf(draft)} 초안을 만들었습니다.`, syllabusCourseInfoNote(formType, message), quizAnswerNote(draft), quizChecksNote(parsed)]
            .filter(Boolean)
            .join(" ");

    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: true,
      tokenUsage,
    });

    return {
      skill: SKILL_IDS.ACTIVITY_DRAFT,
      provider,
      modelName,
      tokenUsage,
      text: summary,
      draft: {
        kind: "activity",
        writeMode,
        formType: shape.of(draft),
        title: draft.title,
        description: draft.description,
        fields: draft.fields,
        settings: draft.settings,
        rubrics: draft.rubrics,
        ...(draft.access ? { access: draft.access } : {}),
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }
};

/**
 * form-draft Skill 실행 (관리자 양식 문서 초안)
 */
export const executeFormDraftSkill = async ({
  academyId,
  user,
  academy,
  season,
  school,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.formDraft;
  const emit = typeof onEvent === "function" ? onEvent : () => {};

  if (!isOwnerOrAnySchoolManager(user)) {
    const err = new Error(PERMISSION_DENIED);
    err.status = 403;
    err.code = PERMISSION_DENIED;
    throw err;
  }

  emit("step", { message: "양식 문서 작성 준비 중..." });

  const writeMode = context.writeMode === "refine" ? "refine" : "create";
  const currentTitle = String(
    context.currentTitle || context.title || ""
  ).trim();
  const currentBlocks = Array.isArray(context.currentBlocks)
    ? context.currentBlocks
    : Array.isArray(context.blocks)
      ? context.blocks
      : [];
  const setup = readFormSetup(context, { refine: writeMode === "refine", blocks: currentBlocks }); // 카드에서 고른 형태와 스타일
  // 채팅에서 온 새 양식 요청은 종류가 비어 있다. 요청 말로 짐작한다(그래프는 출력 양식에서만 된다).
  const formType = resolveFormDraftType(
    setup.formType || context.formType || (context.writeMode === "refine" ? "" : inferFormDraftType(message))
  );
  const formTypeLabel = FORM_DRAFT_TYPE_LABELS[formType];

  // 다듬기는 큰 양식도 모든 블록 id가 보이고 요청과 맞는 블록은 셀까지 보이게 한다(#725).
  const currentSnapshot =
    writeMode === "refine"
      ? refineFormSnapshot(currentBlocks, message, PROMPT_LIMITS.FORM_DRAFT_CURRENT_CHARS || 18000)
      : truncateText(
          JSON.stringify(compactFormSnapshot(currentBlocks)),
          PROMPT_LIMITS.FORM_DRAFT_CURRENT_CHARS || 18000
        );
  const sourceText = mergeContextSourceText(
    context,
    "",
    PROMPT_LIMITS.FORM_DRAFT_SOURCE_CHARS || 12000
  );
  const userHint = truncateText(
    String(message || "").trim(),
    PROMPT_LIMITS.FORM_DRAFT_USER_HINT_CHARS || 2000
  );
  const attachments = Array.isArray(context.attachments)
    ? context.attachments
    : [];

  if (
    writeMode === "create" &&
    !userHint &&
    !sourceText &&
    !hasImageAttachments(context)
  ) {
    const err = new Error(
      "초안에 쓸 정보를 입력하거나 파일을 첨부해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.NEEDS_INPUT;
    throw err;
  }
  if (writeMode === "refine" && !currentBlocks.length && !userHint) {
    const err = new Error(
      "다듬을 양식이 없습니다. 에디터에 내용을 쓰거나 요청을 입력해 주세요."
    );
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    throw err;
  }

  const guidelines = await resolveFormDraftGuidelines(
    academyId,
    school,
    season,
    context
  );

  let seasonsForCatalog = [];
  let signLabels = [];
  let itemLabels = [];
  try {
    if (school?._id) {
      seasonsForCatalog = await Season(academyId)
        .find({ school: school._id })
        .select("term subjects formEvaluation")
        .lean();
      signLabels = ((await loadSetting(academyId, school._id))?.signs || []).map((sign) => sign.label);
      itemLabels = (await School(academyId).findById(school._id).select("subjectItems.labels").lean())?.subjectItems?.labels || [];
    }
  } catch (err) {
    logger.warn(`form-draft: season catalog lookup failed: ${err.message}`);
    seasonsForCatalog = [];
  }
  const catalog = buildFormDraftDataCatalog(school, seasonsForCatalog, signLabels, itemLabels);

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);

  const chartHint =
    formType === "print"
      ? `
- chart(그래프, 출력 양식만): data = { chartType, title, source, categoryField, series, aggregate, filters, sort, palette, height, valueLabels, showLegend, showGrid, smooth, showTable, unit, min, max, width }
  - chartType: bar(세로 막대)|barHorizontal(가로 막대)|barStacked(누적 막대)|line(꺾은선)|area(영역)|pie(원)|donut(도넛)|radar(방사형, 항목 3개 이상)
  - source: 카탈로그 반복 값(예: 학교ID//evaluation). categoryField: 항목이 될 필드(예: 교과, 학년도). series: [{ "field": "1쿼터/점수", "label": "1쿼터" }] 최대 4개, pie·donut은 1개
  - 필드는 source 아래 location의 끝 이름만 쓰세요. 점수처럼 숫자인 필드를 series로, 등급 분포는 aggregate=count.
  - aggregate: avg|sum|max|min|count, sort: original|label|valueDesc|valueAsc, filters: [{ "by": "학년도", "operator": "===", "value": "2025" }]
  - palette: default(여러 색)|blue(파랑 계열)|gray(흑백), height: small|medium|large, valueLabels: none|auto|all, unit(예: 점), min/max(예: 0, 100), width(25|30|40|50|60|70|75|100, %)
  - 그래프는 학생 한 명의 데이터로 그려집니다. 수정할 때는 updateBlockData의 patch에 바꿀 값만 넣으세요.`
      : "";

  const schemaHint = `허용 블록 type: paragraph, table, divider${
    formType === "print" ? ", chart" : ""
  }. image는 만들지 마세요.${chartHint}
표 셀 type: paragraph, data, time, timeRange, checkbox, input, select
- timeRange: timeRangeStart, timeRangeEnd (HH:mm), timeRangeDisplayText(교시명)
- checkbox: name이 저장 키
- input: id가 저장 키, name은 라벨, required
- data: dataText 배열. DATA는 { "tag": "DATA", "location": "카탈로그 경로" }
- 표 반복: dataRepeat { by, index, max }, dataFilter/dataOrFilter/dataCellFilter, dataOrder
- 셀 스타일: backgroundColor(#hex 또는 rgb/rgba), fontSize(10-36px), fontWeight(400|500|600|700), align(left|center|right), isHeader, borderWidth(0-8), borderColor, borderStyle(solid|none|dashed|dotted)
- 표는 최대 24행 × 10열, 블록은 최대 20개. 셀 본문은 최대 2000자.`;

  const taskRules =
    writeMode === "refine"
      ? `역할: 기존 양식에서 요청된 부분만 고칩니다.
- 출력은 ops 배열만. 요청하지 않은 블록·셀·id는 건드리지 마세요.
- 스타일은 요청한 칸만 패치하세요. 요청이 없으면 기존 스타일을 유지하세요.
- 없는 blockId/row/col은 넣지 마세요. 새 행·열의 칸 내용은 addRow·addColumn의 cells에 왼쪽(위)부터 넣고, 비워 둘 칸은 ""로 두세요. after를 빼면 맨 끝에 붙습니다.
- 강의계획서 input 셀의 기존 id는 변경하지 마세요.
- image 블록은 삭제하지 마세요.`
      : `역할: 요청·자료를 바탕으로 새 양식 문서 JSON을 만듭니다.
- ${formTypeLabel} 유형에 맞는 표·셀을 구성하세요.
- 빈 뼈대·한 줄짜리 칸으로 끝내지 마세요. 실제 문서 분량으로 작성하세요.
- 머리 칸과 줄 이름 칸을 적는 칸과 구분하세요.
- 근거 없는 사실·개인정보·민감정보 값을 채워 넣지 마세요. 쓰는 사람이 자기 이름·학번을 적는 빈칸은 두세요(별칭·기호로 바꾸지 마세요).
- 데이터 연결은 아래 카탈로그에 있는 location만 쓰세요.`;

  const outputFormat =
    writeMode === "refine"
      ? `## 출력 형식 (필수)
<<<JSON>>>
{
  "writeMode": "refine",
  "formType": "${formType}",
  "title": "제목(바꿀 때만)",
  "ops": [
    { "op": "updateCell", "blockId": "기존id", "row": 0, "col": 1, "patch": { "data": { "text": "새 문구" }, "backgroundColor": "#eef2ff", "fontWeight": 600 } },
    { "op": "setDataText", "blockId": "기존id", "row": 0, "col": 2, "dataText": [{ "tag": "DATA", "location": "학교ID//archive//기록//필드" }] },
    { "op": "updateBlockData", "blockId": "기존id", "patch": { "dataRepeat": { "by": "학교ID//evaluation", "index": 1, "max": 20 } } },
    { "op": "addRow", "blockId": "기존id", "after": 3, "cells": ["새 행 첫 칸 글", { "type": "input", "name": "입력 칸 이름" }] },
    { "op": "addColumn", "blockId": "기존id", "after": 2, "cells": ["새 열 머리글", ""] },
    { "op": "addBlock", "afterId": "기존id(맨 위에 넣을 때는 \"top\")", "block": { "type": "paragraph", "data": { "text": "안내" } } },
    { "op": "removeBlock", "blockId": "기존id" }
  ]
}
<<<END>>>
- 설명·머리말 없이 위 형식만 출력하세요.
- 요청과 관련 없는 op는 넣지 마세요.`
      : `## 출력 형식 (필수)
<<<JSON>>>
{
  "writeMode": "create",
  "formType": "${formType}",
  "title": "양식 제목",
  "blocks": [
    { "id": "b1", "type": "paragraph", "data": { "text": "제목과 안내를 문장으로 충분히 작성" } },
    {
      "id": "b2",
      "type": "table",
      "data": {
        "columns": [1, 1, 1],
        "table": [
          ["# 교시", "# 월", "# 비고"],
          ["## 1교시", "[check 월1]", "[input 비고]"]
        ]
      }
    }
  ]
}
<<<END>>>
- 설명·머리말 없이 위 형식만 출력하세요.
- 블록마다 고유 id를 넣으세요.
${SHORT_CELL_HINT}`;

  const askTurn = { what: "양식", writeMode, sourceText, attachments };
  const prompt = `당신은 학교 관리자 양식(시간표·강의계획서·출력 문서) 작성 보조입니다. 에디터에서 바로 검토·반영할 JSON만 작성합니다.

${taskRules}

## 작성 지침
${guidelines || defaultSkillGuide(SKILL_IDS.FORM_DRAFT)}

## 양식 유형
${formTypeLabel}
${formDraftTypeRules(formType)}${setup.note(formType)}

## 스키마
${schemaHint}

## 내부 데이터 연결 카탈로그
${catalog.catalogText}

## 교사 요청
${userHint || "(없음)"}

## 첨부·참고 자료
${sourceText || "(없음)"}

${IMAGE_HINT}

## 현재 양식 (compact, 셀 스타일 포함·화이트리스트)
${currentSnapshot || "(비어 있음)"}

${outputFormat}${topicAskRule(context, askTurn)}`;

  emit("step", {
    message:
      writeMode === "refine"
        ? "AI가 양식 문서를 다듬고 있습니다..."
        : "AI가 양식 문서 초안을 작성하고 있습니다...",
  });

  let tokenUsage = null;
  try {
    const userContent = await buildMultimodalUserContent(prompt, attachments);
    const generated = await runEvaluationGeneration({
      provider,
      apiKey: academy.aiApiKey,
      modelName,
      profile,
      systemInstruction: `You are Alter, a school admin form-document drafting assistant. Output only <<<JSON>>> / <<<END>>> with valid JSON. For refine mode output ops only; never rewrite untouched cells. Use DATA locations only from the catalog. Do not create image blocks.`,
      messages: [{ role: "user", content: userContent }],
      onEvent: emit,
      progressLabel:
        writeMode === "refine"
          ? "양식 문서 다듬는 중"
          : "양식 문서 초안 작성 중",
    });
    tokenUsage = mergeTokenUsage(tokenUsage, generated.tokenUsage);

    const asked = topicAsk(context, askTurn, { record: () => logAIUsage(academyId, { user, provider, model: modelName, feature: profile.feature, success: true, tokenUsage }), text: generated.text, skill: SKILL_IDS.FORM_DRAFT, provider, modelName, tokenUsage });
    if (asked) return asked;
    const parsed = parseFormDraftResponse(generated.text || "");
    if (!parsed) {
      const err = new Error(
        "양식 초안 형식을 해석하지 못했습니다. 다시 시도해 주세요."
      );
      err.status = 502;
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    const normalizeOptions = {
      formType,
      writeMode,
      currentBlocks,
      currentTitle,
      allowedLocations: catalog.allowedLocations,
      allowedRepeatBy: catalog.allowedRepeatBy,
    };
    let draft = normalizeFormDraft(parsed, normalizeOptions);
    // 이름 없는 칸, 작성자·기간 칸 없음, 안내문과 표 어긋남이 있으면 한 번만 고쳐 쓰게 한다(2026-12-11 실측).
    // 고친 결과가 더 나을 때만 받고, 실패하면 처음 초안을 쓴다.
    const repair = formRepairRequest(draft);
    if (repair) {
      try {
        emit("step", { message: "양식 칸과 안내문을 다시 확인하고 있습니다..." });
        const fixed = await runEvaluationGeneration({
          provider,
          apiKey: academy.aiApiKey,
          modelName,
          profile,
          systemInstruction: `You are Alter, a school admin form-document drafting assistant. Output only <<<JSON>>> / <<<END>>> with valid JSON. Use DATA locations only from the catalog. Do not create image blocks.`,
          messages: [
            { role: "user", content: userContent },
            { role: "assistant", content: generated.text || "" },
            { role: "user", content: repair },
          ],
          onEvent: emit,
          progressLabel: "양식 다시 확인 중",
        });
        tokenUsage = mergeTokenUsage(tokenUsage, fixed.tokenUsage);
        const fixedParsed = parseFormDraftResponse(fixed.text || "");
        const fixedDraft = fixedParsed ? normalizeFormDraft(fixedParsed, normalizeOptions) : null;
        if (
          fixedDraft?.writeMode === "create" &&
          fixedDraft.blocks.length &&
          formDraftProblems(fixedDraft).length < formDraftProblems(draft).length
        ) {
          draft = fixedDraft;
        }
      } catch {
        // 고쳐 쓰기는 덤이다. 처음 초안을 그대로 쓴다.
      }
    }
    // 다듬기에서 ops가 비었으면(블록 전체를 다시 쓰거나 id를 못 고름) 한 번만 ops로 다시 쓰게 한다(#725).
    if (draft.writeMode === "refine" && !draft.ops.length) {
      try {
        emit("step", { message: "고칠 블록을 다시 찾고 있습니다..." });
        const retry = await runEvaluationGeneration({
          provider,
          apiKey: academy.aiApiKey,
          modelName,
          profile,
          systemInstruction: `You are Alter, a school admin form-document drafting assistant. Output only <<<JSON>>> / <<<END>>> with valid JSON. For refine mode output ops only; never rewrite untouched cells. Use DATA locations only from the catalog. Do not create image blocks.`,
          messages: [
            { role: "user", content: userContent },
            { role: "assistant", content: generated.text || "" },
            {
              role: "user",
              content:
                "적용할 수 있는 ops가 없습니다. 「현재 양식」에 있는 blockId만 쓰고, 표 칸은 row·col(0부터)로 가리켜 요청한 부분만 고치는 ops 배열을 다시 내세요. 블록 전체를 새로 쓰지 마세요. writeMode는 \"refine\"입니다.",
            },
          ],
          onEvent: emit,
          progressLabel: "양식 다듬기 다시 시도",
        });
        tokenUsage = mergeTokenUsage(tokenUsage, retry.tokenUsage);
        const retryParsed = parseFormDraftResponse(retry.text || "");
        const retryDraft = retryParsed ? normalizeFormDraft(retryParsed, normalizeOptions) : null;
        if (retryDraft?.writeMode === "refine" && retryDraft.ops.length) draft = retryDraft;
      } catch {
        // 다시 쓰기가 실패하면 아래에서 원인을 알린다.
      }
    }
    // 새로 넣은 행·열이 통째로 비었으면 한 번만 칸 내용을 채워 다시 내게 한다(#741). 빈 행을 바란 요청은 그대로 둔다.
    if (
      draft.writeMode === "refine" &&
      draft.ops.length &&
      describeFormRefine(draft.ops, currentBlocks).emptyAdds > 0 &&
      !/빈\s*(행|줄|칸|열)/.test(String(message || ""))
    ) {
      try {
        emit("step", { message: "새로 넣은 칸의 내용을 채우고 있습니다..." });
        const retry = await runEvaluationGeneration({
          provider,
          apiKey: academy.aiApiKey,
          modelName,
          profile,
          systemInstruction: `You are Alter, a school admin form-document drafting assistant. Output only <<<JSON>>> / <<<END>>> with valid JSON. For refine mode output ops only; never rewrite untouched cells. Use DATA locations only from the catalog. Do not create image blocks.`,
          messages: [
            { role: "user", content: userContent },
            { role: "assistant", content: generated.text || "" },
            {
              role: "user",
              content:
                "새로 넣은 행·열의 칸이 모두 비어 있습니다. 요청한 라벨·머리글이 들어가도록 addRow·addColumn의 cells에 왼쪽(위)부터 칸 내용을 넣어 같은 ops 배열을 다시 내세요. 비워 둘 칸은 \"\"입니다. writeMode는 \"refine\"입니다.",
            },
          ],
          onEvent: emit,
          progressLabel: "새 칸 채우기",
        });
        tokenUsage = mergeTokenUsage(tokenUsage, retry.tokenUsage);
        const retryParsed = parseFormDraftResponse(retry.text || "");
        const retryDraft = retryParsed ? normalizeFormDraft(retryParsed, normalizeOptions) : null;
        if (
          retryDraft?.writeMode === "refine" &&
          retryDraft.ops.length &&
          describeFormRefine(retryDraft.ops, currentBlocks).emptyAdds <
            describeFormRefine(draft.ops, currentBlocks).emptyAdds
        ) {
          draft = retryDraft;
        }
      } catch {
        // 다시 쓰기가 실패하면 아래 요약이 빈 칸을 알린다.
      }
    }
    if (draft.writeMode === "create" && !draft.blocks.length) {
      const err = new Error(
        "생성 가능한 양식 블록이 없습니다. 다시 시도해 주세요."
      );
      err.status = 502;
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    if (draft.writeMode === "refine" && !draft.ops.length && !setup.look) {
      const err = new Error(
        "고칠 블록을 찾지 못했습니다. 고칠 표 제목이나 칸에 적힌 글을 요청에 그대로 넣어 주세요(예: 「세부능력 및 특기사항」 표의 「멘토평가」 칸)."
      );
      err.status = 502;
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    if (!draft.title) {
      draft.title = currentTitle || formTypeLabel || "새 양식";
    }

    const summary =
      draft.writeMode === "refine"
        ? (() => {
            // 실제로 바꾼 것을 센다. 새 행이 비었으면 숨기지 않는다(#741: "2곳"이라 했지만 행은 비어 있었다).
            if (!draft.ops.length) return `「${draft.title}」 양식의 글은 그대로입니다. ${setup.says(formType)}`; // 스타일만 고른 때
            const refine = describeFormRefine(draft.ops, currentBlocks);
            return `「${draft.title}」 양식을 다듬었습니다(${refine.text || `${draft.ops.length}곳`}).${[refine.emptyNote, setup.says(formType)].filter(Boolean).map((note) => ` ${note}`).join("")}`;
          })()
        : [`「${draft.title}」 ${formTypeLabel} 초안을 만들었습니다.`, syllabusCourseInfoNote(formType, message), setup.says(formType)]
            .filter(Boolean)
            .join(" ");
    draft = setup.dress(draft);

    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: true,
      tokenUsage,
    });

    // 채팅에서 같은 대화의 앞 초안을 고친 경우(#804): 열린 양식이 없으니 고친 곳을 앞 초안에 적용해
    // 블록 전체의 새 초안으로 돌려준다. 카드의 「양식으로 저장」이 고친 양식을 새로 저장한다.
    if (draft.writeMode === "refine" && context.wholeDraftFromBase) {
      const whole = wholeDraftFromBase(
        { title: currentTitle, blocks: currentBlocks },
        { ...draft, formType: draft.formType || formType }
      );
      return {
        skill: SKILL_IDS.FORM_DRAFT,
        provider,
        modelName,
        tokenUsage,
        text: whole.draft ? `${whole.text} ${summary}` : whole.text,
        draft: whole.draft,
      };
    }

    return {
      skill: SKILL_IDS.FORM_DRAFT,
      provider,
      modelName,
      tokenUsage,
      text: summary,
      draft: {
        kind: "form",
        writeMode: draft.writeMode,
        formType: draft.formType,
        title: draft.title,
        ...(draft.writeMode === "refine"
          ? { ops: draft.ops }
          : { blocks: draft.blocks }),
      },
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }
};

/**
 * context.rowIds + rowId 를 모아 상한 적용
 * @param {object} [context]
 * @param {number} [maxRows]
 * @returns {string[]}
 */
export const resolveAssessmentGradeRowIds = (context = {}, maxRows) => {
  const cap = Math.max(
    1,
    Number(maxRows) || PROMPT_LIMITS.ASSESSMENT_GRADE_MAX_ROWS || 30
  );
  const seen = new Set();
  const ids = [];
  const push = (raw) => {
    const id = String(raw || "").trim();
    if (!id || seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  };
  const list = Array.isArray(context.rowIds) ? context.rowIds : [];
  for (const item of list) push(item);
  push(context.rowId);
  return ids.slice(0, cap);
};

const pickCurrentDraftForRow = (context, rowId, assessment) => {
  const drafts =
    context.currentDrafts && typeof context.currentDrafts === "object"
      ? context.currentDrafts
      : {};
  const keyed = drafts[rowId];
  if (keyed && typeof keyed === "object") return keyed;
  if (
    String(context.rowId || "") === String(rowId) &&
    context.currentDraft &&
    typeof context.currentDraft === "object"
  ) {
    return context.currentDraft;
  }
  return {
    byField: assessment.byField || {},
    final: { comment: assessment.final?.comment },
  };
};

/**
 * AI 채점 초안 JSON 파싱
 */
export const parseAssessmentGradeResponse = (text) => {
  let raw = String(text || "").trim();
  if (!raw) return null;
  const marker = raw.match(/<<<JSON>>>\s*([\s\S]*?)\s*(?:<<<END>>>|$)/i);
  if (marker) raw = marker[1].trim();
  else {
    const fence = raw.match(/```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```/i);
    if (fence) raw = fence[1].trim();
  }
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
};

/**
 * 채점 초안을 양식 루브릭·채점 방식에 맞게 정규화
 */
export const normalizeAssessmentGradeDraft = (form, raw) => {
  const byField = {};
  const final = {};
  if (!form || !raw || typeof raw !== "object") {
    return { byField, final };
  }
  const rawByField =
    raw.byField && typeof raw.byField === "object" ? raw.byField : {};
  const commentLimit = PROMPT_LIMITS.ASSESSMENT_GRADE_COMMENT_CHARS || 800;
  const gradeFields = (form.fields || []).filter(
    (f) => f.gradingMethod && f.gradingMethod !== "none"
  );
  const rubrics = form.rubrics || [];

  for (const field of gradeFields) {
    const fid = fieldIdOf(field);
    const update = rawByField[fid];
    if (!update || typeof update !== "object") continue;
    const next = {};
    if (update.comment !== undefined) {
      next.comment = truncateText(String(update.comment ?? ""), commentLimit);
    }
    if (
      field.gradingMethod === "manual_score" ||
      field.gradingMethod === "completion"
    ) {
      const max = Number(field.points) || 0;
      if (update.score !== undefined && update.score !== null) {
        const s = Number(update.score);
        if (Number.isFinite(s)) next.score = Math.max(0, Math.min(max, s));
      }
    } else if (field.gradingMethod === "rubric") {
      const rubricIds = getFieldRubricIds(field);
      const allowed = new Map();
      for (const rid of rubricIds) {
        const rubric = rubrics.find((r) => String(r.id) === String(rid));
        if (!rubric) continue;
        allowed.set(
          String(rid),
          new Set((rubric.levels || []).map((l) => String(l.id)))
        );
      }
      const byRubric = {};
      const incoming = update.byRubric || {};
      for (const [rid, entry] of Object.entries(incoming)) {
        if (!allowed.has(String(rid)) || !entry || typeof entry !== "object") {
          continue;
        }
        const levelSet = allowed.get(String(rid));
        const levelId = entry.levelId ? String(entry.levelId) : undefined;
        byRubric[rid] = {
          levelId: levelId && levelSet.has(levelId) ? levelId : undefined,
          comment:
            entry.comment !== undefined
              ? truncateText(String(entry.comment ?? ""), commentLimit)
              : undefined,
        };
      }
      if (
        rubricIds.length === 1 &&
        update.levelId &&
        !byRubric[rubricIds[0]]?.levelId
      ) {
        const rid = rubricIds[0];
        const levelSet = allowed.get(String(rid));
        const levelId = String(update.levelId);
        if (levelSet?.has(levelId)) {
          byRubric[rid] = { ...(byRubric[rid] || {}), levelId };
        }
      }
      if (Object.keys(byRubric).length) next.byRubric = byRubric;
    }
    if (
      next.score != null ||
      next.comment !== undefined ||
      (next.byRubric && Object.keys(next.byRubric).length)
    ) {
      byField[fid] = next;
    }
  }

  if (raw.final && typeof raw.final === "object" && raw.final.comment !== undefined) {
    final.comment = truncateText(String(raw.final.comment ?? ""), commentLimit);
  }
  return { byField, final };
};

/** 채점이 읽는 것. 측정은 가상 활동을 함수로만 넣는다(evalDeps, 요청 본문으로는 넣을 수 없다). */
const gradingRecords = (academyId) => ({
  form: (id) => AltForm(academyId).findById(id).lean(),
  board: (id) => Board(academyId).findById(id),
  rows: (ids) => AltSheetRow(academyId).find({ _id: { $in: ids }, isActive: true }).lean(),
});

/**
 * assessment-grade Skill 실행 — 선택한 응답(최대 N건) 채점 초안
 */
export const executeAssessmentGradeSkill = async ({
  academyId,
  user,
  academy,
  school,
  season,
  context = {},
  message = "",
  onEvent,
}) => {
  const profile = FEATURE_PROFILES.assessmentGrade;
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  const maxRows = PROMPT_LIMITS.ASSESSMENT_GRADE_MAX_ROWS || 30;

  emit("step", { message: "채점 권한·응답 확인 중..." });

  const formId = String(context.formId || "").trim();
  const requestedIds = resolveAssessmentGradeRowIds(context, maxRows);
  if (!formId) {
    const err = new Error(FIELD_REQUIRED("formId"));
    err.status = 400;
    err.code = FIELD_REQUIRED("formId");
    throw err;
  }
  if (!requestedIds.length) {
    const err = new Error(FIELD_REQUIRED("rowId"));
    err.status = 400;
    err.code = FIELD_REQUIRED("rowId");
    throw err;
  }

  const records = context.evalDeps?.gradingRecords?.({ user }) || gradingRecords(academyId);
  const form = await records.form(formId);
  if (!form || !form.isActive) {
    const err = new Error(__NOT_FOUND("form"));
    err.status = 404;
    err.code = __NOT_FOUND("form");
    throw err;
  }
  if (!form.settings?.assessmentMode) {
    const err = new Error("평가 모드 양식에서만 채점할 수 있습니다.");
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    throw err;
  }

  const board = await records.board(form.board);
  if (!board) {
    const err = new Error(__NOT_FOUND("board"));
    err.status = 404;
    err.code = __NOT_FOUND("board");
    throw err;
  }
  const respondentPreview = context.respondentPreview === true;
  if (!respondentPreview && !canManageForm(board, user)) {
    const err = new Error(PERMISSION_DENIED);
    err.status = 403;
    err.code = PERMISSION_DENIED;
    throw err;
  }

  const foundRows = await records.rows(requestedIds);
  const byId = new Map(foundRows.map((r) => [String(r._id), r]));

  const workRows = [];
  for (const id of requestedIds) {
    const row = byId.get(id);
    if (!row) continue;
    if (!respondentPreview && row.isDraft) continue;
    if (respondentPreview) {
      const ownerId = row._respondent?._id || row._respondent;
      if (!ownerId || String(ownerId) !== String(user._id)) continue;
    }
    if (String(row.form) !== String(form._id)) continue;
    if (row.data?._assessment?.final?.status === "finalized") continue;
    workRows.push(row);
  }

  if (!workRows.length) {
    const only = byId.get(requestedIds[0]);
    if (requestedIds.length === 1 && only) {
      if (!respondentPreview && only.isDraft) {
        const err = new Error("저장본은 채점할 수 없습니다.");
        err.status = 400;
        throw err;
      }
      if (String(only.form) !== String(form._id)) {
        const err = new Error(PERMISSION_DENIED);
        err.status = 403;
        err.code = PERMISSION_DENIED;
        throw err;
      }
      if (only.data?._assessment?.final?.status === "finalized") {
        const err = new Error(
          "이미 확정된 평가입니다. 확정을 해제한 뒤 다시 채점해 주세요."
        );
        err.status = 400;
        err.code = AI_ERRORS.GENERATION_FAILED;
        throw err;
      }
    }
    const err = new Error(
      requestedIds.length === 1
        ? __NOT_FOUND("row")
        : "채점할 수 있는 응답이 없습니다."
    );
    err.status = requestedIds.length === 1 ? 404 : 400;
    err.code =
      requestedIds.length === 1 ? __NOT_FOUND("row") : AI_ERRORS.GENERATION_FAILED;
    throw err;
  }

  const gradeFields = (form.fields || []).filter(
    (f) =>
      f.gradingMethod &&
      f.gradingMethod !== "none" &&
      (!respondentPreview || f.permission !== "owner")
  );
  if (!gradeFields.length) {
    const err = new Error("채점 대상 항목이 없습니다.");
    err.status = 400;
    err.code = AI_ERRORS.GENERATION_FAILED;
    throw err;
  }

  const userHint = truncateText(
    String(message || "").trim(),
    PROMPT_LIMITS.ASSESSMENT_GRADE_USER_HINT_CHARS || 2000
  );

  const guidelines = await resolveAssessmentGradeGuidelines(
    academyId,
    school,
    season,
    context
  );

  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  let tokenUsage = null;
  const fillEmptyOnly = context.fillEmptyOnly !== false;
  const files = attachedFiles(context, { use: "grade", modelName });

  const gradeOneRow = async (row, index) => {
    const rowId = String(row._id);
    const assessment = row.data?._assessment || {};
    const currentDraft = pickCurrentDraftForRow(context, rowId, assessment);
    // 채점 근거(항목·답)는 DB만 쓴다. 화면이 보낸 글을 채점하지 않는다.
    const read = readRow(gradeFields, row.data);
    const prompt = gradePrompt({ form, fields: gradeFields, guidelines, request: userHint, files: files.section, name: row._respondentName, read, currentDraft, toStudent: respondentPreview });

    const generated = await runEvaluationGeneration({
      provider,
      apiKey: academy.aiApiKey,
      modelName,
      profile,
      systemInstruction: `You are Alter, a school assessment grading assistant. Output only <<<JSON>>> / <<<END>>> with valid grading draft JSON. Use only provided rubric level ids. Do not finalize.`,
      messages: [{ role: "user", content: await files.content(prompt) }],
      onEvent: emit,
      progressLabel: say("think.label.grade", { done: index + 1, total: workRows.length }).text,
    });
    const parsed = parseAssessmentGradeResponse(generated.text || "");
    if (!parsed) {
      return { ok: false, tokenUsage: generated.tokenUsage, row };
    }
    const draft = normalizeAssessmentGradeDraft(form, parsed);
    if (!Object.keys(draft.byField).length && draft.final?.comment == null) {
      return { ok: false, tokenUsage: generated.tokenUsage, row };
    }
    draft.byField = settleDraft(form, read, draft.byField);
    return {
      ok: true,
      tokenUsage: generated.tokenUsage,
      row,
      draft,
      read,
      forTeacher: parsed.forTeacher,
    };
  };

  emit("step", {
    message:
      workRows.length === 1
        ? "AI가 채점 초안을 작성하고 있습니다..."
        : say("think.gradeDrafting", { n: workRows.length }).text,
  });

  try {
    const results = new Array(workRows.length);
    let nextIndex = 0;
    const concurrency = Math.max(
      1,
      PROMPT_LIMITS.ASSESSMENT_GRADE_CONCURRENCY || 2
    );
    const worker = async () => {
      while (nextIndex < workRows.length) {
        const idx = nextIndex;
        nextIndex += 1;
        try {
          results[idx] = await gradeOneRow(workRows[idx], idx);
        } catch (err) {
          if (err?.code === "AI_TIMEOUT") {
            err.message =
              err.message ||
              "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.";
          }
          if (!err.code) err.code = mapProviderError(err);
          results[idx] = { ok: false, error: err, row: workRows[idx] };
          emit("step", {
            message: say("think.gradeFailed", { n: idx + 1 }).text,
          });
        }
        if (results[idx]?.ok) {
          const done = results.filter((r) => r?.ok).length;
          emit("step", {
            message: say("say.step.gradeProgress", { done, total: workRows.length }).text,
          });
        }
      }
    };
    await Promise.all(
      Array.from(
        { length: Math.min(concurrency, workRows.length) },
        worker
      )
    );

    for (const result of results) {
      if (result?.tokenUsage) {
        tokenUsage = mergeTokenUsage(tokenUsage, result.tokenUsage);
      }
    }

    const okRows = results.filter((r) => r?.ok);
    if (!okRows.length) {
      const firstErr = results.find((r) => r?.error)?.error;
      const err =
        firstErr ||
        new Error("생성 가능한 채점 내용이 없습니다. 다시 시도해 주세요.");
      if (!err.status) err.status = 502;
      if (!err.code) err.code = AI_ERRORS.EMPTY_RESPONSE;
      logAIUsage(academyId, {
        user,
        provider,
        model: modelName,
        feature: profile.feature,
        success: false,
        errorCode: err.code,
        tokenUsage,
      });
      throw err;
    }

    const draftRows = okRows.map(({ row, draft }) => ({
      rowId: String(row._id),
      respondentName: row._respondentName || "",
      respondentId: row._respondentId || "",
      byField: draft.byField,
      final: draft.final,
    }));

    const summary = gradeSummary({
      form,
      fields: gradeFields,
      graded: okRows.map(({ row, ...one }) => ({ name: row._respondentName, ...one })),
      failed: results.filter((r) => !r?.ok).map((r) => r?.row?._respondentName),
    });

    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: true,
      tokenUsage,
    });

    const first = draftRows[0];
    return {
      skill: SKILL_IDS.ASSESSMENT_GRADE,
      provider,
      modelName,
      tokenUsage,
      text: summary,
      draft: {
        kind: "assessment-grade",
        fillEmptyOnly,
        rows: draftRows,
        ...(draftRows.length === 1
          ? { byField: first.byField, final: first.final }
          : {}),
      },
    };
  } catch (err) {
    if (err?.code && err.status) throw err;
    if (!err.code) err.code = mapProviderError(err);
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
      tokenUsage,
    });
    throw err;
  }
};

/** 기존 초안 실행기 등록. 새 스킬은 aiDrafts/skills/ 아래에 둔다. */
registerDraftSkill(SKILL_IDS.SYLLABUS_DRAFT, { execute: executeSyllabusDraftSkill });
registerDraftSkill(SKILL_IDS.EVALUATION_DRAFT, { execute: answeringGaps(executeEvaluationDraftSkill) });
registerDraftSkill(SKILL_IDS.ARCHIVE_DRAFT, { execute: answeringGaps(executeArchiveDraftSkill) });
registerDraftSkill(SKILL_IDS.DOCUMENT_DRAFT, { execute: executeDocumentDraftSkill });
registerDraftSkill(SKILL_IDS.DOCUMENT_REVIEW, { execute: executeDocumentReviewSkill, result: "review" });
registerDraftSkill(SKILL_IDS.FORM_RESPONSE_DRAFT, { execute: executeFormResponseDraftSkill });
registerDraftSkill(SKILL_IDS.ACTIVITY_DRAFT, { execute: executeActivityDraftSkill });
registerDraftSkill(SKILL_IDS.FORM_DRAFT, { execute: executeFormDraftSkill });
registerDraftSkill(SKILL_IDS.ASSESSMENT_GRADE, { execute: executeAssessmentGradeSkill });

/** Shared by the chip route and the dispatch confirmation. */
export const executeDispatchSkill = async ({
  skillId,
  academyId,
  user,
  seasonId,
  context,
  message,
}) => {
  const entry = getDraftSkill(skillId);
  if (!entry) {
    const err = new Error("이 스킬 실행기가 아직 연결되지 않았습니다.");
    err.status = 501;
    throw err;
  }
  const loaded = await assertSeasonAiAccess(academyId, user, seasonId, { ...entryOf({ skill: skillId }), allowStudent: false });
  return withStudentNamesHidden(academyId, () =>
    entry.execute({
      academyId,
      user,
      academy: loaded.academy,
      season: loaded.season,
      school: loaded.school,
      registration: loaded.registration,
      context: context || {},
      message,
    })
  );
};

/**
 * Alter 한 턴 실행 (Skill 라우팅). 초안 스킬은 레지스트리에서 찾고, 에이전트·검색·대화는 아래에서 처리한다.
 */
export const runAlterSkill = async ({
  academyId,
  user,
  skill: rawSkill,
  seasonId,
  context = {},
  message = "",
  history = [],
  boardTitle = "",
  onEvent,
  skillId,
  customSkillId,
}) => {
  const skill = resolveSkillId(rawSkill);
  if (Array.isArray(context?.attachments)) {
    context = { ...context, attachments: scopeAlterAttachments(context.attachments, academyId) };
  }
  const { academy, season, school, registration } = await assertSeasonAiAccess(
    academyId,
    user,
    seasonId,
    entryOf({ skill, customSkillId })
  );
  context = withoutKeptRecords(context, school);

  const draftSkill = getDraftSkill(skill);
  if (draftSkill) {
    return withStudentNamesHidden(academyId, async () => {
      const result = await runDraftSkill(draftSkill.execute, {
        academyId,
        user,
        academy,
        season,
        school,
        registration,
        context,
        message,
        onEvent,
      });
      return (await import("./aiAlterPublic.js")).checkSkillDraft({ academyId, academy, user, school, context, message, onEvent }, toSkillTurnResult(skill, draftSkill, result)); // 공통 검사 층
    });
  }

  if (skill === SKILL_IDS.AGENT) {
    const agentPack = await resolveSkillPromptPack(
      academyId,
      school,
      season,
      SKILL_IDS.AGENT,
      context?.referenceIndexes
    );
    if (typeof runRegisteredAgent !== "function") {
      const err = new Error("에이전트 러너가 연결되지 않았습니다.");
      err.status = 500;
      throw err;
    }
    const result = await runRegisteredAgent({
      academyId,
      user,
      academy,
      season,
      school,
      registration,
      context,
      message,
      history,
      guidelines: agentPack.guidelines,
      onEvent,
      // 화면 칩으로 고른 절차 스킬. 러너가 역할과 도구를 다시 본다.
      ...(skillId ? { skillId } : {}),
      // 사용자 정의 스킬. 러너가 이 학교·이 사용자 기준으로 다시 읽는다.
      ...(customSkillId ? { customSkillId } : {}),
    });
    // 결과를 통째로 넘긴다(고르면 schoolContext 같은 새 필드가 빠짐, #878). 나갈 필드는 alterTurnHandler turnReply가 고른다.
    return {
      ...result,
      skill,
      text: result.text,
      review: null,
      tokenUsage: result.tokenUsage,
      links: result.links || [],
      images: result.images || [],
      scheduleProposal: result.scheduleProposal || null,
      draft: result.draft || null,
      confirmation: result.confirmation || null,
      ask: result.ask || null,
    };
  }

  if (skill === SKILL_IDS.SEARCH) {
    const searchPack = await resolveSkillPromptPack(
      academyId,
      school,
      season,
      SKILL_IDS.SEARCH,
      context?.referenceIndexes
    );
    if (typeof runRegisteredSearch !== "function") {
      const err = new Error("검색 러너가 연결되지 않았습니다.");
      err.status = 500;
      throw err;
    }
    const result = await runRegisteredSearch({
      academyId,
      user,
      academy,
      season,
      school,
      registration,
      context,
      message,
      history,
      guidelines: searchPack.guidelines,
      onEvent,
    });
    return {
      skill,
      text: result.text,
      review: null,
      draft: result.draft,
      tokenUsage: result.tokenUsage,
    };
  }

  // default: chat
  const profile = FEATURE_PROFILES.chat;
  const provider = resolveProvider(academy.aiProvider);
  const modelName = resolveModel(provider, academy.aiModel);
  assertVisionIfNeeded(modelName, context);
  const chatPromptPack = await resolveSkillPromptPack(
    academyId,
    school,
    season,
    SKILL_IDS.CHAT,
    context?.referenceIndexes
  );
  let chatReferences = chatPromptPack.references || [];
  let chatCitations = [];
  let retrieveIds = chatPromptPack.learningLibraryItemIds || [];
  const chatIsTeacher =
    isStaffAuth(user?.auth, user, school?._id) ||
    registration?.role === "teacher";
  if (chatIsTeacher && school?._id && user?._id) {
    try {
      const extra = await AiLibraryItem(academyId)
        .find(teacherExtraLearningQuery(school._id, user._id))
        .select("_id")
        .limit(TEACHER_CHAT_LEARNING_CAP)
        .lean();
      retrieveIds = [
        ...new Set([
          ...retrieveIds.map(String),
          ...extra.map((it) => String(it._id)),
        ]),
      ];
    } catch (extraErr) {
      logger.error(`chat teacher library extra: ${extraErr.message}`);
    }
  }
  if (school?._id && retrieveIds.length > 0 && message?.trim()) {
    try {
      await ensureChunksForItems(academyId, retrieveIds);
      const retrieved = await retrieveLibraryChunks({
        academyId,
        schoolId: school._id,
        libraryItemIds: retrieveIds,
        query: message,
      });
      if (retrieved.length > 0) {
        chatReferences = retrieved;
        chatCitations = retrieved.map((r) => r.title).filter(Boolean);
      }
    } catch (retrieveErr) {
      logger.error(`chat library retrieve: ${retrieveErr.message}`);
    }
  }
  const guideReader = { auth: user?.auth, isSchoolManager: isSchoolManager(user, school?._id) };
  const linksOf = (hits) => buildAlterGuideLinks(hits, { user, school, registration, message, closest: true });
  const nowNote = chatNowNote({ academy, message });
  const systemWith = (hits, picked = true) => // picked: 챗봇이 고른 안내를 실은 지시. 다시 고르라는 목록은 뺀다
    `${buildAlterChatSystem(
      { ...chatPromptPack, references: chatReferences },
      context,
      boardTitle,
      message,
      withRecordItems(hits, { school, registration, manager: guideReader.isSchoolManager }).map((h) => ({ title: h.title, content: h.content })),
      chatIsTeacher ? "staff" : "student",
      picked ? "" : chatGuideNote(guideReader)
    )}\n\n${nowNote}`;
  const guideHits = detectAlterHowtoIntent(message) ? retrieveAlterGuide({ query: message, ...guideReader }) : [];
  let links = linksOf(guideHits);
  const systemInstruction = systemWith(guideHits, false);
  let webNote = "";

  const attachments = Array.isArray(context?.attachments)
    ? context.attachments
    : [];
  const attachmentTextBlock = attachmentsToSourceText(attachments);
  const chatMessages = [];
  for (const m of closeUnanswered(history).slice(-16)) {
    const role = m.role === "assistant" ? "assistant" : "user";
    chatMessages.push({
      role,
      content: maskSensitiveText(String(m.content)).text,
    });
  }
  const userTextParts = [
    message?.trim() ? maskSensitiveText(message.trim()).text : "",
    attachmentTextBlock,
    hasImageAttachments(context) ? IMAGE_HINT : "",
  ].filter(Boolean);
  if (userTextParts.length > 0 || hasImageAttachments(context)) {
    const textPrompt =
      userTextParts.join("\n\n") || "첨부한 이미지를 설명해 주세요.";
    const userContent = await buildMultimodalUserContent(
      textPrompt,
      attachments
    );
    chatMessages.push({
      role: "user",
      content: userContent,
    });
  }
  if (chatMessages.length === 0) {
    const err = new Error(FIELD_REQUIRED("message"));
    err.status = 400;
    err.code = FIELD_REQUIRED("message");
    throw err;
  }

  if (typeof runRegisteredChatWeb === "function") {
    const web = await runRegisteredChatWeb({
      academyId,
      user,
      academy,
      season,
      school,
      registration,
      message,
    });
    if (web?.handled) {
      return {
        skill,
        text: web.text || "웹 검색을 마치지 못했습니다.",
        review: null,
        draft: null,
        tokenUsage: null,
        links: web.links || [],
      };
    }
    if (web?.preface) {
      webNote = `\n\n${web.preface}`;
    }
    if (Array.isArray(web?.links) && web.links.length) links.push(...web.links);
  }

  onEvent?.("step", { message: "Alter가 답변을 준비하고 있습니다...", transient: true });

  try {
    let tokenUsage = null;
    const writeWith = (generate) => async (turn) => {
      const out = await generate({ provider, apiKey: academy.aiApiKey, model: modelName, temperature: profile.temperature, maxTokens: profile.maxTokens, systemInstruction: turn.systemInstruction, messages: turn.messages });
      tokenUsage = tokenUsage ? mergeTokenUsage(tokenUsage, out?.tokenUsage) : out?.tokenUsage;
      return out;
    };
    const write = writeWith(generateText);
    const nextAsk = createNextAsk({ ctx: { academyId, academy, user, pageContext: context }, input: { message, history } }); // 입력 칸 추천 글: 답과 함께 받는다
    const generate = nextAsk.wrap(writeWith((request) => writeLive(request, onEvent)));
    const { text, hits } = await answerWithGuides({
      ask: (system) => generate({ systemInstruction: `${system}${webNote}\n\n${nextAsk.note}`, messages: chatMessages }),
      systemInstruction, query: message, who: guideReader, withGuides: systemWith,
    });
    if (hits.length) links = [...linksOf(hits), ...links.filter((link) => link.kind === "web")]; // 챗봇이 고른 안내로 바꾼다
    // 섞인 다른 문자 낱말(「단元」)은 에이전트 답과 같은 손질로 고친다. 섞이지 않은 답은 모델을 다시 부르지 않는다.
    // 적어 준 글자 수 한도가 있으면 답이 말한 글자 수를 센 수로 맞추고, 넘었으면 한 번 줄여 쓴다(74자를 70자 안이라고 했다, #2847 180묶음).
    const safeText = await fitAnswer({ text: maskSensitiveText(await fixStrayScript({ text: text || "", message, generate: write })).text, message, generate: write });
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
      const err = new Error(AI_ERRORS.EMPTY_RESPONSE);
      err.code = AI_ERRORS.EMPTY_RESPONSE;
      throw err;
    }
    return {
      skill,
      text: safeText,
      review: null,
      draft: null,
      tokenUsage,
      citations: chatCitations,
      links: linksForAnswer(safeText, links, { user, school, registration }), nextAsk: await nextAsk.take({ text: safeText }),
    };
  } catch (err) {
    if (!err.code) err.code = mapProviderError(err);
    logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success: false,
      errorCode: err.code,
    });
    throw err;
  }
};

/** 본인 업무(할 일·결재·일정) 질문. 에이전트 도구로만 답할 수 있다. */
const AGENT_WORK_RE =
  /할\s*일|결재|리마인더|캘린더|(오늘|내일|모레|어제|이번\s*주|다음\s*주|지난\s*주|이번\s*달|내)\s*일정/;

/**
 * 메시지로 스킬을 고른다.
 * @param {string} message
 * @param {{ allowAgent?: boolean }} [options] allowAgent가 true면 본인 업무 질문을 에이전트로 보낸다(Alter 턴 전용).
 */
export const detectSkillFromMessage = (message = "", { allowAgent = false } = {}) => {
  const text = String(message || "").trim();
  if (!text) return SKILL_IDS.CHAT;
  // \b는 한글 뒤에서 경계가 되지 않으므로, 슬래시 명령 뒤에 글자가 더 붙으면 제외한다.
  if (/\/(에이전트|agent)(?![가-힣a-z])/i.test(text)) return SKILL_IDS.AGENT;
  if (
    /채점.*(초안|해\s*줘|도와|작성)/.test(text) ||
    /(초안|작성).*채점/.test(text) ||
    /루브릭.*(채점|평가)/.test(text) ||
    /\/(채점|assessment[-_]?grade)/i.test(text)
  ) {
    return SKILL_IDS.ASSESSMENT_GRADE;
  }
  if (
    /평가.*(초안|작성)/.test(text) ||
    /(초안|작성).*평가/.test(text) ||
    /\/(평가|evaluation[-_]?draft)/i.test(text)
  ) {
    return SKILL_IDS.EVALUATION_DRAFT;
  }
  if (
    /기록.*(초안|작성)/.test(text) ||
    /(초안|작성).*기록/.test(text) ||
    /행동특성|종합의견/.test(text) ||
    /\/(기록|archive[-_]?draft)/i.test(text)
  ) {
    return SKILL_IDS.ARCHIVE_DRAFT;
  }
  if (
    /문서.*(점검|검토|리뷰|피드백)/.test(text) ||
    /(점검|검토|리뷰|피드백).*문서/.test(text) ||
    /생활기록부.*(점검|검토|리뷰)/.test(text) ||
    /\/(문서[-_]?점검|document[-_]?review)/i.test(text)
  ) {
    return SKILL_IDS.DOCUMENT_REVIEW;
  }
  if (
    /문서.*(초안|작성|다듬)/.test(text) ||
    /(초안|작성|다듬).*문서/.test(text) ||
    /매뉴얼|회의록|공지문/.test(text) ||
    /\/(문서|document[-_]?draft)/i.test(text)
  ) {
    return SKILL_IDS.DOCUMENT_DRAFT;
  }
  // 「작성한 응답에 대해…」같은 피드백 질문은 chat으로 둔다
  if (
    /\/(응답|form[-_]?response[-_]?draft)/i.test(text) ||
    /기안문.*(초안|작성|다듬)/.test(text) ||
    /응답\s*(을|를)?\s*(초안|작성|다듬|채우|채워)/.test(text) ||
    /(초안|다듬)\s*.*응답/.test(text)
  ) {
    return SKILL_IDS.FORM_RESPONSE_DRAFT;
  }
  if (
    /\/(양식|form[-_]?draft)/i.test(text) ||
    /(시간표|출력)\s*양식/.test(text) ||
    /강의계획서\s*양식/.test(text) ||
    (/양식.*(초안|작성|다듬)/.test(text) && !/활동/.test(text))
  ) {
    return SKILL_IDS.FORM_DRAFT;
  }
  if (
    /활동.*(초안|작성|다듬|양식)/.test(text) ||
    /(초안|작성|다듬).*활동/.test(text) ||
    /\/(활동|activity[-_]?draft)/i.test(text)
  ) {
    return SKILL_IDS.ACTIVITY_DRAFT;
  }
  if (
    /계획서.*(초안|작성)/.test(text) ||
    /(초안|작성).*계획서/.test(text) ||
    /\/(계획서|syllabus[-_]?draft)/i.test(text) ||
    /계획서.*(점검|리뷰|피드백)/.test(text)
  ) {
    return SKILL_IDS.SYLLABUS_DRAFT;
  }
  if (allowAgent && AGENT_WORK_RE.test(text)) return SKILL_IDS.AGENT;
  if (
    /\/(검색|search)/i.test(text) ||
    /찾아\s*줘/.test(text) ||
    /검색해/.test(text) ||
    /(통계|몇\s*명|명단|목록을?\s*뽑아|집계해)/.test(text)
  ) {
    return SKILL_IDS.SEARCH;
  }
  if (
    /^(점검|검토|리뷰|피드백)/.test(text) ||
    /\/(점검|검토|review)/i.test(text)
  ) {
    return SKILL_IDS.DOCUMENT_REVIEW;
  }
  return SKILL_IDS.CHAT;
};
