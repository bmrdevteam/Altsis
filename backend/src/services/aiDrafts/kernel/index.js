/**
 * 커널 공개 경로.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */

export {
  IMAGE_HINT,
  hasImageAttachments,
  mergeContextSourceText,
  modelSupportsVision,
  assertVisionIfNeeded,
} from "./context.js";
export {
  SKILL_IDS,
} from "./ids.js";
export {
  SKILL_CATALOG,
  listSkills,
  resolveSkillId,
} from "./catalog.js";
export {
  hasSchoolSkillConfig,
  defaultSkillGuide,
  skillGuidelineFallback,
  loadSchoolSkillLibraryParts,
  buildChatLibraryTitleBlock,
  resolveSkillPromptPack,
} from "./promptPack.js";
export {
  resolveSkillPrepSettings,
} from "./prepSettings.js";
export {
  resolveLibraryGuidelines,
  resolveSyllabusGuidelines,
  resolveEvaluationGuidelines,
  resolveArchiveGuidelines,
  resolveDocumentGuidelines,
  resolveDeckGuidelines,
  resolveSheetGuidelines,
  resolveSiteGuidelines,
  resolveDocumentReviewGuidelines,
  resolveDocumentReviewLearningRefs,
  resolveFormResponseGuidelines,
  resolveAssessmentGradeGuidelines,
  resolveActivityGuidelines,
  resolveFormDraftGuidelines,
} from "./guidelines.js";
export {
  mergeTokenUsage,
  mapProviderError,
  runEvaluationGeneration,
} from "./generation.js";
export { findDraftPictures, pictureCredits } from "./draftPictures.js";
export { DECK_LOOKS, DOC_LOOKS, SITE_LOOKS, findLook, looksText } from "./sampleLooks.js";
export { hasHidden, hideStrangeContacts, many, pair, readBlock, readBlocks, shape, strangeNumbers, text, textsOf } from "./blocks.js";
