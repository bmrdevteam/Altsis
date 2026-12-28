/** 템플릿 창의 갈래. 화면 없이 시험할 수 있게 순수 함수로 둔다. */
import i18n from "i18n";
import { packContentsLine } from "components/template/packTemplates";
import { templateTraits, traitChipLabel } from "components/template/templateTraits";
import { TTemplate, TTemplateKind } from "types/template";

/** 둘러보기(모든 학원에 공개된 것) · 아카데미(우리 학원에 나눈 것) · 내 템플릿(내가 만든 것) */
export const SHELVES = ["browse", "academy", "mine"] as const;
export type TShelf = (typeof SHELVES)[number];

/** 창 왼쪽 위에서 고르는 종류 */
export const TABS = ["activity", "doc", "board", "form", "pack"] as const;
export type TTemplateTab = (typeof TABS)[number];
const KINDS: Record<TTemplateTab, readonly TTemplateKind[]> = {
  activity: ["boardActivity"],
  doc: ["boardPost"],
  board: ["board"],
  form: ["timetable", "syllabus", "print"],
  pack: ["pack"],
};
export const TAB_ICON: Record<TTemplateTab, string> = { activity: "editNote", doc: "menuBook", board: "dashboard", form: "article", pack: "folder" };
/** 학교에 적용하는 종류는 학교 관리자에게만 */
export const tabsFor = (isManager: boolean): TTemplateTab[] => TABS.filter((tab) => isManager || (tab !== "form" && tab !== "pack"));
export const tabOf = (kind: TTemplateKind): TTemplateTab => TABS.find((tab) => KINDS[tab].includes(kind)) ?? "activity";

/** 이 템플릿이 보이는 칸. 「전체」는 둘러보기, 「나만」은 내 템플릿 */
export const shelfOf = ({ scope }: Pick<TTemplate, "scope">): TShelf => (scope === "global" ? "browse" : scope === "school" ? "academy" : "mine");

/** @param locale 「둘러보기」에서 이 언어로 만든 것만. 없으면 모두 */
export const onShelf = (template: TTemplate, shelf: TShelf, locale?: string): boolean => {
  if (shelf === "mine") return Boolean(template.can?.edit);
  if (shelf === "academy") return template.scope === "school";
  return template.scope === "global" && (!locale || !template.locale || template.locale === locale);
};

const countOf = (list: unknown) => (Array.isArray(list) ? list.length : 0);

/** 이름 아래 한 줄: 담긴 것의 수나 특징. 없으면 설명 */
export const summaryOf = ({ kind, peek, description }: TTemplate): string => {
  if (kind === "pack") return packContentsLine(peek);
  if (kind === "board") {
    return (["activities", "posts"] as const)
      .map((part) => ({ part, n: countOf(peek?.[part]) }))
      .filter(({ n }) => n > 0)
      .map(({ part, n }) => `${i18n.t(`common:template.board.${part}`)} ${n}`)
      .join(" · ");
  }
  const traits = templateTraits(kind, peek).filter(({ chip }) => chip);
  return traits.length ? traits.map(traitChipLabel).join(" · ") : description || "";
};
