/**
 * @file 템플릿 고르기 창의 묶음(#2813): 템플릿을 묶음으로 나누고, 묶음 안에서 많이 쓴 순으로 놓고, 이름으로 찾는다.
 * 보드 활동은 분류가 묶음이고(없으면 기타), 관리자 양식과 꾸러미는 종류가 곧 묶음이다. 화면 없이 시험할 수 있게 따로 둔다.
 */
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import {
  TEMPLATE_CATEGORIES,
  TTemplate,
  TTemplateCategory,
  TTemplateGroup,
} from "types/template";

/** 묶음이 보이는 순서: 분류(기타가 맨 끝) 다음에 종류. 보드 문서·보드(#2822)는 종류가 곧 묶음이다 */
export const GROUP_ORDER: readonly TTemplateGroup[] = [
  ...TEMPLATE_CATEGORIES,
  "timetable",
  "syllabus",
  "print",
  "pack",
  "boardPost",
  "board",
];

/** 묶음의 그림(assets/svg의 이름) */
export const GROUP_ICON: Record<TTemplateGroup, string> = {
  request: "editNote",
  worksheet: "article",
  lesson: "menuBook",
  record: "write",
  survey: "checklist",
  etc: "horizontalDots",
  timetable: "calender",
  syllabus: "article",
  print: "print",
  pack: "folder",
  boardPost: "description",
  board: "dashboard",
};

const isCategory = (value: unknown): value is TTemplateCategory =>
  TEMPLATE_CATEGORIES.includes(value as TTemplateCategory);

/** 템플릿의 묶음. 분류가 없거나 모르는 값인 보드 활동(옛 템플릿)은 기타다 */
export const groupOf = (
  template: Pick<TTemplate, "kind" | "category">,
): TTemplateGroup =>
  template.kind !== "boardActivity"
    ? template.kind
    : isCategory(template.category)
      ? template.category
      : "etc";

/** 묶음의 이름 */
export const groupLabel = (group: TTemplateGroup): string =>
  isCategory(group)
    ? i18n.t(`common:template.category.${group}`)
    : i18n.t(`common:template.kind.${group}`);

/** 버전(#2818): 작성자가 내용을 바꾼 횟수 + 1. 칸이 없는 옛 템플릿은 1이다 */
export const revisionOf = (template: Pick<TTemplate, "revision">): number =>
  Math.max(1, Number(template.revision) || 1);

export const useCountOf = (template: Pick<TTemplate, "useCount">): number =>
  Math.max(0, Number(template.useCount) || 0);

/** 「12회 사용」. 한 번도 쓰지 않았으면 빈 글(숫자를 보이지 않는다) */
export const useCountLabel = (
  template: Pick<TTemplate, "useCount">,
): string => {
  const n = useCountOf(template);
  return n > 0 ? i18n.t(`common:${countKey("template.uses", n)}`, { n }) : "";
};

/** 많이 쓴 순. 같으면 받은 순서(서버가 새것부터 준다)를 지킨다 */
export const sortByUse = <T extends Pick<TTemplate, "useCount">>(
  templates: T[],
): T[] =>
  templates
    .map((template, index) => ({ template, index }))
    .sort(
      (a, b) =>
        useCountOf(b.template) - useCountOf(a.template) || a.index - b.index,
    )
    .map(({ template }) => template);

export type TTemplateSection = { group: TTemplateGroup; items: TTemplate[] };

/**
 * 묶음마다 나눈다. 빈 묶음은 없고, 묶음 안은 많이 쓴 순이다.
 * first를 주면 그 묶음이 맨 앞에 온다(양식 관리에서 열려 있던 탭의 종류).
 */
export const groupTemplates = (
  templates: TTemplate[],
  first?: TTemplateGroup,
): TTemplateSection[] => {
  const order = first
    ? [first, ...GROUP_ORDER.filter((group) => group !== first)]
    : GROUP_ORDER;
  return order
    .map((group) => ({
      group,
      items: sortByUse(templates.filter((one) => groupOf(one) === group)),
    }))
    .filter((section) => section.items.length > 0);
};

/** 이름으로 찾는다(대소문자 무시). 찾는 글이 비면 전부. 결과는 많이 쓴 순이다 */
export const searchTemplates = (
  templates: TTemplate[],
  keyword: string,
): TTemplate[] => {
  const word = keyword.trim().toLowerCase();
  return sortByUse(
    word
      ? templates.filter((one) =>
          (one.title || "").toLowerCase().includes(word),
        )
      : templates,
  );
};
