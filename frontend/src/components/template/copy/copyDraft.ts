/** 템플릿 사본의 셈: 본문을 떼어 내고, 담긴 것을 바꾸고 빼고, 올릴 파일로 만든다. 화면 없이 시험할 수 있게 따로 둔다. */
import i18n from "i18n";
import { packGroups } from "components/template/packTemplates";
import { TPackPart, TTemplateCategory, TTemplateDetail, TTemplateFile, TTemplateKind } from "types/template";

/** 고치고 있는 사본. 서버에 저장되지 않은 본문이다 */
export type TCopyDraft = { kind: TTemplateKind; locale?: string; version: number; title: string; description: string; category?: TTemplateCategory; payload: any };

/** 서버가 받는 이름 길이 */
export const TITLE_MAX = 120;
const FILE_FORMAT = "altsis-template";

/** 이미 있는 이름과 겹치지 않는 사본의 이름: 「기안 사본」, 「기안 사본 2」 */
export const copyTitle = (title: string, taken: readonly string[]): string => {
  const base = i18n.t("common:template.copy.title", { name: title });
  let name = base;
  for (let n = 2; taken.includes(name); n += 1) name = `${base} ${n}`;
  return name.slice(0, TITLE_MAX);
};

/** 본문에 적힌 이름의 자리는 종류마다 다르다 */
const NAME_KEY: Partial<Record<TTemplateKind, string>> = { board: "name", pack: "pack" };
const nameKeyOf = (kind: TTemplateKind) => NAME_KEY[kind] ?? "title";
export const nameIn = (kind: TTemplateKind, payload: any): string => String(payload?.[nameKeyOf(kind)] ?? "").trim();
const named = (kind: TTemplateKind, payload: any, title: string) => ({ ...payload, [nameKeyOf(kind)]: title });

export const draftOf = ({ kind, locale, version, description = "", category, payload }: TTemplateDetail, title: string): TCopyDraft => ({
  kind,
  locale,
  version,
  title,
  description,
  category,
  payload: named(kind, JSON.parse(JSON.stringify(payload ?? {})), title),
});

/** 이름은 템플릿과 본문에 같이 적는다: 적용하면 그 이름으로 만들어진다 */
export const fileOf = ({ kind, locale, version, title, description, category, payload }: TCopyDraft): TTemplateFile => ({
  format: FILE_FORMAT,
  kind,
  locale,
  version,
  title,
  description,
  ...(category ? { category } : {}),
  payload: named(kind, { ...payload, ...("description" in (payload ?? {}) ? { description } : {}) }, title),
});

/** 보드와 양식 세트에 담긴 것 하나. kind가 없으면(기록 양식, 평가 항목) 빼기만 한다 */
export type TCopyPart = { list: "activities" | "posts" | "forms" | "formArchive" | "formEvaluation"; at: number; name: string; kind?: TTemplateKind };
export type TCopyGroup = { key: string; label: string; parts: TCopyPart[] };

const listIn = (payload: any, list: TCopyPart["list"]): any[] => (Array.isArray(payload?.[list]) ? payload[list] : []);
const partsOf = (payload: any, list: TCopyPart["list"], kindOf: (one: any) => TTemplateKind | undefined, keep: (one: any) => boolean = () => true): TCopyPart[] =>
  listIn(payload, list).flatMap((one, at) => (keep(one) ? [{ list, at, name: String(one?.title ?? one?.label ?? ""), kind: kindOf(one) }] : []));

/** 담긴 것을 갈래마다. 낱개 템플릿이면 빈 목록이다 */
export const groupsOf = ({ kind, payload }: TCopyDraft): TCopyGroup[] => {
  if (kind === "board") {
    return [
      { key: "activities", label: i18n.t("common:template.board.activities"), parts: partsOf(payload, "activities", () => "boardActivity") },
      { key: "posts", label: i18n.t("common:template.board.posts"), parts: partsOf(payload, "posts", () => "boardPost") },
    ].filter(({ parts }) => parts.length > 0);
  }
  if (kind !== "pack") return [];
  const inPart: Record<TPackPart, () => TCopyPart[]> = {
    formArchive: () => partsOf(payload, "formArchive", () => undefined),
    formEvaluation: () => partsOf(payload, "formEvaluation", () => undefined),
    timetable: () => partsOf(payload, "forms", () => "timetable", (one) => one.type === "timetable"),
    syllabus: () => partsOf(payload, "forms", () => "syllabus", (one) => one.type === "syllabus"),
    print: () => partsOf(payload, "forms", () => "print", (one) => one.type === "print"),
  };
  return packGroups(payload).map(({ part }) => ({ key: part, label: i18n.t(`common:template.pack.part.${part}`), parts: inPart[part]() }));
};

export const partIn = (draft: TCopyDraft, { list, at }: TCopyPart) => listIn(draft.payload, list)[at];

/** 담긴 것 하나를 바꾸거나(next) 뺀다(null) */
export const withPart = (draft: TCopyDraft, { list, at }: TCopyPart, next: any | null): TCopyDraft => ({
  ...draft,
  payload: { ...draft.payload, [list]: listIn(draft.payload, list).flatMap((one, i) => (i !== at ? [one] : next === null ? [] : [next])) },
});
