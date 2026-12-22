/**
 * 초안 스킬 공용 커널(#874)을 aiSkills.js 없이 따로 시험한다.
 */
import { AI_ERRORS } from "../../src/services/aiPromptPolicy.js";
import {
  SKILL_IDS,
  SKILL_CATALOG,
  listSkills,
  resolveSkillId,
  mergeTokenUsage,
  mapProviderError,
  hasImageAttachments,
  mergeContextSourceText,
  modelSupportsVision,
  assertVisionIfNeeded,
  hasSchoolSkillConfig,
  defaultSkillGuide,
  skillGuidelineFallback,
  buildChatLibraryTitleBlock,
} from "../../src/services/aiDrafts/kernel/index.js";
import * as aiSkills from "../../src/services/aiSkills.js";

describe("커널: id와 목록", () => {
  test("목록에 모든 id가 있고, 모르는 id는 chat, 옛 id는 새 id로 바꾼다", () => {
    for (const id of new Set(Object.values(SKILL_IDS))) {
      expect(SKILL_CATALOG[id]?.id).toBe(id);
    }
    expect(listSkills()).toHaveLength(Object.keys(SKILL_CATALOG).length);
    expect(resolveSkillId("syllabus-review")).toBe(SKILL_IDS.SYLLABUS_DRAFT);
    expect(resolveSkillId("없는-스킬")).toBe(SKILL_IDS.CHAT);
    expect(resolveSkillId(undefined)).toBe(SKILL_IDS.CHAT);
  });

  test("aiSkills.js는 커널의 같은 값을 다시 내보낸다", () => {
    expect(aiSkills.SKILL_IDS).toBe(SKILL_IDS);
    expect(aiSkills.SKILL_CATALOG).toBe(SKILL_CATALOG);
    expect(aiSkills.resolveSkillId).toBe(resolveSkillId);
    expect(aiSkills.mergeTokenUsage).toBe(mergeTokenUsage);
    expect(typeof aiSkills.resolveSkillPromptPack).toBe("function");
    expect(typeof aiSkills.resolveSkillPrepSettings).toBe("function");
    expect(aiSkills.listSkills).toBe(listSkills);
  });
});

describe("커널: 생성 도우미", () => {
  test("토큰 사용량을 항목별로 더한다", () => {
    expect(mergeTokenUsage(null, null)).toBeNull();
    const b = { promptTokens: 2, totalTokens: 3 };
    const copied = mergeTokenUsage(null, b);
    expect(copied).toEqual(b);
    expect(copied).not.toBe(b);
    expect(mergeTokenUsage({ promptTokens: 1, candidatesTokens: 4 }, b)).toEqual({
      promptTokens: 3,
      candidatesTokens: 4,
      thoughtsTokens: 0,
      totalTokens: 3,
    });
  });

  test("제공자 오류를 Alter 오류 코드로 바꾼다", () => {
    expect(mapProviderError({ status: 404 })).toBe(AI_ERRORS.MODEL_NOT_FOUND);
    expect(mapProviderError({ status: 401 })).toBe(AI_ERRORS.INVALID_API_KEY);
    expect(mapProviderError({ status: 403 })).toBe(AI_ERRORS.INVALID_API_KEY);
    expect(mapProviderError({ code: "AI_TIMEOUT", status: 404 })).toBe(AI_ERRORS.GENERATION_FAILED);
    expect(mapProviderError(null)).toBe(AI_ERRORS.GENERATION_FAILED);
    // 거절·한도·제공자 오류를 나눈다(#2480): 모두 「잠시 후 다시」로 나가 까닭이 남지 않았다.
    expect(mapProviderError({ status: 400 })).toBe(AI_ERRORS.REQUEST_REJECTED);
    expect(mapProviderError({ status: 429 })).toBe(AI_ERRORS.RATE_LIMITED);
    expect(mapProviderError({ status: 503 })).toBe(AI_ERRORS.PROVIDER_DOWN);
    expect(mapProviderError({ status: 504 })).toBe(AI_ERRORS.GENERATION_FAILED);
  });
});

describe("커널: 첨부 맥락", () => {
  const withImage = { attachments: [{ kind: "image", key: "k" }] };

  test("이미지 첨부와 비전 모델을 가린다", () => {
    expect(hasImageAttachments(withImage)).toBe(true);
    expect(hasImageAttachments({ attachments: [{ kind: "image" }] })).toBe(false);
    expect(modelSupportsVision("gpt-3.5-turbo")).toBe(false);
    expect(modelSupportsVision("")).toBe(false);
    expect(modelSupportsVision("gemini-2.5-flash")).toBe(true);
    expect(() => assertVisionIfNeeded("gpt-3.5-turbo", withImage)).toThrow(
      expect.objectContaining({ status: 400, code: AI_ERRORS.GENERATION_FAILED })
    );
    expect(() => assertVisionIfNeeded("gpt-3.5-turbo", {})).not.toThrow();
  });

  test("본문과 덧붙일 글을 빈 줄로 잇고 한도로 자른다", () => {
    expect(mergeContextSourceText({ sourceText: " 가 " }, " 나 ", 100)).toBe("가\n\n나");
    expect(mergeContextSourceText({ sourceText: "가".repeat(20) }, "", 5)).toBe("가가가가가…");
    expect(mergeContextSourceText({}, "", 10)).toBe("");
  });
});

describe("커널: 지침", () => {
  test("학교 스킬 설정이 있어야 학교 지침을 쓴다", () => {
    expect(hasSchoolSkillConfig(null)).toBe(false);
    expect(hasSchoolSkillConfig({ aiConfig: { skills: {} } })).toBe(false);
    expect(hasSchoolSkillConfig({ aiConfig: { skills: { chat: {} } } })).toBe(true);
  });

  test("chat은 기본 지침이 없고, 다른 스킬은 저장된 지침이 없을 때 기본 지침을 쓴다", () => {
    expect(defaultSkillGuide(SKILL_IDS.CHAT)).toBe("");
    expect(skillGuidelineFallback(SKILL_IDS.CHAT, "")).toBe("");
    expect(skillGuidelineFallback(SKILL_IDS.EVALUATION_DRAFT, "")).toContain(
      defaultSkillGuide(SKILL_IDS.EVALUATION_DRAFT).slice(0, 10)
    );
    expect(skillGuidelineFallback(SKILL_IDS.EVALUATION_DRAFT, "학교 지침")).toContain("학교 지침");
  });

  test("본문에 다 못 넣은 학습정보 제목은 목록과 안내로 보여 준다", () => {
    expect(buildChatLibraryTitleBlock([], 0)).toBe("");
    const block = buildChatLibraryTitleBlock(["가", "나"], 1);
    expect(block).toContain("1. 가\n2. 나");
    expect(block).toContain("상위 1개까지");
  });
});
