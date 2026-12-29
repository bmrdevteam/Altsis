/**
 * 서버가 붙이는 기본 이름(「○○ (복사)」「가져온 양식」「웹앱」…).
 * 만든 사람의 화면 언어로 저장한다(#2687). 한국어는 전과 글자 하나 다르지 않다.
 * 영어 글은 프런트 사전의 같은 이름과 같은 낱말이다(tests/utils/defaultNames.test.js가 견준다).
 *
 * 여기에 넣지 않는 것: 「N차 승인」(utils/approvalLineEdit.js가 글자로 판별 — 프런트가 그릴 때만 바꾼다),
 * 서버·프런트가 글자로 맞춘 값(「내 테마」「새 대화」), Alter·목표 계산이 읽는 값(「양식」「문서 신청」).
 */
import { DEFAULT_LOCALE, isSupportedLocale } from "./locale.js";

/** 종류 → 언어 → 글. `{{이름}}` 자리에 값을 끼운다. */
export const DEFAULT_NAMES = Object.freeze({
  /** 활동·보드·글 복제. alter/tools/lib/copyTitles.js가 (복사)·(copy)를 모두 복사본으로 알아본다. */
  copy: { ko: "{{title}} (복사)", en: "{{title}} (copy)" },
  /** 관리자 양식 복사 */
  formCopy: { ko: "{{title}}의 사본", en: "Copy of {{title}}" },
  importedForm: { ko: "가져온 양식", en: "Imported form" },
  webApp: { ko: "웹앱", en: "Web app" },
  memo: { ko: "메모", en: "Memo" },
  formDeadline: { ko: "{{title}} 마감", en: "{{title}} due" },
});

/**
 * @param {keyof typeof DEFAULT_NAMES} kind
 * @param {string} [locale] 모르는 언어는 한국어
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export const defaultName = (kind, locale, params = {}) => {
  const texts = DEFAULT_NAMES[kind];
  if (!texts) throw new Error(`unknown default name: ${kind}`);
  const template = texts[isSupportedLocale(locale) ? locale : DEFAULT_LOCALE];
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => String(params[key] ?? ""));
};
