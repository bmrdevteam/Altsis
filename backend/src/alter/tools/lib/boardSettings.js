/**
 * 보드 설정(보기·채팅·알림) 이름과 지금 값 비교. manage_board가 카드를 만들 때와 저장 뒤 다시 읽을 때(#879) 함께 쓴다.
 */

import { particle } from "../../core/particle.js";
import { say, sayField, sayWord } from "../../core/say.js";
import { ownWords } from "../../core/stepPlan.js";
import { afterSaveActions } from "../../routing/rules/afterSave.js";

export const VIEW_LABEL = { table: "표", blog: "글 목록" };

/** 보드 관리 화면의 알림 스위치(BoardManage.tsx NOTIF_LABELS)와 같은 이름. 입력 키 → 저장 키·이름. */
export const NOTIFY = [
  ["newPost", "newPost", "새 게시글 알림"],
  ["invitation", "boardInvitation", "보드 초대 알림"],
  ["approvalRequest", "altFormApprovalRequest", "승인·회람 알림"],
  ["approvalResult", "altFormApprovalResult", "승인 결과 알림"],
  ["deadlineCalendar", "formDeadlineCalendar", "양식 마감 일정 등록"],
];

export const mergedNotify = (board, notify = {}) =>
  Object.fromEntries(
    NOTIFY.map(([key, stored]) => [stored, typeof notify[key] === "boolean" ? notify[key] : board.notificationEvents?.[stored] === true])
  );

/** 말한 채팅·알림·보기의 지금 값 문장("보드 채팅은 이미 꺼져 있습니다"). */
export const currentSettings = (board, data) => {
  const out = [];
  const state = (label, on) => `${label}${particle(label, "은/는")} 이미 ${on ? "켜져" : "꺼져"} 있습니다`;
  if (typeof data.chat === "boolean") out.push(state("보드 채팅", board.chatEnabled !== false));
  for (const [key, stored, label] of NOTIFY) {
    if (typeof data.notify?.[key] === "boolean") out.push(state(label, board.notificationEvents?.[stored] === true));
  }
  if (data.view && data.view === board.contentViewMode) out.push(`보기 방식은 이미 ${VIEW_LABEL[data.view]}입니다`);
  if (data.name && data.name === board.name) out.push("이름이 이미 그 이름입니다");
  return out;
};

/** 채팅·알림 가운데 지금 값과 다른 것만. */
export const settingChanges = (board, data) => {
  const out = [];
  if (typeof data.chat === "boolean" && data.chat !== (board.chatEnabled !== false)) {
    out.push({ key: "chat", label: "보드 채팅", on: data.chat });
  }
  for (const [key, stored, label] of NOTIFY) {
    const want = data.notify?.[key];
    if (typeof want === "boolean" && want !== (board.notificationEvents?.[stored] === true)) {
      out.push({ key, stored, label, on: want });
    }
  }
  return out;
};

const idText = (value) => String(value?._id ?? value ?? "");

/** 저장 뒤 다시 읽은 보드가 요청대로인지(#879). expect.users는 넣거나 뺀 사람의 사용자 id. */
export const boardSaved = (board, data, expect = {}) => {
  if (data.action === "create" || data.action === "duplicate") return !expect.name || board.name === expect.name;
  if (data.action === "edit") {
    if (data.name && board.name !== data.name) return false;
    if (data.view && board.contentViewMode !== data.view) return false;
    if (data.description !== undefined && String(board.description || "") !== String(data.description)) return false;
    return settingChanges(board, data).length === 0;
  }
  const list = /Writers$/.test(data.action) ? board.writers : board.members;
  const have = new Set((list?.users || []).map((one) => idText(one.user)));
  const adding = /^add/.test(data.action);
  return (expect.users || []).every((user) => have.has(user) === adding);
};

/**
 * 보드 카드에 보일 줄: 누르면 저장되거나 지워지는 값을 모두 적는다(#1925 #1938). 전에는 만들기·고치기 카드가 요약 한 줄뿐이라
 * 저장되는 설명이 카드에 없었고, 지우기 카드에도 설명이 없어 답이 「설명: 정보 없음」이라 했다. 값이 없는 줄(undefined)은 뺀다.
 */
// 값이 시스템 글이면 say·sayWord 결과로 넘긴다(다른 언어 화면이 그 종류의 글로 그린다). 사용자 글(이름·설명)은 글자 그대로.
const row = (label, value) =>
  value === undefined || value === null ? null : value?.i18n || !String(value) ? sayField(label, value?.i18n ? value : say("say.value.emptied")) : { label, value: String(value) };
const viewWord = (view) => sayWord(`say.word.view.${view}`);
const boardCard = (rows) => ({ fields: rows.filter(Boolean) });

/** 만들 보드의 카드 줄. */
export const createCard = (data, season) =>
  boardCard([
    row("보드 이름", data.name),
    row("설명", data.description || undefined),
    row("기간", season ? say("say.value.thisSeasonOnly") : say("say.value.allSeasons")),
    row("보기", viewWord(data.view || "table")),
    row("볼 수 있는 사람", say("say.value.boardPrivate")),
  ]);

/** 고칠 보드의 카드 줄: 바뀌는 값만, 새 값 그대로. */
export const editCard = (board, data, toggles = []) =>
  boardCard([
    row("보드", board?.name),
    row("새 이름", data.name && data.name !== board?.name ? data.name : undefined),
    row("새 설명", data.description),
    row("보기", data.view && data.view !== board?.contentViewMode ? viewWord(data.view) : undefined),
    ...toggles.map((one) => row(one.label, sayWord(one.on ? "say.word.on" : "say.word.off"))),
  ]);

const letters = (value) => String(value ?? "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/**
 * 보드를 공개하라는 말에 보기·설명을 바꾸는 고치기(#1975). 보드에는 공개·비공개 스위치가 없어(볼 수 있는 사람은 구성원),
 * 모델이 「보드를 공개로 바꿔 줘」를 보기 방식 글 목록으로, 「댓글 달고 보드 공개」를 설명 덮어쓰기로 바꿨다.
 * 공개를 말한 턴에서는 사용자 말에 그 보기 이름이나 새 설명 글이 있을 때만 고친다. 막으면 { error }, 아니면 null.
 */
export const unaskedBoardEdit = (data, ctx) => {
  if (data?.action !== "edit") return null;
  const own = ownWords(ctx || {});
  if (!afterSaveActions(own).publish) return null;
  const said = letters(own);
  const view = data.view && !said.includes(letters(VIEW_LABEL[data.view]));
  const text = data.description && !said.includes(letters(data.description));
  if (!view && !text) return null;
  return {
    error: `보드에는 공개·비공개 스위치가 없습니다. 볼 수 있는 사람은 구성원으로 정합니다(addMembers: 사람·수업·학년). 사용자가 ${view ? "보기 방식을" : "설명을"} 바꾸라고 하지 않았으니 이 고치기는 하지 말고, 보드를 공개하려면 누구를 구성원으로 넣을지 사용자에게 물으세요.`,
  };
};

/**
 * 만들 보드 이름을 board(다룰 보드) 칸에 적은 create를 name으로 읽는다(#1927 12-19 측정: 「만들 보드 이름이 필요합니다」로
 * 돌아가 다시 부를 때 남은 단계가 빠졌다). create에는 다룰 보드가 없으니 그 이름이 만들 이름이다.
 */
export const createNamed = (data) =>
  data?.action === "create" && !data.name && data.board ? { ...data, name: data.board.slice(0, 60), board: undefined } : data;

/** 없는 보드를 고치려 할 때의 고정 안내(agent/toolGuide.js). 계획이 「만들고」를 고치기로 적으면 다른 보드를 고르라고 되물었다(rg-steps-board-three). */
export const MAKE_IT =
  "사용자가 그 이름의 보드를 「만들고」·「만들어」라고 했으면 새 보드입니다. 계획에 고치기로 적혀 있어도 보드를 고르게 하지 말고 manage_board를 action create로 지금 다시 부르세요(name과 말한 설명을 함께).";
