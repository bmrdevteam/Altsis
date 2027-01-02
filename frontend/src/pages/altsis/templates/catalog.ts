/** 소개 페이지의 「템플릿」이 읽는 자료. 서버가 저장소의 기본 템플릿만 준다(backend services/templateCatalog.js) */
import axios from "axios";
import { examplesOf } from "components/samples/examples/examples";
import { scenesOf, TScene } from "components/template/page/scenes";
import { TTemplate } from "types/template";

export type TCatalogTemplate = Required<Pick<TTemplate, "kind" | "title" | "description" | "locale">> & {
  key: string;
  /** 이 서버에 들어 있는 템플릿의 번호. 소유자가 아직 넣지 않았으면 없다 */
  _id?: string;
  payload: any;
  /** 보드에 담긴 활동 */
  inside?: string[];
};
/** 갈래. 서버의 CATALOG_CHAPTERS와 같다 */
export type TChapterKey = "class" | "family" | "worksheet" | "lesson" | "office" | "safety" | "admission" | "record";
export type TChapter = { key: TChapterKey; boards: string[]; items: string[] };
export type TCatalog = { chapters: TChapter[]; templates: TCatalogTemplate[] };

export const readCatalog = async (locale: string): Promise<TCatalog> =>
  (await axios.get<TCatalog>(`${process.env.REACT_APP_SERVER_URL}/api/templates/catalog`, { params: { locale } })).data;

/** 이름과 설명으로 찾고, 비는 갈래는 뺀다 */
export const findChapters = ({ chapters, templates }: TCatalog, chapter: TChapterKey | "", query: string): TChapter[] => {
  const word = query.toLowerCase();
  const hit = new Set(templates.filter(({ title, description }) => `${title} ${description}`.toLowerCase().includes(word)).map(({ key }) => key));
  const keep = (keys: string[]) => keys.filter((key) => hit.has(key));
  return chapters
    .filter(({ key }) => !chapter || key === chapter)
    .map(({ key, boards, items }) => ({ key, boards: keep(boards), items: keep(items) }))
    .filter(({ boards, items }) => boards.length + items.length > 0);
};

/** 칸 이름이나 담긴 것만 늘어놓은 자리. 완성된 모습이 아니라 뺀다 */
const LISTS = ["rows", "contents"];
/** 인쇄하는 양식이 먼저 보인다 */
const isPrint = ({ key }: TScene, payload: any) => Number(payload?.forms?.[Number(key.split(":")[1])]?.type === "print");

/** 카탈로그에서 보는 자리. 맨 앞의 것이 표지가 된다 */
export const catalogScenes = (template: TCatalogTemplate): TScene[] => {
  const { kind, payload, locale } = template;
  const scenes = scenesOf(template, examplesOf(locale).school).filter(({ key }) => !LISTS.includes(key));
  if (kind === "board" || kind === "boardPost") return scenes.slice(0, 1);
  return kind === "pack" ? scenes.sort((a, b) => isPrint(b, payload) - isPrint(a, payload)) : scenes;
};
