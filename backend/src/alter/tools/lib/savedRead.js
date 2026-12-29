/**
 * 저장 뒤 다시 읽기(#879)에 쓰는 저장소 읽기. 쓰기 도구의 verify가 부른다.
 * 저장한 컨트롤러·서비스를 거치지 않고 저장소에서 바로 읽어, 저장이 실제로 남았는지 본다.
 */

import mongoose from "mongoose";
import { AlterMemory, AltForm, AltSheetRow, CalendarEvent, ChatMessage, Comment, Post, Reminder } from "../../../models/index.js";
import { gradingMode } from "./gradingPlan.js";

const byId = (model, academyId, id, fields) =>
  mongoose.isValidObjectId(String(id || "")) ? model(academyId).findById(String(id)).select(fields).lean() : null;

export const readCalendarEvent = (academyId, id) =>
  byId(CalendarEvent, academyId, id, "title description start end isAllDay user scope recurrence");

export const readReminder = (academyId, id) => byId(Reminder, academyId, id, "title reminderTime user completed");

export const readMemory = (academyId, id) => byId(AlterMemory, academyId, id, "content user kind");

export const readPost = (academyId, id) => byId(Post, academyId, id, "title board isDraft isPinned isActive");

export const readComment = (academyId, id) => byId(Comment, academyId, id, "content post isActive");

export const readChatMessage = (academyId, id) => byId(ChatMessage, academyId, id, "content sender isDeleted");

/** 지워지지 않고 남아 있는 글·댓글인가(지우기는 isActive를 끈다). */
export const isLive = (doc) => !!doc && doc.isActive !== false;

/** 보드 글 쓰기 도구의 다시 읽기: 글이 남아 있고 제목·공개 상태·보드가 바꾼 대로인지(done.expect). */
export const verifySavedPost = async (academyId, done, read = readPost) => {
  if (!done?.expect) return null;
  const post = await read(academyId, done?.saved?.id);
  if (!isLive(post)) return { ok: false, note: "저장한 글을 보드에서 찾지 못했습니다." };
  const { title, isDraft, board } = done.expect;
  if (title !== undefined && post.title !== title) return { ok: false, note: "저장된 글 제목이 요청과 다릅니다." };
  if (isDraft !== undefined && Boolean(post.isDraft) !== isDraft) return { ok: false, note: "글의 공개 상태가 요청과 다릅니다." };
  if (board !== undefined && String(post.board) !== board) return { ok: false, note: "글이 옮길 보드에 없습니다." };
  return { ok: true };
};

export const readSheetRow = (academyId, id) => byId(AltSheetRow, academyId, id, "data form isActive");

export const readForm = (academyId, id) => byId(AltForm, academyId, id, "title fields settings isActive isDraft");

/**
 * 활동 도구의 다시 읽기: 활동이 남아 있고 제목·문항 수·채점 방식이 저장한 대로인지(expect).
 * expect: { id, title?, fieldCount?, mode?, isDraft? }
 */
export const verifySavedForm = async (academyId, expect, read = readForm) => {
  if (!expect?.id) return null;
  const form = await read(academyId, expect.id);
  if (!isLive(form)) return { ok: false, note: "저장한 활동을 찾지 못했습니다." };
  if (expect.title !== undefined && form.title !== expect.title) return { ok: false, note: "저장된 활동 제목이 요청과 다릅니다." };
  if (expect.fieldCount !== undefined && (form.fields || []).length !== expect.fieldCount) {
    return { ok: false, note: "저장된 활동의 문항 수가 요청과 다릅니다." };
  }
  if (expect.mode !== undefined && gradingMode(form) !== expect.mode) return { ok: false, note: "활동의 채점 방식이 요청과 다릅니다." };
  if (expect.isDraft !== undefined && !!form.isDraft !== expect.isDraft) return { ok: false, note: "활동의 공개 상태가 요청과 다릅니다." };
  return { ok: true };
};

/** 두 시각이 같은지(밀리초). Date와 ISO 문자열을 함께 받는다. */
export const sameInstant = (a, b) => {
  const left = new Date(a).getTime();
  const right = new Date(b).getTime();
  return Number.isFinite(left) && left === right;
};
