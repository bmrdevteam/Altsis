/**
 * 스킬 기본 지침과 학교 라이브러리 → 프롬프트 팩.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */
import { AiLibraryItem } from "../../../models/index.js";
import {
  getReferenceLimits,
  normalizeGuidelines,
  selectReferencesForPrompt,
  truncateText,
} from "../../aiPromptPolicy.js";
import { schoolOfficialMatch } from "../../aiLibraryAcl.js";
import { SKILL_IDS } from "./ids.js";
import { resolveSkillId } from "./catalog.js";

/**
 * 학교 aiConfig + 라이브러리 → 스킬별 지침/참고자료 팩.
 * school.aiConfig 가 없으면 시즌 aiSettings 로 fallback.
 */
export const hasSchoolSkillConfig = (school) =>
  !!(
    school?.aiConfig?.skills &&
    typeof school.aiConfig.skills === "object" &&
    Object.keys(school.aiConfig.skills).length > 0
  );

export const defaultSkillGuide = (skill) => {
  // chat: 상황형 기본 지침 없음 — 공통 안전·화면 맥락만 (alterCorePrompt)
  if (skill === SKILL_IDS.CHAT) return "";
  if (skill === SKILL_IDS.SYLLABUS_DRAFT) {
    return "구체성, 학습목표와 활동 연결, 평가 정합성을 중심으로 도와주세요.";
  }
  if (skill === SKILL_IDS.EVALUATION_DRAFT) {
    return "학생을 존중하는 공손한 문어체로, 관찰 가능한 사실과 성장 포인트를 2~4문장으로 작성하세요.";
  }
  if (skill === SKILL_IDS.ARCHIVE_DRAFT) {
    return "학생을 존중하는 공손한 문어체로, 관찰 가능한 행동·성장·관계 특성을 2~5문장으로 작성하세요. 추측·낙인·민감정보는 피하세요.";
  }
  if (skill === SKILL_IDS.DOCUMENT_DRAFT) {
    return "학교 문서에 맞는 명확한 마크다운으로, 바로 쓸 수 있는 완성본을 작성하세요(뼈대만 두지 말 것). 제목·목록·표·체크리스트를 문서 목적에 맞게 활용하고, 퀴즈·인터랙티브 자료는 ```html-app``` 블록을 사용하세요. 추측·민감정보는 넣지 마세요.";
  }
  if (skill === SKILL_IDS.DOCUMENT_REVIEW) {
    return "작성 지침·학교 문서 작성 기준에 맞춰 누락·과장·비구체성·비일관성을 점검하세요. 학생을 존중하는 공손한 문어체를 기준으로 보고, 근거 없는 추측·낙인·민감정보 노출이 있으면 지적하세요.";
  }
  if (skill === SKILL_IDS.FORM_RESPONSE_DRAFT) {
    return "양식 안내·필드 규칙을 지키며 응답 초안을 작성하세요. docResponse는 `(작성)`·`(본문 작성)` 등 작성 칸만 채우고 표·수신/경유·로고 골격은 유지하세요. 선택형은 제시된 옵션만 쓰고, 근거 없는 사실·민감정보는 넣지 마세요.";
  }
  if (skill === SKILL_IDS.ACTIVITY_DRAFT) {
    return "활동 목적에 맞는 양식 구조를 만드세요. 제출·채점이 필요한 답은 text/textarea/radio/select 등 일반 필드로 만드세요. html-app은 제출이 필요 없는 데모·게임·시각 안내일 때만 쓰고, 퀴즈와 평가 모드는 동시에 켜지 마세요. 복수 응답과 응답 수정(allowResubmit)은 함께 켤 수 있습니다. 참고 자료는 content/docResponse의 links(http/https)로 넣고, 양식 멤버·작성 권한은 access에 역할 그룹만 지정하세요.";
  }
  if (skill === SKILL_IDS.FORM_DRAFT) {
    return "관리자 양식 에디터에서 바로 검토할 문서를 만드세요. 빈 뼈대가 아니라 실제 작성 분량(문장·표 칸)을 채우세요. 헤더·라벨 칸은 배경색·굵기로 구분하고, 유형(시간표·강의계획서·출력) 규칙과 카탈로그 location만 지키세요. 수정 요청은 해당 블록·셀만 바꾸고 나머지 id·레이아웃·요청하지 않은 스타일은 유지하세요. 이미지 블록은 만들지 마세요.";
  }
  if (skill === SKILL_IDS.DECK_DRAFT) {
    return "학생이 한눈에 읽는 짧은 말로 쓰고, 여는 물음에서 시작해 내용, 정리로 이어지게 하세요.";
  }
  if (skill === SKILL_IDS.SHEET_DRAFT) {
    return "표 하나에 한 가지를 담고, 머리 칸은 짧게, 셈이 필요한 칸은 수식으로 채우세요.";
  }
  if (skill === SKILL_IDS.SITE_DRAFT) {
    return "처음 온 사람이 무엇을 하는 곳인지 바로 알게 쓰고, 궁금해할 차례로 짧은 글을 놓으세요.";
  }
  if (skill === SKILL_IDS.ASSESSMENT_GRADE) {
    return "학생을 존중하는 공손한 문어체로, 응답과 루브릭 설명에 근거해 수준·점수를 고르고 짧은 피드백을 작성하세요. 추측·낙인·민감정보는 피하세요.";
  }
  if (skill === SKILL_IDS.SEARCH) {
    return "권한 있는 데이터만 조회하세요. 추측·낙인·민감정보(주민번호·연락처·주소)는 결과에 넣지 마세요. 사실과 숫자는 쿼리 결과에만 근거하세요.";
  }
  if (skill === SKILL_IDS.AGENT) {
    return "읽기 전용 도구 결과에만 근거하세요. 사용자·학교·학기를 도구 인자로 바꾸지 마세요. 추측·낙인·민감정보는 넣지 마세요.";
  }
  return "";
};

/** 라이브러리/레거시 없을 때 스킬 기본 지침 (chat은 빈 문자열) */
export const skillGuidelineFallback = (skill, legacy = "") => {
  if (skill === SKILL_IDS.CHAT) {
    return normalizeGuidelines(legacy || "");
  }
  return normalizeGuidelines(legacy || defaultSkillGuide(skill));
};

/** 스킬에 선택된 라이브러리 → 지침 블록 / 학습정보 */
export const loadSchoolSkillLibraryParts = async (
  academyId,
  school,
  skillConfig,
  { isChat = false } = {}
) => {
  let learningRefs = [];
  const learningTitles = [];
  const instructionBlocks = [];
  const limits = getReferenceLimits(isChat ? "chat" : "default");
  const ids = Array.isArray(skillConfig?.libraryItemIds)
    ? skillConfig.libraryItemIds.map(String).filter(Boolean)
    : [];
  if (ids.length > 0 && school?._id) {
    const items = await AiLibraryItem(academyId)
      .find({
        _id: { $in: ids },
        school: school._id,
        ...schoolOfficialMatch,
      })
      .lean();
    const byId = new Map(items.map((it) => [String(it._id), it]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
    for (const it of ordered) {
      if (!(it.content || it.title)) continue;
      if (it.kind === "instruction") {
        instructionBlocks.push(
          `### ${it.title || "지침"}\n${truncateText(
            it.content || "",
            limits.instructionBlockChars
          )}`
        );
      } else {
        learningTitles.push(String(it.title || "학습정보").trim() || "학습정보");
        learningRefs.push({
          title: it.title,
          content: it.content,
          libraryItemId: String(it._id),
        });
      }
    }
  }
  return { instructionBlocks, learningRefs, learningTitles, libraryItemIds: ids };
};

/**
 * chat: 선택된 학습정보 제목 전체 목록 (본문 한도 밖 안내)
 * @param {string[]} titles
 * @param {number} includedCount
 */
export const buildChatLibraryTitleBlock = (titles = [], includedCount = 0) => {
  const list = (titles || []).filter(Boolean);
  if (list.length === 0) return "";
  const lines = list.map((t, i) => `${i + 1}. ${t}`);
  const note =
    includedCount < list.length
      ? `\n(이번 턴 본문 참고는 상위 ${includedCount}개까지. 나머지는 제목만 표시 — 질문 관련 검색으로 보완될 수 있음)`
      : "";
  return `## 적용 라이브러리\n${lines.join("\n")}${note}`;
};

export const resolveSkillPromptPack = async (
  academyId,
  school,
  season,
  skillId,
  referenceIndexes
) => {
  const skill = resolveSkillId(skillId);
  const skillConfig = school?.aiConfig?.skills?.[skill] || null;
  const useSchool = hasSchoolSkillConfig(school);
  const isChat = skill === SKILL_IDS.CHAT;
  const limits = getReferenceLimits(isChat ? "chat" : "default");

  if (useSchool) {
    const { instructionBlocks, learningRefs, learningTitles, libraryItemIds } =
      await loadSchoolSkillLibraryParts(academyId, school, skillConfig, {
        isChat,
      });

    // 지침은 라이브러리(instruction) 선택이 우선.
    // chat은 기본 가이드 없이 라이브러리/레거시만. 다른 스킬은 defaultSkillGuide fallback.
    const baseInstructions =
      instructionBlocks.length > 0
        ? ""
        : skillGuidelineFallback(skill, skillConfig?.instructions || "");

    let guidelines = truncateText(
      [baseInstructions, ...instructionBlocks].filter(Boolean).join("\n\n"),
      limits.guidelinesTotal
    );

    const skipRefs = skill === SKILL_IDS.SYLLABUS_DRAFT;
    const references = skipRefs
      ? []
      : selectReferencesForPrompt(learningRefs, referenceIndexes, {
          count: limits.count,
          chars: limits.chars,
        });

    if (isChat && learningTitles.length > 0) {
      const titleBlock = buildChatLibraryTitleBlock(
        learningTitles,
        references.length
      );
      guidelines = truncateText(
        [guidelines, titleBlock].filter(Boolean).join("\n\n"),
        limits.guidelinesTotal
      );
    }

    const learningLibraryItemIds = learningRefs
      .map((r) => r.libraryItemId)
      .filter(Boolean);

    return {
      guidelines,
      references,
      exampleSyllabusIds: skipRefs
        ? []
        : Array.isArray(skillConfig?.exampleSyllabusIds)
          ? skillConfig.exampleSyllabusIds.map(String)
          : [],
      examples: {},
      schoolId: school?._id ? String(school._id) : null,
      fromSchool: true,
      libraryItemIds,
      learningLibraryItemIds,
      learningTitles,
    };
  }

  // fallback: 시즌 설정 (마이그레이션 전). chat은 시즌 지침만, 없으면 빈 지침.
  const skipRefs = skill === SKILL_IDS.SYLLABUS_DRAFT;
  return {
    guidelines: skillGuidelineFallback(
      skill,
      season?.aiSettings?.guidelines || ""
    ),
    references: skipRefs
      ? []
      : selectReferencesForPrompt(
          season?.aiSettings?.references || [],
          referenceIndexes,
          { count: limits.count, chars: limits.chars }
        ),
    exampleSyllabusIds: skipRefs
      ? []
      : Array.isArray(season?.aiSettings?.exampleSyllabusIds)
        ? season.aiSettings.exampleSyllabusIds.map(String)
        : [],
    examples: skipRefs ? {} : season?.aiSettings?.examples || {},
    schoolId: school?._id ? String(school._id) : null,
    fromSchool: false,
    libraryItemIds: [],
    learningLibraryItemIds: [],
    learningTitles: [],
  };
};
