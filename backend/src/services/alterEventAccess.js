/**
 * Re-check that the routine owner may still see an event.
 * Pending rows keep ids and a short title. Bodies are read here, truncated.
 *
 * 화면과 같은 규칙으로 판정한다. 보드 권한만 보면 양식마다 따로 정한 범위를 지나친다.
 *  - 게시된 양식: 그 양식이 목록에 보이는 사람 (isFormMember)
 *  - 제출 내용: 그 양식의 기록 전체를 볼 수 있는 사람 (canViewAllRows)
 *  - 승인 요청: 보드에서 역할이 있는 사람. 제목만 넘긴다.
 * 예약은 한 학교의 시즌에 묶이므로, 다른 학교의 보드와 학교 일정은 넘기지 않는다.
 */

import mongoose from "mongoose";
import {
  AltForm,
  AltSheetRow,
  Board,
  CalendarEvent,
  ChatMessage,
  ChatRoom,
  User,
} from "../models/index.js";
import { isSeasonScopedBoard } from "../utils/boardSeasonScope.js";
import { canViewAllRows, getAltBoardRole, isFormMember } from "./altForms.js";
import { truncateSummary } from "./alterScheduleTime.js";
import { getUserRoleInSeason } from "./boards.js";

const EXCERPT = 180;

/** 지웠다고 표시된 문서는 없는 것으로 본다. 화면도 같은 표시를 보고 감춘다. */
const gone = (doc) => !doc || doc.isActive === false || doc.isDeleted === true;

const inRoutineSchool = (routine, schoolRef) =>
  !!routine?.school && !!schoolRef && String(routine.school) === String(schoolRef);

/** 지워졌거나 예약이 속한 학교의 보드가 아니면 볼 수 없다. */
const outOfReach = (routine, board) => gone(board) || !inRoutineSchool(routine, board.school);

const safeId = (value) => {
  const text = String(value || "").trim();
  if (!mongoose.Types.ObjectId.isValid(text)) return "";
  try {
    return String(new mongoose.Types.ObjectId(text)) === text ? text : "";
  } catch {
    return "";
  }
};

const ownerOf = async (academyId, routine) => {
  if (routine.owner) return routine.owner;
  // schools 가 있어야 학교 관리자·학교 소속 판정이 화면과 같게 나온다.
  return User(academyId).findById(routine.user).select("_id userId userName auth schools").lean();
};

const boardOf = async (academyId, boardId) => {
  if (!boardId) return null;
  return Board(academyId).findById(boardId).lean();
};

const readRow = async (academyId, evt, readers) => {
  if (readers.row) return readers.row(evt);
  const id = safeId(evt.entityId);
  if (!id) return null;
  return AltSheetRow(academyId).findById(id).select("form board data isDraft isActive").lean();
};

const readForm = async (academyId, formId, readers) => {
  if (readers.form) return readers.form(formId);
  const id = safeId(formId);
  if (!id) return null;
  return AltForm(academyId).findById(id).lean();
};

const readBoard = async (academyId, boardId, readers) => {
  if (!boardId) return null;
  if (readers.board) return readers.board(boardId);
  return boardOf(academyId, boardId);
};

const readCalendar = async (academyId, evt, readers) => {
  if (readers.calendar) return readers.calendar(evt);
  const id = safeId(evt.entityId);
  if (!id) return null;
  return CalendarEvent(academyId).findById(id).select("title description scope school").lean();
};

const readMessage = async (academyId, evt, readers) => {
  if (readers.message) return readers.message(evt);
  const id = safeId(evt.entityId);
  if (!id) return null;
  return ChatMessage(academyId).findById(id).select("content room sender isDeleted").lean();
};

const readRoom = async (academyId, roomId, readers) => {
  if (readers.room) return readers.room(roomId);
  const id = safeId(roomId);
  if (!id) return null;
  return ChatRoom(academyId).findById(id).select("type participants isActive").lean();
};

/**
 * 제출 기록에서 나온 이벤트가 어느 양식·보드의 것인지. 예약의 보드·양식 필터 판정에만 쓴다.
 * 본문은 읽지 않는다. 볼 수 있는지는 accessToEvent 가 따로 판정한다.
 */
export const boardRefsOfEvent = async (academyId, evt, readers = {}) => {
  if (evt?.entityType !== "altSheetRow") return {};
  const id = safeId(evt.entityId);
  if (!id && !readers.rowRefs) return {};
  const row = readers.rowRefs
    ? await readers.rowRefs(evt)
    : await AltSheetRow(academyId).findById(id).select("form board").lean();
  if (!row) return {};
  return {
    formId: row.form ? String(row.form) : "",
    boardId: row.board ? String(row.board) : "",
  };
};

/** 화면이 쓰는 값: 보드의 학교(시즌 보드면 그 시즌)에서 맡은 역할. */
const readSchoolRole = async (academyId, board, owner, readers) => {
  if (readers.schoolRole) return readers.schoolRole(board, owner);
  return getUserRoleInSeason(
    academyId,
    board.schoolId,
    owner,
    isSeasonScopedBoard(board) ? board.season : null
  );
};

/**
 * readers is for tests. Production uses the academy models.
 * readers 는 읽어 오는 자료만 바꾼다. 볼 수 있는지는 항상 실제 규칙으로 판정한다.
 */
export const accessToEvent = async (academyId, routine, evt, readers = {}) => {
  const owner = readers.owner ? await readers.owner(routine) : await ownerOf(academyId, routine);
  if (!owner) return null;
  if (evt.type === "approval_requested" || evt.type === "form_submitted") {
    const row = await readRow(academyId, evt, readers);
    const formId = row?.form || evt.formId;
    const form = await readForm(academyId, formId, readers);
    const board = await readBoard(academyId, row?.board || form?.board || evt.boardId, readers);
    if (outOfReach(routine, board)) return null;
    const schoolRole = await readSchoolRole(academyId, board, owner, readers);
    if (evt.type === "approval_requested") {
      if (!getAltBoardRole(board, owner, schoolRole)) return null;
      return {
        excerpt: truncateSummary(evt.title || form?.title || "", EXCERPT),
        ...(gone(row) ? { unavailable: true } : {}),
      };
    }
    if (!canViewAllRows(form, board, owner, schoolRole)) return null;
    if (row?.isDraft) return null;
    if (gone(row)) {
      const label = evt.title || form?.title || "";
      if (!label) return null;
      return { excerpt: truncateSummary(label, EXCERPT), unavailable: true };
    }
    if (gone(form)) return null;
    const data = row?.data && typeof row.data === "object" ? row.data : {};
    const text = Object.values(data)
      .filter((value) => typeof value === "string")
      .join(" ");
    return { excerpt: truncateSummary(text || evt.title || form.title || "", EXCERPT) };
  }
  if (evt.type === "form_posted") {
    const form = await readForm(academyId, evt.formId || evt.entityId, readers);
    const board = await readBoard(academyId, form?.board || evt.boardId, readers);
    if (outOfReach(routine, board)) return null;
    const schoolRole = await readSchoolRole(academyId, board, owner, readers);
    // 비공개로 돌린 양식과, 비공개로 돌린 뒤 지운 양식은 작성자만 본다.
    if (form?.isDraft || form?.isActive === false) return null;
    if (!form) {
      // 지워진 양식은 양식별 범위를 확인할 길이 없다. 보드 구성원에게 제목만 남긴다.
      if (!getAltBoardRole(board, owner, schoolRole)) return null;
      return { excerpt: truncateSummary(evt.title || "", EXCERPT), unavailable: true };
    }
    if (!isFormMember(form, board, owner, schoolRole)) return null;
    return { excerpt: truncateSummary(form.title || evt.title || "", EXCERPT) };
  }
  if (evt.type === "calendar_created") {
    const event = await readCalendar(academyId, evt, readers);
    if (event?.scope === "personal" || evt.calendarScope === "personal") return null;
    if (!event) {
      if (evt.calendarScope !== "school") return null;
      return { excerpt: truncateSummary(evt.title || "", EXCERPT), unavailable: true };
    }
    if (!inRoutineSchool(routine, event.school)) return null;
    return {
      excerpt: truncateSummary(
        [event.title, event.description].filter(Boolean).join(" "),
        EXCERPT
      ),
    };
  }
  if (evt.type === "dm_received") {
    if (routine.event?.dmOptIn !== true) return null;
    const message = await readMessage(academyId, evt, readers);
    if (gone(message)) return null;
    const room = await readRoom(academyId, message.room, readers);
    if (gone(room) || room.type !== "direct") return null;
    const member = (room.participants || []).some(
      (person) => String(person.user) === String(owner._id)
    );
    if (!member) return null;
    return { excerpt: truncateSummary(message.content || "", EXCERPT) };
  }
  return null;
};

export const canQueueEvent = async (academyId, routine, evt, readers) => {
  if (evt.type === "calendar_created" && evt.calendarScope === "personal") return false;
  if (evt.type === "dm_received" && routine.event?.dmOptIn !== true) return false;
  const seen = await accessToEvent(academyId, routine, evt, readers);
  return !!seen;
};

export const filterVisibleEvents = async (events, canSee) => {
  const kept = [];
  for (const evt of events || []) {
    const seen = await canSee(evt);
    if (!seen) continue;
    const visible = {
      type: evt.type,
      entityType: evt.entityType,
      entityId: String(evt.entityId || ""),
      title: String(evt.title || ""),
      at: evt.at,
      excerpt: String(seen.excerpt || "").slice(0, EXCERPT),
    };
    if (evt.formId) visible.formId = String(evt.formId);
    if (evt.boardId) visible.boardId = String(evt.boardId);
    if (evt.formName) visible.formName = String(evt.formName);
    if (evt.boardName) visible.boardName = String(evt.boardName);
    if (evt.kind) visible.kind = String(evt.kind);
    if (seen.unavailable) visible.unavailable = true;
    kept.push(visible);
  }
  return kept;
};

export const loadVisibleTriggerEvents = async (academyId, doc) =>
  filterVisibleEvents(doc?.pending?.events || [], (evt) => accessToEvent(academyId, doc, evt));
