/**
 * Alter 대화 위 「현재 화면」 이름. 화면이 이름(label)을 주면 그것, 아니면 화면 종류로 정한 이름,
 * 등록 안 된 화면이면 보이는 글자로 읽은 이름(screenName), 그것도 없으면 「일반」.
 * 패널에만 보이는 이름이라 화면 언어로 그린다(Alter에 보내는 화면 이름은 AlterPanel이 따로 한국어로 만든다).
 * 화면이 준 이름도 알려진 고정 이름이면 화면 언어로 바꾼다(screenNames.ts). 값이 낀 이름·학교가 지은 이름은 그대로.
 */
import i18n from "i18n";
import { screenNameKey } from "./screenNames";

const PAGE_TYPES = new Set([
  "syllabus-edit",
  "syllabus",
  "evaluation",
  "archive",
  "docs",
  "document",
  "form-response",
  "activity",
  "form-editor",
  "assessment-grade",
  "course-list",
  "course",
  "calendar",
  "sheet",
  "guide",
]);

const typeName = (type: string) => i18n.t(`alter:local.screen.${type}` as "alter:local.screen.general");

const givenName = (label: string, pageType?: string): string => {
  const key = screenNameKey(label, pageType);
  return key ? i18n.t(`alter:local.screenName.${key}`) : label;
};

export const screenLabel = (pageContext: { label?: string; pageType?: string } | null | undefined, screenName?: string): string =>
  (pageContext?.label && givenName(pageContext.label, pageContext.pageType)) ||
  (pageContext?.pageType && PAGE_TYPES.has(pageContext.pageType) ? typeName(pageContext.pageType) : undefined) ||
  (!pageContext && screenName ? screenName : typeName("general"));
