/**
 * 에이전트가 부르는 발표·시트·홈페이지 초안의 바탕. 그 화면이 열려 있지 않아도 새로 만들고, 화면은 고른 보드의 새 글에 채운다
 * (frontend/src/layout/navbar/alterUi/draftDestination.ts). 고치기는 열린 것을 읽어야 하므로 그 화면에서만 한다.
 */

import { quoteWith } from "../core/particle.js";

const names = (list) => (Array.isArray(list) ? list : []).map((one) => String(one?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean).slice(0, 20);

/** 시트 초안에 담긴 것: 쪽이 여럿이면 쪽 제목, 하나면 그 열, 견본 스타일이 아니면 처음 놓은 줄 */
const sheetHolds = (ops = []) => {
  const pages = ops.filter(({ op }) => op === "page").map(({ page }) => ({ title: page.title || page.name }));
  return pages.length > 1 ? pages : columnsIn(ops);
};
const columnsIn = (ops) =>
  ops.find(({ op }) => op === "page")?.page.columns.map(({ label }) => ({ title: label })) ?? ops.find(({ op }) => op === "set")?.rows?.[0]?.map((title) => ({ title }));
/** looks: 화면이 스타일을 말하지 않았을 때(다른 화면에서 만들어 새 글로 옮길 때)의 값. holds: 새 초안에 실제로 담긴 것의 이름(쪽 제목·머리 칸·구역 제목) */
const SOURCES = Object.freeze({
  "deck-draft": { open: "deckOpen", looks: { deckLook: "auto" }, name: "발표", holds: ({ pages }) => names(pages).map((name, at) => `${at + 1}쪽 ${name}`) },
  "sheet-draft": { open: "sheetOpen", looks: { sheetLook: "auto" }, name: "시트", holds: ({ ops }) => names(sheetHolds(ops)) },
  "site-draft": { open: "siteOpen", name: "홈페이지", holds: ({ site }) => names(site?.blocks) },
});

/** 무엇으로 만드는가: 이번 말로 새로, 앞 대화의 내용으로 새로, 열린 것을 고침 */
export const DRAFT_BASES = Object.freeze(["new", "talk", "open"]);

const TALK_CHARS = 8000;

const notOpenText = (name) =>
  `고칠 ${name} 화면이 열려 있지 않아 아무것도 만들지 않았습니다. 이 대화에서 만들고 아직 글에 넣지 않은 초안을 바꾸는 말이면, request에 처음 요청과 바꿀 점을 함께 적고 basis를 talk로 해서 다시 부르세요. 저장된 글을 고치는 말이면 그 글의 고치기 화면을 연 뒤 다시 말해 달라고 답하세요.`;

const fieldText = (name) =>
  `지금 쓰는 양식 칸의 ${name} 초안은 에이전트가 만들지 않습니다. Alter의 스킬에서 ${quoteWith(name, "을/를")} 고른 뒤 다시 말해 달라고 답하세요.`;

/**
 * 이번 말이 이름으로 부른 결과물과 그 스킬(턴 안내, agent/turnNotes/notes.js). 저가 모델이 「홈페이지 만들어 줘」를 두 번 다
 * 웹 앱 도구로 만들었다(2026-12-27 시험 서버): 웹 앱은 보드 글이 되지 않아 넣을 곳이 없다.
 */
export const sourceNote = (message) => {
  const said = Object.entries(SOURCES).filter(([, { name }]) => String(message || "").includes(name));
  if (!said.length) return "";
  const pairs = said.map(([id, { name }]) => `${name}=${id}`).join(", ");
  return `이번 말에 나온 결과물의 스킬(use_skill skillId): ${pairs}. 이것을 만들라는 말이면 다른 도구가 아니라 이 스킬로 만드세요. 다른 도구로 만든 것은 보드 글에 넣을 수 없습니다. 대본·원고처럼 글만 달라는 말이면 해당하지 않습니다.`;
};

/**
 * 한 말에 다른 결과물의 이름도 있을 때 스킬에 주는 제 몫. 스킬마다 요청 전체를 받아, 시트가 함께 부탁한 발표의 쪽까지 표로 만들었다
 * (2026-12-27 시험 서버). 그 이름이 만들 것인지 주제인지는 스킬의 모델이 가린다. 해당하지 않으면 ""
 */
export const ownShare = (skillId, message) => {
  const own = SOURCES[skillId];
  if (!own) return "";
  const others = Object.values(SOURCES).map(({ name }) => name).filter((name) => name !== own.name && String(message || "").includes(name));
  if (!others.length) return "";
  return `(지금 만들 것은 ${own.name}입니다. 이 말에 ${others.join("·")}도 만들라는 부탁이 있으면 그것은 따로 만듭니다. 그 몫은 여기에 담지 말고, 만들지 못했다고도 적지 마세요.)`;
};

/** 홈페이지라고 부른 것을 웹 앱 도구로 만들려 할 때 한 번 돌려보내는 말(tools/defs/makeWebApp.tool.js). 해당하지 않으면 "" */
export const siteNotApp = (message) =>
  String(message || "").includes(SOURCES["site-draft"].name)
    ? "웹 앱을 만들지 않았습니다. 사용자는 홈페이지를 말했습니다. 소개·안내를 읽는 홈페이지면 use_skill skillId site-draft를 부르세요(보드 글로 저장됩니다). 눌러서 쓰는 앱·게임을 말한 것이 분명하면 같은 인자로 make_web_app을 다시 부르세요."
    : "";

/** 새 초안에 담긴 것과 답 쓰는 법. 초안 본문은 모델에 가지 않아, 담긴 것을 주지 않으면 짜임을 지어 답했다. */
const madeNote = (source, draft) => {
  const held = source.holds(draft);
  return [
    held.length ? `초안에 실제로 담긴 것: ${held.join(", ")}.` : "",
    "카드에서 보드를 고르면 그 보드의 새 글에 채워지고, 저장은 사용자가 그 글에서 합니다.",
    "내용은 카드에 보이니 답에 짜임을 다시 적지 말고, 만든 것과 보드를 고르라는 말만 한두 문장으로 쓰세요. 보드는 이 카드에서만 고르니, 보드를 말해 달라거나 확인 카드를 만들겠다고 쓰지 마세요.",
  ].filter(Boolean).join(" ");
};

/**
 * 초안이 나온 뒤 use_skill 결과에 더할 것.
 * @param {ReturnType<typeof sourceDraftTurn>} turn
 * @param {{ text: string, draft?: object|null }} result
 * @param {{ alone?: boolean, language?: string|null }} said alone: 이번 말의 일이 이 초안뿐(모델이 적음), language: 이번 말의 언어
 * @returns {{ note: string, endWith?: string }} endWith: 모델을 다시 부르지 않고 턴을 끝낼 답(services/alterAgentProtocol.js)
 */
export const sourceDraftDone = (turn, { text, draft } = {}, { alone = false, language = null } = {}) => {
  if (!turn?.source || !draft) return { note: "" };
  const endWith = alone && language === "ko" ? [text, turn.open ? "" : "넣을 보드를 골라 주세요."].filter(Boolean).join(" ") : "";
  return { note: turn.open ? "" : ` ${madeNote(turn.source, draft)}`, ...(endWith && { endWith }) };
};

/**
 * @param {{ skillId?: string, basis?: string }} input use_skill 입력
 * @param {object} page 화면 문맥. sourceField는 쓰던 양식 칸의 스킬(화면의 useOpenSourceSkill.ts)
 * @param {string} heard 앞 대화
 * @returns {null | { stop: string } | { page: object, source: object, open: boolean }} 이 셋의 초안이 아니면 null
 */
export const sourceDraftTurn = ({ skillId, basis } = {}, page, heard = "") => {
  const source = SOURCES[skillId];
  if (!source) return null;
  const here = { ...source.looks, ...(page && typeof page === "object" ? page : {}) };
  const open = Boolean(here[source.open]);
  if (!open && here.sourceField === skillId) return { stop: fieldText(source.name) };
  if (!open && basis === "open") return { stop: notOpenText(source.name) };
  const talk = basis === "talk" ? String(heard || "").trim().slice(-TALK_CHARS) : "";
  return {
    page: talk ? { ...here, sourceText: [here.sourceText, `[앞 대화]\n${talk}`].filter(Boolean).join("\n\n") } : here,
    source,
    open,
  };
};
