/**
 * 출력 문서의 언어. 화면의 언어가 아니라 문서를 만든 글을 따른다: 영어 서류는 한국어 화면에서 열어도 영어 서류다.
 */
import i18n from "i18n";
import { INTL_LOCALE } from "i18n/format";
import { DEFAULT_LOCALE, isSupportedLocale, Locale } from "i18n/locale";
import { hasHangul } from "layout/navbar/alterUi/say";
import { MARK_HTML } from "./marks";

export type TOutputLocale = Locale;
export const OUTPUT_INTL = INTL_LOCALE;

export const screenLocale = (): TOutputLocale => (isSupportedLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE);

/** 자리의 이름을 뺀 글에 한글이 있으면 한국어, 글자만 있으면 영어. 글이 없으면 화면의 언어 */
export const outputLocale = (content: string): TOutputLocale => {
  const text = content.replace(MARK_HTML, "").replace(/<[^>]*>/g, "");
  if (hasHangul(text)) return "ko";
  return /[A-Za-z]{2}/.test(text) ? "en" : screenLocale();
};

const KEYS = {
  yes: "output.word.yes",
  no: "output.word.no",
  grade: "output.word.grade",
  group: "output.word.group",
  approval: "output.word.approval",
  signature: "output.word.signature",
} as const;
/** 만든 사람이 적지 않고 문서가 스스로 적는 말 */
export const outputWord = (locale: TOutputLocale, word: keyof typeof KEYS, n = ""): string => i18n.getFixedT(locale, "forms")(KEYS[word], { n });

export type TSubmitterClass = { grade?: string; group?: string };
/** 「2」 「1」 → 「2학년 1반」. 학교가 이름을 붙인 학년·반은 그대로 쓴다 */
export const classText = ({ grade = "", group = "" }: TSubmitterClass, locale: TOutputLocale) =>
  [/^\d+$/.test(grade) ? outputWord(locale, "grade", grade) : grade, /^\d+$/.test(group) ? outputWord(locale, "group", group) : group].filter(Boolean).join(" ");
