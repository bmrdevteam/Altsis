/**
 * 에이전트가 부르는 발표·시트·홈페이지 초안의 바탕. 그 화면이 열려 있지 않아도 새로 만들고, 화면은 고른 보드의 새 글에 채운다
 * (frontend/src/layout/navbar/alterUi/draftDestination.ts). 고치기는 열린 것을 읽어야 하므로 그 화면에서만 한다.
 */

import { quoteWith } from "../core/particle.js";

const SOURCES = Object.freeze({
  "deck-draft": { open: "deckOpen", name: "발표" },
  "sheet-draft": { open: "sheetOpen", name: "시트" },
  "site-draft": { open: "siteOpen", name: "홈페이지" },
});

/** 무엇으로 만드는가: 이번 말로 새로, 앞 대화의 내용으로 새로, 열린 것을 고침 */
export const DRAFT_BASES = Object.freeze(["new", "talk", "open"]);

const TALK_CHARS = 8000;

const notOpenText = (name) =>
  `고칠 ${name} 화면이 열려 있지 않아 아무것도 만들지 않았습니다. 이 대화에서 만들고 아직 글에 넣지 않은 초안을 바꾸는 말이면, request에 처음 요청과 바꿀 점을 함께 적고 basis를 talk로 해서 다시 부르세요. 저장된 글을 고치는 말이면 그 글의 고치기 화면을 연 뒤 다시 말해 달라고 답하세요.`;

const fieldText = (name) =>
  `지금 쓰는 양식 칸의 ${name} 초안은 에이전트가 만들지 않습니다. Alter의 스킬에서 ${quoteWith(name, "을/를")} 고른 뒤 다시 말해 달라고 답하세요.`;

/**
 * @param {{ skillId?: string, basis?: string }} input use_skill 입력
 * @param {object} page 화면 문맥. sourceField는 쓰던 양식 칸의 스킬(화면의 useOpenSourceSkill.ts)
 * @param {string} heard 앞 대화
 * @returns {null | { stop: string } | { page: object, note: string }} 이 셋의 초안이 아니면 null. note는 결과 뒤에 붙일 사실
 */
export const sourceDraftTurn = ({ skillId, basis } = {}, page, heard = "") => {
  const source = SOURCES[skillId];
  if (!source) return null;
  const here = page && typeof page === "object" ? page : {};
  const open = Boolean(here[source.open]);
  if (!open && here.sourceField === skillId) return { stop: fieldText(source.name) };
  if (!open && basis === "open") return { stop: notOpenText(source.name) };
  const talk = basis === "talk" ? String(heard || "").trim().slice(-TALK_CHARS) : "";
  return {
    page: talk ? { ...here, sourceText: [here.sourceText, `[앞 대화]\n${talk}`].filter(Boolean).join("\n\n") } : here,
    note: open ? "" : " 카드에서 보드를 고르면 그 보드의 새 글에 채워집니다. 저장은 사용자가 합니다.",
  };
};
