/**
 * Domain-facing Alter surface.
 * Re-exports the existing Alter service modules so other services do not
 * import services/alter* directly. The symbols and behavior stay the same.
 * This file is the allowed seam, like services/aiSafety.js.
 */

export {
  attachmentsToSourceText,
  buildMultimodalUserContent,
  loadAlterImageParts,
  processAlterUpload,
  scopeAlterAttachments,
} from "./alterAttachments.js";

// 비밀번호를 바꾸면 AI 앱 연결을 끊는다
export { endAiAppConnections } from "./alterConnections.js";
export { receiveAlterAttachment } from "./alterAttachmentUpload.js";

// 값이 끼는 단계 글(「초안 생성 진행: a/b명 완료」)에 다른 언어 화면용 종류를 붙이는 통로
export { say, saidOf } from "../alter/core/say.js";
// 남이 쓴 글 속 AI에게 시키는 문장(없으면 null)
export { directiveIn } from "../alter/core/pastedInstructions.js";
export { KNOWLEDGE_RULE } from "../alter/core/knowledgeRule.js";
export { LETTER_VOICE } from "../alter/core/letterVoice.js"; // 교사가 보낼 글의 말투
// 같은 종류의 잘 쓴 견본 한 편과 본받는 법(없으면 "")
export { activityExemplarNote } from "../alter/core/activityExemplars.js";
export { syllabusExemplarNote } from "../alter/core/syllabusExemplar.js";
export { exemplarNote, proposalBodyNote } from "../alter/core/exemplars.js";
// 설정 카드에서 고른 형태와 그 짜임 견본(고르지 않았으면 "")
export { IMAGE_RATIOS, IMAGE_STYLES, IMAGE_USES, imageNames } from "../alter/core/imageWords.js";
export { ACTIVITY_MUST, DRAFT_SHAPES, draftShape, shapeNames } from "../alter/core/draftShapes.js";
// 설정 카드의 「바탕」: 스킬마다 읽을 수 있는 자료와, 학교 일정 읽기
export { BASIS_NAMES, basisOf, wantedBasis } from "../alter/core/draftBasis.js";
export { stripMarkdown } from "../alter/core/text.js";
export { listSchoolCalendarEvents } from "../alter/tools/lib/schoolCalendar.js";
export { eventPhrase } from "../alter/tools/lib/dateEvents.js";
export { shapeNote } from "../alter/core/shapeExemplars.js";
export { formExemplarNote, formShapeType } from "../alter/core/formExemplars.js";
// 새 수업의 교과·시간·강의실을 학기 목록에 맞추는 판정(에이전트의 create_course와 같다)
export { decidesForMe } from "../alter/core/decideForMe.js";
export { roomOnList, subjectOnList } from "../alter/tools/lib/seasonLists.js";
export { matchSlots, roomClashes, slotText, timetableSlots } from "../alter/tools/lib/timetableSlots.js";
// 바꿔 넣은 말에 맞는 조사
export { particle } from "../alter/core/particle.js";
// 밖으로 보낼 글에서 학원 사람의 이름을 바꾸고 되돌리기, 가린 수의 표시
export { hidePeople, peopleList, restoreAliases } from "../alter/aiTask/people.js";
export { NUMBER_MASK } from "../alter/aiTask/contract.js";
// 글에 든 시각을 한 꼴로 모은다(「오후 1시」와 「13:00」은 같다). 초안에 받은 글에 없는 수가 있는지 볼 때 쓴다.
export { timeKeysIn } from "../alter/core/draftChecks.js";
// 요청에 요일과 함께 적힌 날짜가 어느 해인지 알리는 한 줄(없으면 "")
export { givenYearsNote } from "../alter/core/givenYears.js";
// 토큰 사용량 합산(원가 칸 포함). 초안 커널의 mergeTokenUsage가 쓴다.
export { addUsage } from "../alter/core/usage.js";

export {
  ALTER_HOWTO_EXAMPLE_PROMPTS,
  ALTER_SAFETY_ETHICS,
  buildAlterChatPageContext,
  buildAlterChatPageData,
  buildAlterChatSystemPrompt,
  buildBoardAlterSystemPrompt,
  detectAlterHowtoIntent,
  withAlterSafety,
} from "./alterCorePrompt.js";

export { retrieveAlterGuide } from "./alterGuideRetrieve.js";
export { answerWithGuides, chatGuideNote } from "./alterChatGuide.js";
export { countedAnswer } from "../alter/core/charLimit.js";
export { chatNowNote } from "./alterChatNow.js";
export { linksForAnswer } from "./alterAnswerPage.js";
export { buildAlterGuideLinks } from "./alterGuideLinks.js";
export { ASK_FIRST_RULE, askFirstReply, asksFirst, asksNothing, firstRules, passesToAgent, readAskFirst } from "./alterFormResponseAsk.js";
export { missingDocFacts, reworksDoc } from "./alterDocResponseFacts.js";
export { namesTopic, REQUEST_HEADING, topicAsk, topicAskRule } from "./alterSkillAskFirst.js";
export { fixStrayScript } from "../alter/agent/strayScript.js";
export { createNextAsk } from "../alter/agent/nextAsk.js";
// 챗봇 답을 쓰는 대로 보내며 받기
export { writeLive } from "./alterLiveAnswer.js";
export { closeUnanswered } from "../alter/core/historyTags.js";
export { reviewFindingsBlock } from "./alterReviewFindings.js";
export { reviewTarget } from "./alterReviewTarget.js";
export { syllabusRevision } from "./alterSyllabusRevise.js";

export { leadsText } from "../alter/core/draftLeads.js";
export { tellBlanks } from "../alter/core/docBlanks.js";

// 화면 스킬 초안의 공통 검사 층(aiSkills.js runAlterSkill 초안 분기가 부른다).
export { checkSkillDraft } from "./alterSkillChecks.js";
