/** 저장된 템플릿을 말하는가(#2778). 템플릿 갈래를 여는 낱말과, 새 초안 스킬로 넘기지 않을 말을 여기 한 곳에 둔다. */

/** 템플릿 업무 갈래를 여는 낱말(skills/work/templateSkill.js). */
export const TEMPLATE_WORD_RE = /템플릿|template/i;

const USES_TEMPLATE_RE = /템플릿\s*(으로|로|대로|에|(을|를)?\s*(써|쓰|사용|이용|채|골라|고르|찾|적용))/;

/**
 * 있는 템플릿으로 쓰자는 말(「품의서 템플릿으로 기안 써 줘」). 초안 스킬로 바로 넘기면 템플릿을 찾지 않고 새로 지어 쓰므로 도구가 맡는다.
 * 「템플릿 만들어 줘」는 새로 만드는 말이라 여기에 들지 않는다.
 */
export const usesSavedTemplate = (text) => USES_TEMPLATE_RE.test(String(text || ""));

/** Alter가 하지 않는 템플릿 일: 템플릿으로 저장하기·지우기. */
export const KEEPS_TEMPLATE_RE = /템플릿\S*\s*(을|를)?\s*(삭제|지워|지우|없애)|템플릿(\s*목록)?(으로|에)?\s*(저장|등록|옮)/;
