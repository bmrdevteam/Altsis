/**
 * 저장된 템플릿을 말로 찾고 읽는다(#2778). find_templates·use_template이 함께 쓴다.
 * 누구에게 무엇이 보이는지는 저장소(services/templates.js visibleTemplateFilter·canUseTemplateKind)만 정한다 — 여기서는 이름만 견준다.
 */

import { ADMIN_FORM_TYPES, BOARD, BOARD_ACTIVITY, BOARD_POST, GLOBAL_SCOPE, PACK, TEMPLATE_KINDS } from "../../../constants/templates.js";
import { canUseTemplateKind, findVisibleTemplate, listTemplates } from "../../../services/templates.js";
import { localeOfUser } from "../../../services/creatorLocale.js";
import { squashName } from "../../core/nameFilter.js";
import { say } from "../../core/say.js";
import { searchWords } from "../../core/searchTerms.js";
import { formListPath, pageLink, boardListPath } from "./screenPaths.js";

const ID_RE = /^[a-f0-9]{24}$/i;
const SIMILAR_MAX = 5;

const KIND_NAMES = Object.freeze({
  [BOARD_ACTIVITY]: "보드 활동",
  [BOARD_POST]: "보드 문서",
  [BOARD]: "보드",
  [PACK]: "양식 세트",
  timetable: "시간표 양식",
  syllabus: "강의계획서 양식",
  print: "출력 양식",
});
const SCOPE_NAMES = Object.freeze({ private: "나만", school: "아카데미", [GLOBAL_SCOPE]: "전체" });

export const kindName = (kind) => KIND_NAMES[kind] || String(kind);
/** Alter가 채우거나 적용할 수 있는 종류. 나머지는 찾아서 화면만 알려 준다. */
export const canFillKind = (kind) => kind === BOARD_POST || kind === BOARD_ACTIVITY;

/** 목록 한 줄(모델이 고르고 사용자에게 보일 만큼만). */
export const templateRow = (template) => ({
  id: String(template._id),
  title: template.title,
  kind: kindName(template.kind),
  scope: SCOPE_NAMES[template.scope] || template.scope,
  ...(template.description ? { description: String(template.description).slice(0, 160) } : {}),
});

/** 이 사람이 쓸 수 있는 템플릿. 우리 학원 것 먼저, 그다음 화면 언어와 같은 것(각각 새것부터). */
export const loadTemplates = async (ctx, { ours = false } = {}) => {
  const rows = await listTemplates(ctx.user, { kinds: TEMPLATE_KINDS.filter((kind) => canUseTemplateKind(ctx.user, kind)) });
  const locale = await localeOfUser(ctx.user);
  const rank = (row) => (row.scope === GLOBAL_SCOPE ? 2 : 0) + (row.locale === locale ? 0 : 1);
  return rows.filter((row) => !ours || row.scope !== GLOBAL_SCOPE).sort((a, b) => rank(a) - rank(b));
};

/** 말에서 「템플릿」을 뺀 찾을 이름. 종류를 가리키는 말이라 이름과 견주지 않는다. */
const nameAsked = (query) => String(query || "").replaceAll("템플릿", " ").trim();

/**
 * 이름·설명으로 고른다. 이름이 똑같은 것 → 이름이 서로 들어 있는 것 → 낱말이 모두 이름·설명에 있는 것 순서로, 처음 걸린 단계만 돌려준다.
 * 하나도 없으면 낱말이 일부라도 맞는 것을 similar로 준다(맞는 것으로 보지 않는다).
 */
export const matchTemplates = (rows, query) => {
  const asked = nameAsked(query);
  const want = squashName(asked);
  if (!want) return { hits: rows, similar: [] };
  const named = rows.map((row) => ({ row, title: squashName(row.title) })).filter((one) => one.title);
  const pick = (test) => named.filter(test).map((one) => one.row);
  const exact = pick((one) => one.title === want);
  if (exact.length) return { hits: exact, similar: [] };
  const inside = pick((one) => one.title.includes(want) || want.includes(one.title));
  if (inside.length) return { hits: inside, similar: [] };
  const words = searchWords(asked);
  const scored = rows
    .map((row) => {
      const text = squashName(`${row.title} ${row.description || ""}`);
      return { row, score: words.filter((word) => text.includes(word.full) || text.includes(word.short)).length };
    })
    .filter((one) => one.score > 0)
    .sort((a, b) => b.score - a.score);
  const all = scored.filter((one) => one.score === words.length);
  return { hits: all.map((one) => one.row), similar: all.length ? [] : scored.slice(0, SIMILAR_MAX).map((one) => one.row) };
};

/**
 * id나 이름으로 템플릿 하나를 정한다.
 * @returns {Promise<{ template?: object, hits: object[], similar: object[] }>} template은 본문까지 읽은 것(적용용, 학원 안 사람 정보 포함)
 */
export const resolveTemplate = async (ctx, wanted, options) => {
  const query = String(wanted || "").trim();
  const read = async (id) => {
    const template = await findVisibleTemplate(ctx.user, id);
    return template && canUseTemplateKind(ctx.user, template.kind) ? template : null;
  };
  if (ID_RE.test(query)) return { template: (await read(query)) || undefined, hits: [], similar: [] };
  const found = matchTemplates(await loadTemplates(ctx, options), query);
  return { ...found, ...(query && found.hits.length === 1 ? { template: (await read(found.hits[0]._id)) || undefined } : {}) };
};

/** Alter가 채우지 않는 종류를 쓰는 화면. */
export const templateScreen = (kind) =>
  kind === PACK || ADMIN_FORM_TYPES.includes(kind)
    ? { where: "관리자 양식 화면의 「템플릿」", link: pageLink(say("say.link.templateForms").text, formListPath()) }
    : { where: "보드 목록에서 보드를 만들 때 「템플릿」", link: pageLink(say("say.link.templateBoards").text, boardListPath()) };
