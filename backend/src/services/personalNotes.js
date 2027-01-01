/**
 * 메모지. 화면에서는 한 가지지만 저장하는 곳은 둘이다: 알림이 있으면 리마인더(Models.Reminder), 없으면 메모(Models.PersonalNote).
 * 알림을 켜고 끄면 한쪽에서 다른 쪽으로 옮긴다. 리마인더의 저장과 알림 큐는 personalReminders.js가 그대로 맡는다.
 * 본인 것만 다룬다(user가 다르면 없는 것과 같다).
 */
import mongoose from "mongoose";
import { PersonalNote } from "../models/index.js";
import { FIELD_INVALID } from "../messages/index.js";
import { readNoteFiles, toNoteFiles, trashNoteFiles } from "./noteFiles.js";
import { createPersonalReminder } from "./personalPlannerWrites.js";
import {
  completePersonalReminder,
  deletePersonalReminder,
  findOwnReminder,
  listDoneReminders,
  listOpenReminders,
  reopenPersonalReminder,
  updatePersonalReminder,
} from "./personalReminders.js";

export const NOTE_TEXT_MAX = 2000;
export const NOTE_KINDS = Object.freeze(["memo", "reminder"]);
const OPEN_LIMIT = 200;
const DONE_LIMIT = 100;
/** 울린 지 이만큼 지난 알림은 뒤로 보낸다. */
const STALE_MS = 24 * 60 * 60 * 1000;

/** 화면이 보낸 값이 틀렸다. */
export class NoteError extends Error {
  constructor(field) {
    super(FIELD_INVALID(field));
    this.name = "NoteError";
    this.status = 400;
  }
}

const idText = (value) => String(value?._id ?? value ?? "");

/** 리마인더의 제목과 메모를 한 글로. 첫 줄이 제목이다. 메모가 제목과 같은 것(Alter가 두 칸을 같게 채운 것)은 한 번만 적는다. */
export const textOfReminder = ({ title, memo }) => (memo && memo.trim() !== title.trim() ? `${title}\n${memo}` : title);
/** 한 글을 리마인더의 제목과 메모로. textOfReminder를 되돌린다. */
export const reminderOfText = (text) => {
  const at = text.indexOf("\n");
  return at < 0 ? { title: text, memo: "" } : { title: text.slice(0, at).trimEnd(), memo: text.slice(at + 1) };
};

const readText = (value) => {
  if (typeof value !== "string" || value.length > NOTE_TEXT_MAX) throw new NoteError("text");
  return value.replace(/\r\n?/g, "\n").trim();
};
const readTime = (value) => {
  const at = typeof value === "string" ? new Date(value) : null;
  if (!at || Number.isNaN(at.getTime())) throw new NoteError("at");
  return at;
};
const readFiles = async (ctx, ids, before) => {
  const files = await toNoteFiles(ctx, ids, before);
  if (!files) throw new NoteError("files");
  return files;
};

const rowOf = (kind, row) => ({
  id: idText(row),
  kind,
  text: kind === "reminder" ? textOfReminder(row) : row.text,
  at: kind === "reminder" ? new Date(row.reminderTime).toISOString() : null,
  completed: Boolean(row.completed),
  files: row.files || [],
});

/** 붙인 파일까지 채워 화면의 모양으로. */
const shown = async (ctx, rows) => {
  const files = await readNoteFiles(ctx, rows.flatMap((row) => row.files));
  return rows.map((row) => ({ ...row, files: row.files.map((file) => files.get(idText(file.item))).filter(Boolean) }));
};
const shownOne = async (ctx, kind, row) => (await shown(ctx, [rowOf(kind, row)]))[0];

/**
 * 끝내지 않은 것: 방금 울렸거나 앞으로 울릴 것이 차례대로 먼저, 그다음 메모가 새것부터.
 * 하루 넘게 지난 알림은 맨 뒤다: 오래 쌓인 것이 앞을 채우면 일정 패널에서 곧 울릴 것과 메모가 가려진다.
 */
export const listOpenNotes = async (ctx, { now = new Date() } = {}) => {
  const [reminders, notes] = await Promise.all([
    listOpenReminders(ctx.academyId, ctx.user),
    PersonalNote(ctx.academyId).find({ user: ctx.user._id, completed: false }).sort({ createdAt: -1, _id: -1 }).limit(OPEN_LIMIT).lean(),
  ]);
  const isStale = (row) => now.getTime() - new Date(row.reminderTime).getTime() > STALE_MS;
  const alarmed = (rows) => rows.map((row) => rowOf("reminder", row));
  return shown(ctx, [
    ...alarmed(reminders.filter((row) => !isStale(row))),
    ...notes.map((row) => rowOf("memo", row)),
    ...alarmed(reminders.filter(isStale).reverse()),
  ]);
};

/** 끝낸 것: 최근에 끝낸 것부터. */
export const listDoneNotes = async (ctx) => {
  const [reminders, notes] = await Promise.all([
    listDoneReminders(ctx.academyId, ctx.user),
    PersonalNote(ctx.academyId).find({ user: ctx.user._id, completed: true }).sort({ updatedAt: -1 }).limit(DONE_LIMIT).lean(),
  ]);
  const rows = [...reminders.map((row) => ["reminder", row]), ...notes.map((row) => ["memo", row])];
  rows.sort(([, a], [, b]) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
  return shown(ctx, rows.map(([kind, row]) => rowOf(kind, row)));
};

/** 리마인더에는 제목이 꼭 있다. 글 없이 파일만 붙였으면 첫 파일의 이름을 쓴다. */
const reminderText = async (ctx, text, files) => {
  if (text) return text;
  const [first] = [...(await readNoteFiles(ctx, files.slice(0, 1))).values()];
  if (!first) throw new NoteError("text");
  return first.name;
};

const createAs = async (ctx, { text, at, files }) => {
  if (!at) return ["memo", await PersonalNote(ctx.academyId).create({ user: ctx.user._id, text, files })];
  const named = reminderOfText(await reminderText(ctx, text, files));
  return ["reminder", await createPersonalReminder({ ...ctx, ...named, reminderTime: at, files })];
};

/** @param {{ text?: unknown, at?: unknown, files?: unknown }} input at이 없거나 null이면 알림 없는 메모 */
export const createNote = async (ctx, { text = "", at = null, files = [] }) => {
  const next = { text: readText(text), at: at === null ? null : readTime(at), files: await readFiles(ctx, files) };
  if (!next.text && !next.files.length) throw new NoteError("text");
  return shownOne(ctx, ...(await createAs(ctx, next)));
};

const findOwn = (ctx, kind, id) => {
  if (kind === "reminder") return findOwnReminder(ctx.academyId, ctx.user, id);
  if (!mongoose.isValidObjectId(id)) return null;
  return PersonalNote(ctx.academyId).findOne({ _id: id, user: ctx.user._id });
};

/** 종류가 그대로일 때의 고치기. 시각이 그대로면 넘기지 않는다: 넘기면 이미 울린 알림이 다시 울린다. */
const updateSame = async (ctx, kind, row, { text, at, files }) => {
  if (kind === "reminder") {
    const moved = at.getTime() !== new Date(row.reminderTime).getTime();
    const named = reminderOfText(await reminderText(ctx, text, files));
    return updatePersonalReminder({ ...ctx, id: row._id, patch: { ...named, files, ...(moved ? { reminderTime: at } : {}) } });
  }
  row.set({ text, files });
  return row.save();
};

/**
 * 고치기. 보내지 않은 칸은 그대로 두고, at이 null이면 알림을 끈다.
 * @returns {Promise<object|null>} 고친 메모지(종류가 바뀌면 id도 바뀐다). 없으면 null
 */
export const updateNote = async (ctx, kind, id, input) => {
  const row = await findOwn(ctx, kind, id);
  if (!row) return null;
  const before = (row.files || []).map(({ item, folder }) => ({ item, folder }));
  const now = rowOf(kind, row);
  const at = input.at === undefined ? now.at : input.at;
  const next = {
    text: input.text === undefined ? now.text : readText(input.text),
    at: at === null ? null : readTime(at),
    files: input.files === undefined ? before : await readFiles(ctx, input.files, before),
  };
  if (!next.text && !next.files.length) throw new NoteError("text");

  const kindNext = next.at ? "reminder" : "memo";
  let saved;
  if (kindNext === kind) saved = await updateSame(ctx, kind, row, next);
  else {
    // 새로 만든 뒤에 지운다. 그사이 끊기면 둘 다 보일 뿐 글이 사라지지 않는다.
    [, saved] = await createAs(ctx, next);
    if (kind === "reminder") await deletePersonalReminder({ ...ctx, id, keepFiles: true });
    else await row.deleteOne();
  }
  if (!saved) return null;
  const kept = new Set(next.files.map((file) => idText(file.item)));
  await trashNoteFiles(ctx, before.filter((file) => !kept.has(idText(file.item))));
  return shownOne(ctx, kindNext, saved);
};

/** 끝낸 것으로 두거나 되돌린다. @returns {Promise<boolean>} 없으면 false */
export const markNote = async (ctx, kind, id, completed) => {
  if (kind === "reminder") return Boolean(await (completed ? completePersonalReminder : reopenPersonalReminder)({ ...ctx, id }));
  const row = await findOwn(ctx, kind, id);
  if (!row) return false;
  row.completed = completed;
  await row.save();
  return true;
};

/** 지우기. 붙여 올린 파일은 드라이브 휴지통으로 간다. @returns {Promise<boolean>} 없으면 false */
export const deleteNote = async (ctx, kind, id) => {
  if (kind === "reminder") return deletePersonalReminder({ ...ctx, id });
  const row = await findOwn(ctx, kind, id);
  if (!row) return false;
  await row.deleteOne();
  await trashNoteFiles(ctx, row.files);
  return true;
};
