/**
 * Alter 대화 위 「현재 화면」 이름. 화면이 이름(label)을 주면 그것, 아니면 화면 종류로 정한 이름,
 * 등록 안 된 화면이면 보이는 글자로 읽은 이름(screenName), 그것도 없으면 「일반」.
 * 패널에만 보이는 이름이라 화면 언어로 그린다(Alter에 보내는 화면 이름은 AlterPanel이 따로 한국어로 만든다).
 * 화면이 준 이름도 알려진 고정 이름이면 화면 언어로 바꾼다(screenNames.ts). 값이 낀 이름은 머리말·꼬리말만, 학교가 지은 이름은 그대로.
 */
import i18n from "i18n";
import { SCHOOL_TAB_HASH } from "pages/admin/schools/schoolTabs";
import { SCREEN_NAME_SEP, screenNameKey, screenNamePieces } from "./screenNames";

const PAGE_TYPES = new Set([
  "syllabus-edit",
  "syllabus",
  "evaluation",
  "archive",
  "docs",
  "document",
  "deck",
  "spreadsheet",
  "site",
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

/** 화면이 준 이름(대화에 저장된 이름 포함)을 화면 언어로. 한국어 화면은 사전 글이 받은 이름과 같은 글자다. */
export const givenScreenName = (label: string, pageType?: string): string => {
  const key = screenNameKey(label, pageType);
  if (key) return i18n.t(`alter:local.screenName.${key}`);
  const pieces = screenNamePieces(label, pageType);
  if (!pieces) return label;
  return pieces
    .map((piece) =>
      "text" in piece
        ? piece.text
        : "name" in piece
          ? i18n.t(`alter:local.screenName.${piece.name}`)
          : "people" in piece
            ? i18n.t(piece.people === 1 ? "alter:local.screenPeopleOne" : "alter:local.screenPeopleMany", { n: piece.people })
            : i18n.t(`alter:local.screenTail.${piece.tail}`)
    )
    .join(SCREEN_NAME_SEP);
};
const givenName = givenScreenName;

/** 양식 안의 발표·시트 칸이 열려 있으면 칸 이름을 붙인다. 초안이 어느 칸에 들어가는지 보인다. */
export const screenLabel = (pageContext: TScreen | null | undefined, screenName?: string): string =>
  [pageLabel(pageContext, screenName), pageContext?.openSource?.label].filter(Boolean).join(SCREEN_NAME_SEP);

/** 읽은 이름 「제목 · 탭」의 탭은 주소 해시(늘 한국어)다. 학교 관리의 탭이면 화면 언어로 바꾸고, 제목과 같은 말이면 한 번만 적는다. */
const readName = (name: string): string => {
  const at = name.lastIndexOf(SCREEN_NAME_SEP);
  const hash = at < 0 ? "" : name.slice(at + SCREEN_NAME_SEP.length);
  const key = (Object.keys(SCHOOL_TAB_HASH) as (keyof typeof SCHOOL_TAB_HASH)[]).find((one) => SCHOOL_TAB_HASH[one] === hash);
  if (!key) return name;
  const [title, tab] = [name.slice(0, at), i18n.t(`admin:schools.tab.${key}`)];
  return title === tab ? title : title + SCREEN_NAME_SEP + tab;
};

type TScreen = { label?: string; pageType?: string; openSource?: { label: string } };
const pageLabel = (pageContext: TScreen | null | undefined, screenName?: string): string =>
  (pageContext?.label && givenName(pageContext.label, pageContext.pageType)) ||
  (pageContext?.pageType && PAGE_TYPES.has(pageContext.pageType) ? typeName(pageContext.pageType) : undefined) ||
  (!pageContext && screenName ? readName(screenName) : typeName("general"));
