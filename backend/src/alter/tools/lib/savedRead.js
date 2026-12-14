/**
 * 저장 뒤 다시 읽기(#879)에 쓰는 저장소 읽기. 쓰기 도구의 verify가 부른다.
 * 저장한 컨트롤러·서비스를 거치지 않고 저장소에서 바로 읽어, 저장이 실제로 남았는지 본다.
 */

import mongoose from "mongoose";
import { AlterMemory, CalendarEvent, ChatMessage, Comment, Post, Reminder } from "../../../models/index.js";

const byId = (model, academyId, id, fields) =>
  mongoose.isValidObjectId(String(id || "")) ? model(academyId).findById(String(id)).select(fields).lean() : null;

export const readCalendarEvent = (academyId, id) =>
  byId(CalendarEvent, academyId, id, "title description start end isAllDay user scope recurrence");

export const readReminder = (academyId, id) => byId(Reminder, academyId, id, "title reminderTime user");

export const readMemory = (academyId, id) => byId(AlterMemory, academyId, id, "content user");

export const readPost = (academyId, id) => byId(Post, academyId, id, "title board isDraft isPinned isActive");

export const readComment = (academyId, id) => byId(Comment, academyId, id, "content post isActive");

export const readChatMessage = (academyId, id) => byId(ChatMessage, academyId, id, "content sender isDeleted");

/** 지워지지 않고 남아 있는 글·댓글인가(지우기는 isActive를 끈다). */
export const isLive = (doc) => !!doc && doc.isActive !== false;

/** 두 시각이 같은지(밀리초). Date와 ISO 문자열을 함께 받는다. */
export const sameInstant = (a, b) => {
  const left = new Date(a).getTime();
  const right = new Date(b).getTime();
  return Number.isFinite(left) && left === right;
};
