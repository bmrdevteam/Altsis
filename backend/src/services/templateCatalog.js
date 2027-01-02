/**
 * 소개 페이지의 「템플릿」(카탈로그). 저장소의 기본 템플릿을 갈래로 나누어 본문과 함께 준다.
 * 로그인 없이 보이므로 저장소에 든 것만 담는다: 학교가 만들거나 고친 템플릿은 「전체」에 있어도 나가지 않는다.
 * 「전체」에서는 같은 이름의 템플릿이 들어 있는지(그 번호)만 본다 — 「사용하기」가 그 템플릿을 연다.
 */
import { CATALOG_CHAPTERS } from "../constants/templateCatalog.js";
import { GLOBAL_SCOPE } from "../constants/templates.js";
import { Template } from "../models/index.js";
import { readSeed } from "./templateDefaults.js";
import { templateKey } from "./templatePrint.js";
import { loadTemplateSeeds } from "./templateSeeds.js";

const activityTitles = (board) => (board.payload?.activities || []).map(({ title }) => title);

/** 보드에 담긴 활동의 템플릿 이름들. 보드에 담긴 차례를 지킨다 */
const insideOf = (board, seeds) =>
  activityTitles(board)
    .map((title) => seeds.find((one) => one.kind === "boardActivity" && one.title === title)?.key)
    .filter(Boolean);

/**
 * @param {{ key: string, kind: string, title: string, payload: object }[]} seeds 한 언어의 기본 템플릿
 * @returns {{ key: string, boards: string[], items: string[] }[]} 비어 있는 갈래는 뺀다. 문서가 나오는 활동이 먼저다
 */
export const catalogChapters = (seeds) => {
  const byKey = new Map(seeds.map((seed) => [seed.key, seed]));
  const boards = seeds.filter(({ kind }) => kind === "board").map((board) => ({ key: board.key, inside: insideOf(board, seeds) }));
  /** 그 활동이 든 보드 가운데 담긴 것이 가장 적은 보드: 가장 좁게 맞는 자리다 */
  const homeOf = (key) => boards.filter(({ inside }) => inside.includes(key)).sort((a, b) => a.inside.length - b.inside.length)[0]?.key;
  const hasPaper = (key) => Number(Boolean(byKey.get(key)?.payload?.output));
  return CATALOG_CHAPTERS.map((chapter) => {
    const mine = boards.filter(({ key }) => chapter.boards.includes(key)).sort((a, b) => chapter.boards.indexOf(a.key) - chapter.boards.indexOf(b.key));
    const activities = mine.flatMap((board) => board.inside.filter((key) => homeOf(key) === board.key));
    return {
      key: chapter.key,
      boards: mine.map(({ key }) => key),
      items: [...activities, ...chapter.items.filter((key) => byKey.has(key))].sort((a, b) => hasPaper(b) - hasPaper(a)),
    };
  }).filter(({ boards: shelf, items }) => shelf.length + items.length > 0);
};

const readCatalog = async (locale) => {
  const read = (await loadTemplateSeeds()).map(readSeed).filter((seed) => !seed.failed && seed.locale === locale);
  const seeds = read.map(({ name, kind, title, description, category, payload }) => ({ key: name.replace(/\.json$/, ""), kind, title, description, category, locale, payload }));
  return {
    chapters: catalogChapters(seeds),
    templates: seeds.map((seed) => (seed.kind === "board" ? { ...seed, inside: insideOf(seed, seeds) } : seed)),
  };
};

/** 저장소의 파일은 서버가 도는 동안 바뀌지 않는다. 언어마다 한 번만 읽는다(읽다 실패하면 다음에 다시 읽는다) */
const kept = new Map();
const catalogIn = (locale) => {
  if (!kept.has(locale)) {
    const reading = readCatalog(locale);
    reading.catch(() => kept.delete(locale));
    kept.set(locale, reading);
  }
  return kept.get(locale);
};

/** @param {string} locale @returns {Promise<{ chapters: object[], templates: object[] }>} 「전체」에 든 것에는 _id가 붙는다 */
export const templateCatalog = async (locale) => {
  const { chapters, templates } = await catalogIn(locale);
  const stored = await Template.find({ scope: GLOBAL_SCOPE, title: { $in: templates.map(({ title }) => title) } })
    .select("kind locale title")
    .lean();
  const idOf = new Map(stored.map((one) => [templateKey(one), String(one._id)]));
  return { chapters, templates: templates.map((one) => ({ ...one, _id: idOf.get(templateKey(one)) })) };
};
