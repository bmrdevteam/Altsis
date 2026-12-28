/**
 * prep에서 고른 지침·학습정보로 스킬별 지침 문자열을 만든다.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */
import { AiLibraryItem } from "../../../models/index.js";
import { PROMPT_LIMITS, normalizeReferences, truncateText } from "../../aiPromptPolicy.js";
import { schoolOfficialMatch } from "../../aiLibraryAcl.js";
import { SKILL_IDS } from "./ids.js";
import { resolveSkillId } from "./catalog.js";
import { defaultSkillGuide, resolveSkillPromptPack } from "./promptPack.js";

/** prep에서 고른 라이브러리 지침(+스킬 기본)으로 guidelines 문자열 구성 */
export const resolveLibraryGuidelines = async (
  academyId,
  school,
  season,
  skillId,
  context = {}
) => {
  const skill = resolveSkillId(skillId);
  // 사람이 설정 카드에서 지침을 모두 껐다. 빈 목록만으로는 「고르지 않음」과 갈리지 않아 끈 지침이 도로 쓰였다.
  if (context.guidelinesOff === true) return defaultSkillGuide(skill);
  const skillConfig = school?.aiConfig?.skills?.[skill] || null;
  const requested = Array.isArray(context.guidelineItemIds)
    ? context.guidelineItemIds.map(String).filter(Boolean)
    : [];
  const fallbackLinked = Array.isArray(skillConfig?.libraryItemIds)
    ? skillConfig.libraryItemIds.map(String).filter(Boolean)
    : [];
  const ids = requested.length > 0 ? requested : fallbackLinked;

  if (ids.length > 0 && school?._id) {
    const items = await AiLibraryItem(academyId)
      .find({
        _id: { $in: ids },
        school: school._id,
        kind: "instruction",
        ...schoolOfficialMatch,
      })
      .lean();
    const byId = new Map(items.map((it) => [String(it._id), it]));
    const blocks = ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((it) => {
        const title = String(it.title || "지침").trim();
        const body = String(it.content || "").trim();
        return body ? `### ${title}\n${body}` : "";
      })
      .filter(Boolean);
    if (blocks.length > 0) {
      return truncateText(
        blocks.join("\n\n"),
        PROMPT_LIMITS.GUIDELINES_TOTAL_CHARS ||
          PROMPT_LIMITS.GUIDELINES_CHARS * 4
      );
    }
  }

  const pack = await resolveSkillPromptPack(
    academyId,
    school,
    season,
    skill,
    context?.referenceIndexes
  );
  return pack.guidelines || defaultSkillGuide(skill);
};

/** 스킬 하나에 묶은 resolveLibraryGuidelines. 인자는 (academyId, school, season, context). */
const guidelinesFor = (skill) => (academyId, school, season, context = {}) =>
  resolveLibraryGuidelines(academyId, school, season, skill, context);

export const resolveSyllabusGuidelines = guidelinesFor(SKILL_IDS.SYLLABUS_DRAFT);

export const resolveEvaluationGuidelines = guidelinesFor(SKILL_IDS.EVALUATION_DRAFT);

export const resolveArchiveGuidelines = guidelinesFor(SKILL_IDS.ARCHIVE_DRAFT);

export const resolveDocumentGuidelines = guidelinesFor(SKILL_IDS.DOCUMENT_DRAFT);

export const resolveDeckGuidelines = guidelinesFor(SKILL_IDS.DECK_DRAFT);

export const resolveSheetGuidelines = guidelinesFor(SKILL_IDS.SHEET_DRAFT);

export const resolveSiteGuidelines = guidelinesFor(SKILL_IDS.SITE_DRAFT);

export const resolveDocumentReviewGuidelines = guidelinesFor(SKILL_IDS.DOCUMENT_REVIEW);

/** prep에서 고른 학습정보(+스킬 기본 연결)로 참고 블록 구성 */
export const resolveDocumentReviewLearningRefs = async (
  academyId,
  school,
  context = {},
  userId
) => {
  const skillConfig =
    school?.aiConfig?.skills?.[SKILL_IDS.DOCUMENT_REVIEW] || null;
  // learningItemIds 가 배열로 오면(빈 배열 포함) prep 선택을 그대로 사용
  const hasSelection = Array.isArray(context.learningItemIds);
  const requested = hasSelection
    ? context.learningItemIds.map(String).filter(Boolean)
    : [];
  const fallbackLinked = Array.isArray(skillConfig?.libraryItemIds)
    ? skillConfig.libraryItemIds.map(String).filter(Boolean)
    : [];
  const ids = hasSelection ? requested : fallbackLinked;
  if (!ids.length || !school?._id) return [];

  const query = {
    _id: { $in: ids },
    school: school._id,
    kind: "learning",
  };
  if (userId) {
    query.$or = [
      ...schoolOfficialMatch.$or,
      { visibility: "shared" },
      { visibility: "personal", owner: userId },
    ];
  } else {
    Object.assign(query, schoolOfficialMatch);
  }

  const items = await AiLibraryItem(academyId).find(query).lean();
  const byId = new Map(items.map((it) => [String(it._id), it]));
  const refs = ids
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((it) => ({
      title: String(it.title || "학습정보").trim(),
      content: String(it.content || "").trim(),
    }))
    .filter((r) => r.content || r.title);
  return normalizeReferences(refs);
};

export const resolveFormResponseGuidelines = guidelinesFor(SKILL_IDS.FORM_RESPONSE_DRAFT);

export const resolveAssessmentGradeGuidelines = guidelinesFor(SKILL_IDS.ASSESSMENT_GRADE);

export const resolveActivityGuidelines = guidelinesFor(SKILL_IDS.ACTIVITY_DRAFT);

export const resolveFormDraftGuidelines = guidelinesFor(SKILL_IDS.FORM_DRAFT);
