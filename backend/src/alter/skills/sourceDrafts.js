/**
 * 에이전트가 부르는 발표·시트·홈페이지 초안의 바탕. 그 화면이 열려 있지 않아도 새로 만들고, 화면은 고른 보드의 새 글에 채운다
 * (frontend/src/layout/navbar/alterUi/draftDestination.ts). 고치기는 열린 것을 읽어야 하므로 그 화면에서만 한다.
 */

import { quoteWith } from "../core/particle.js";
import { priorSourcesOf } from "../core/priorSources.js";

const names = (list) => (Array.isArray(list) ? list : []).map((one) => String(one?.title ?? "").replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean).slice(0, 20);

/** 시트 초안에 담긴 것: 쪽이 여럿이면 쪽 제목, 하나면 그 열, 견본 스타일이 아니면 처음 놓은 줄 */
const sheetHolds = (ops = []) => {
  const pages = ops.filter(({ op }) => op === "page").map(({ page }) => ({ title: page.title || page.name }));
  return pages.length > 1 ? pages : columnsIn(ops);
};
/** 맨 아래 줄의 이름. 넣은 줄을 알려 주지 않자 「반 평균 줄이 들어갔다는 확인이 없습니다」라고 답했다(2026-12-28 시험판 ch-24b). */
const totalsIn = (ops = []) =>
  ops.flatMap(({ page }) => {
    const rows = [page?.total, page?.total2].map((row) => row?.[0]).filter((name) => typeof name === "string");
    return rows.length ? [{ title: `맨 아래 ${rows.map((name) => `「${name}」`).join("·")} 줄` }] : [];
  });
const columnsIn = (ops) =>
  ops.find(({ op }) => op === "page")?.page.columns.map(({ label }) => ({ title: label })) ?? ops.find(({ op }) => op === "set")?.rows?.[0]?.map((title) => ({ title }));
/** looks: 화면이 스타일을 말하지 않았을 때(다른 화면에서 만들어 새 글로 옮길 때)의 값. holds: 새 초안에 실제로 담긴 것의 이름(쪽 제목·머리 칸·구역 제목) */
const SOURCES = Object.freeze({
  "deck-draft": { kind: "deck", open: "deckOpen", looks: { deckLook: "auto" }, name: "발표", holds: ({ pages }) => names(pages).map((name, at) => `${at + 1}쪽 ${name}`) },
  "sheet-draft": { kind: "sheet", open: "sheetOpen", looks: { sheetLook: "auto" }, name: "시트", holds: ({ ops }) => names([...(sheetHolds(ops) ?? []), ...totalsIn(ops)]) },
  "site-draft": { kind: "site", open: "siteOpen", name: "홈페이지", holds: ({ site }) => names(site?.blocks) },
});

/** 무엇으로 만드는가: 이번 말로 새로, 앞 대화의 내용으로 새로, 열린 것을 고침 */
export const DRAFT_BASES = Object.freeze(["new", "talk", "open"]);

const TALK_CHARS = 8000;
/** 앞 초안과 앞 대화를 함께 실을 때의 길이. 스킬의 자료 한도(12,000자)에 맞춘다 */
const TOGETHER_CHARS = 11500;
const PRIOR_CHARS = 8000;

/** 앞에서 만든 시트·홈페이지. 발표는 바꿀 쪽만 받는 길이 따로 있다(services/aiDrafts/skills/deck/revise.js). */
const priorText = ({ name }, prior) => {
  // 그림 번호는 뺀다. 찾을 낱말(find)을 그대로 옮기면 같은 그림이 다시 놓인다
  const body = JSON.stringify(prior.ops ?? prior.site, (key, value) => (key === "picture" ? undefined : value));
  if (body.length > PRIOR_CHARS) return "";
  return `[이 대화에서 앞서 만든 ${name} 「${prior.title || ""}」]\n${body}\n요청이 이 ${name}의 일부를 바꾸거나 더하라는 말이면, 말한 곳과 그 값으로 셈한 곳만 바꾸고 나머지 구성·항목·값·수식은 글자까지 그대로 두어 전체를 다시 적으세요. 빠뜨린 항목이 없어야 합니다. 다른 것을 새로 만들라는 말이면 이 내용은 쓰지 마세요.`;
};

const notOpenText = (name) =>
  `고칠 ${name} 화면이 열려 있지 않아 아무것도 만들지 않았습니다. 이 대화에서 만들고 아직 글에 넣지 않은 초안을 바꾸는 말이면, request에 처음 요청과 바꿀 점을 함께 적고 basis를 talk로 해서 다시 부르세요. 저장된 글을 고치는 말이면 그 글의 고치기 화면을 연 뒤 다시 말해 달라고 답하세요.`;

const fieldText = (name) =>
  `지금 쓰는 양식 칸의 ${name} 초안은 에이전트가 만들지 않습니다. Alter의 스킬에서 ${quoteWith(name, "을/를")} 고른 뒤 다시 말해 달라고 답하세요.`;

/**
 * 이번 말이 이름으로 부른 결과물과 그 스킬(턴 안내, agent/turnNotes/notes.js). 저가 모델이 「홈페이지 만들어 줘」를 두 번 다
 * 웹 앱 도구로 만들었다(2026-12-27 시험 서버): 웹 앱은 보드 글이 되지 않아 넣을 곳이 없다.
 */
export const sourceNote = (message, page) => {
  const made = priorNote(priorSourcesOf(page));
  return [namedNote(message), made].filter(Boolean).join("\n");
};
/** 초안 본문은 대화 기록에 없다. 있다는 것을 모르면 고칠 방법을 되묻거나 새로 만든다(2026-12-28 chain1 ch-17c). */
const priorNote = (prior) => {
  const made = Object.entries(SOURCES).filter(([, { kind }]) => prior[kind]);
  if (!made.length) return "";
  return `이 대화에서 만든 초안: ${made.map(([id, { kind, name }]) => `${name} 「${String(prior[kind].title || "").slice(0, 60)}」(${id})`).join(", ")}. 이것을 바꾸거나 더하거나 줄이는 말이면 방법을 되묻지 말고 그 스킬을 basis talk로 바로 부르세요. ${ONLY_IN_DRAFT} 앞 초안은 서버가 스킬에 넘기니 request에는 이번에 바꿀 점을 사용자 말 그대로 적으면 됩니다. 아직 없는 결과나 값은 빈칸으로 둔 자리를 만들게 하세요. 답에는 스킬이 알려 준 바뀐 곳을 적으세요.`;
};
/**
 * 계획 단계에 주는 같은 사실(runners/chat/planTurn.js). 계획은 턴 안내를 읽지 않아, 발표에 「학부모 설명회는 5월 10일 저녁 7시로 추가해」를
 * 캘린더 일정으로 나눠 되물었다(2026-12-29 재평가 N-5, 세 번 가운데 세 번).
 */
export const sourcePlanLine = (page) => {
  const prior = priorSourcesOf(page);
  const made = Object.entries(SOURCES).filter(([, { kind }]) => prior[kind]).map(([id, { name }]) => `${name}(use_skill ${id})`);
  if (!made.length) return "";
  return `이 대화에는 Alter가 만든 ${made.join("·")} 초안이 있습니다. ${ONLY_IN_DRAFT} 그런 말은 여러 개여도 use_skill 한 단계입니다.`;
};
const ONLY_IN_DRAFT = "날짜·시각·행사·내용을 바꾸거나 더하고 빼라는 말은 그 초안을 고치라는 말입니다. 캘린더·알림·보드에 넣으라고 따로 말했을 때만 그 일을 하세요.";
const namedNote = (message) => {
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

const OWN_WORDS = 4000;
/**
 * 스킬에 함께 줄 사용자의 말 그대로. 모델이 메모의 틀린 사실을 고쳐 넘기면 스킬은 다르게 쓴 줄을 몰라 알리지 못했다(2026-12-29 ch-17c).
 * 이미 들었거나 이 셋의 초안이 아니면 "".
 */
export const ownWords = (skillId, message, request) => {
  const said = String(message || "").trim().slice(0, OWN_WORDS);
  return !SOURCES[skillId] || !said || String(request).includes(said) ? "" : `[사용자가 보낸 말 그대로]\n${said}`;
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

/** 「남은 돈은 답에도 적어 줘」면 정한 문장으로 끝내지 않고 모델이 답을 쓴다. 지출 합계만 적고 끝났다(2026-12-29 ch-24d). */
const IN_ANSWER = "답에";
/**
 * 초안이 나온 뒤 use_skill 결과에 더할 것.
 * @param {ReturnType<typeof sourceDraftTurn>} turn
 * @param {{ text: string, draft?: object|null }} result
 * @param {{ alone?: boolean, language?: string|null }} said alone: 이번 말의 일이 이 초안뿐(모델이 적음), language: 이번 말의 언어, message: 이번 말
 * @returns {{ note: string, endWith?: string }} endWith: 모델을 다시 부르지 않고 턴을 끝낼 답(services/alterAgentProtocol.js)
 */
export const sourceDraftDone = (turn, { text, draft } = {}, { alone = false, language = null, message = "" } = {}) => {
  if (!turn?.source || !draft) return { note: "" };
  const endWith = alone && !String(message).includes(IN_ANSWER) && language === "ko" ? [text, turn.open ? "" : "넣을 보드를 골라 주세요."].filter(Boolean).join(text?.includes("\n") ? "\n\n" : " ") : "";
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
  const prior = open ? null : priorSourcesOf(page)[source.kind];
  if (!open && !prior && basis === "open") return { stop: notOpenText(source.name) };
  // 견본 스타일 시트의 수식은 스킬이 열 이름으로 되돌려 싣는다(services/aiDrafts/skills/sheet/named.js).
  const priorSheet = source.kind === "sheet" && prior?.ops?.some(({ op }) => op === "page") ? prior : null;
  const made = prior && source.kind !== "deck" && !priorSheet ? priorText(source, prior) : "";
  const room = Math.min(TALK_CHARS, TOGETHER_CHARS - (priorSheet ? PRIOR_CHARS : made.length));
  const talk = basis === "talk" || prior ? String(heard || "").trim().slice(-room) : "";
  const texts = [here.sourceText, made, talk && `[앞 대화]\n${talk}`].filter(Boolean);
  return {
    // 앞 초안을 고칠 때는 고른 형태의 짜임으로 다시 짜지 않는다
    page: { ...here, ...(prior && here.shape && { shape: "" }), ...(texts.length && { sourceText: texts.join("\n\n") }), ...(prior && source.kind === "deck" && { priorDeck: prior }), ...(priorSheet && { priorSheet }) },
    source,
    open,
  };
};
