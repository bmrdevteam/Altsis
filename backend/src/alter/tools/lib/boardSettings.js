/**
 * 보드 설정(보기·채팅·알림) 이름과 지금 값 비교. manage_board가 카드를 만들 때와 저장 뒤 다시 읽을 때(#879) 함께 쓴다.
 */

import { particle } from "../../core/particle.js";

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
