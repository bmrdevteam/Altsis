/**
 * Alter prep 화면용 저장된 지침·참고자료.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */
import { AiLibraryItem } from "../../../models/index.js";
import {
  PROMPT_LIMITS,
  normalizeGuidelines,
  normalizeReferences,
  truncateText,
} from "../../aiPromptPolicy.js";
import { isSchoolOfficialVisibility, schoolOfficialMatch } from "../../aiLibraryAcl.js";
import { SKILL_IDS } from "./ids.js";
import { resolveSkillId } from "./catalog.js";
import { hasSchoolSkillConfig, loadSchoolSkillLibraryParts } from "./promptPack.js";

/**
 * Alter prep UI용 — 저장된 지침/참고자료 (기본 가이드 문구는 넣지 않음).
 * references 는 선택 전 전체 목록(인덱스는 프롬프트와 동일 순서).
 * syllabus/evaluation/archive/document/form-response/activity(-review) 는
 * instructionItems + defaultGuidelineItemIds 도 함께 반환.
 * 목록·기본 선택은 관리에서 연결·태그한 항목만 (미연결 others 폴백 없음).
 */
export const resolveSkillPrepSettings = async (
  academyId,
  school,
  season,
  skillId,
  opts = {}
) => {
  const skill = resolveSkillId(skillId);
  const skillConfig = school?.aiConfig?.skills?.[skill] || null;
  const useSchool = hasSchoolSkillConfig(school);
  const prepUserId = opts.userId;
  const prepIsTeacher = !!opts.isTeacher;

  const skipRefs =
    skill === SKILL_IDS.SYLLABUS_DRAFT ||
    skill === SKILL_IDS.EVALUATION_DRAFT ||
    skill === SKILL_IDS.DOCUMENT_DRAFT ||
    skill === SKILL_IDS.DOCUMENT_REVIEW ||
    skill === SKILL_IDS.FORM_RESPONSE_DRAFT ||
    skill === SKILL_IDS.ACTIVITY_DRAFT ||
    skill === SKILL_IDS.FORM_DRAFT;

  const hasInstructionPicker =
    skill === SKILL_IDS.SYLLABUS_DRAFT ||
    skill === SKILL_IDS.EVALUATION_DRAFT ||
    skill === SKILL_IDS.ARCHIVE_DRAFT ||
    skill === SKILL_IDS.DOCUMENT_DRAFT ||
    skill === SKILL_IDS.DOCUMENT_REVIEW ||
    skill === SKILL_IDS.FORM_RESPONSE_DRAFT ||
    skill === SKILL_IDS.ACTIVITY_DRAFT ||
    skill === SKILL_IDS.FORM_DRAFT;

  /** 지침 선택 스킬은 관리에서 연결·태그한 항목만 prep에 노출 */
  const loadLibraryChoicesByKind = async (kind, emptyTitle) => {
    if (!school?._id) {
      return { items: [], defaultIds: [] };
    }
    const linkedIds = Array.isArray(skillConfig?.libraryItemIds)
      ? skillConfig.libraryItemIds.map(String).filter(Boolean)
      : [];
    const linkedSet = new Set(linkedIds);
    const query = { school: school._id, kind };
    if (kind === "instruction" || !prepIsTeacher || !prepUserId) {
      Object.assign(query, schoolOfficialMatch);
    } else {
      query.$or = [
        ...schoolOfficialMatch.$or,
        { visibility: "shared" },
        { visibility: "personal", owner: prepUserId },
      ];
    }
    const items = await AiLibraryItem(academyId)
      .find(query)
      .select("_id title content skillTags visibility")
      .lean();
    const byId = new Map();
    const tagged = [];
    const extra = [];
    for (const it of items || []) {
      const id = String(it._id);
      const tags = Array.isArray(it.skillTags)
        ? it.skillTags.map(String)
        : [];
      const row = {
        _id: id,
        title: it.title || emptyTitle,
        content: truncateText(it.content || "", 400),
      };
      byId.set(id, row);
      if (linkedSet.has(id)) continue;
      const official = isSchoolOfficialVisibility(it.visibility);
      if (official) {
        if (tags.includes(skill)) tagged.push(row);
      } else if (kind === "learning") {
        if (tags.length === 0 || tags.includes(skill)) extra.push(row);
      }
    }
    // 관리 화면 연결 순서 유지
    const linked = linkedIds.map((id) => byId.get(id)).filter(Boolean);
    const list = [...linked, ...tagged, ...extra];
    const defaultIds =
      linked.length > 0
        ? linked.map((r) => r._id)
        : tagged.map((r) => r._id);
    return { items: list, defaultIds };
  };

  const loadInstructionChoices = async () => {
    const { items, defaultIds } = await loadLibraryChoicesByKind(
      "instruction",
      "지침"
    );
    return {
      instructionItems: items,
      defaultGuidelineItemIds: defaultIds,
    };
  };

  const loadLearningChoices = async () => {
    const { items, defaultIds } = await loadLibraryChoicesByKind(
      "learning",
      "학습정보"
    );
    return {
      learningItems: items,
      defaultLearningItemIds: defaultIds,
    };
  };

  if (useSchool) {
    const { instructionBlocks, learningRefs } =
      await loadSchoolSkillLibraryParts(academyId, school, skillConfig);
    const baseInstructions =
      instructionBlocks.length > 0
        ? ""
        : normalizeGuidelines(skillConfig?.instructions || "");
    const guidelines = truncateText(
      [baseInstructions, ...instructionBlocks].filter(Boolean).join("\n\n"),
      PROMPT_LIMITS.GUIDELINES_TOTAL_CHARS ||
        PROMPT_LIMITS.GUIDELINES_CHARS * 4
    );
    const base = {
      guidelines,
      references: skipRefs ? [] : learningRefs,
      fromSchool: true,
    };
    if (hasInstructionPicker) {
      const choices = await loadInstructionChoices();
      if (skill === SKILL_IDS.DOCUMENT_REVIEW) {
        const learning = await loadLearningChoices();
        return { ...base, ...choices, ...learning };
      }
      return { ...base, ...choices };
    }
    return base;
  }

  const seasonBase = {
    guidelines: normalizeGuidelines(season?.aiSettings?.guidelines || ""),
    references: skipRefs
      ? []
      : normalizeReferences(season?.aiSettings?.references || []),
    fromSchool: false,
  };
  if (hasInstructionPicker) {
    const choices = await loadInstructionChoices();
    if (skill === SKILL_IDS.DOCUMENT_REVIEW) {
      const learning = await loadLearningChoices();
      return { ...seasonBase, ...choices, ...learning };
    }
    return { ...seasonBase, ...choices };
  }
  return seasonBase;
};
