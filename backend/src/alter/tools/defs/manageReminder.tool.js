/**
 * 이미 있는 본인 리마인더를 고치기(시각·내용·메모), 완료 표시, 지우기. 확인 카드를 누른 뒤에만 저장한다(#1223 #1224).
 *
 * 전에는 리마인더 도구가 만들기(create_reminder)뿐이라, "알림 시각을 바꿔 줘"는 같은 제목의 새 리마인더 카드가 되고,
 * "두 건 지워 줘"에도 메모에 "삭제 요청"을 적은 새 리마인더 카드가 떴다. 지우지 못한 리마인더는 24시간 밖이면 화면에서도 안 보였다.
 * 저장은 화면 API와 같은 services/personalReminders.js로 한다. 본인 것만 다룬다.
 */

import crypto from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import {
  completePersonalReminder,
  deletePersonalReminder,
  findOwnReminder,
  listOpenReminders,
  updatePersonalReminder,
} from "../../../services/personalReminders.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { readReminder, sameInstant } from "../lib/savedRead.js";
import { DATE_RE, MEMO_MAX, seoulDateTime, seoulLabel, seoulParts, TIME_RE } from "../lib/wallTime.js";

const ACTIONS = ["update", "complete", "delete"];
const ID_RE = /^[a-f0-9]{24}$/i;
const MANY_MAX = 10;
const DONE_WORD = { update: "고쳤습니다", complete: "완료로 표시했습니다", delete: "지웠습니다" };

const input = z
  .object({
    action: z.enum(ACTIONS).describe("update 고치기, complete 완료, delete 지우기"),
    reminder: z.string().trim().min(1).max(100).describe("리마인더 id(get_my_todos reminders) 또는 이름 일부"),
    all: z.boolean().optional().describe("이름이 맞는 것이 여럿일 때 모두(사용자가 모두라고 했을 때만)"),
    date: z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다.").optional().describe("update: 새 날짜"),
    time: z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.").optional().describe("update: 새 시각"),
    title: z.string().trim().min(1).max(100).optional().describe("update: 새 내용"),
    memo: z.string().max(MEMO_MAX).optional().describe("update: 새 메모(빈 글자면 지움)"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").replace(/[「」'"]/g, "").toLowerCase();
const line = (row) => `「${row.title}」 ${seoulLabel(row.reminderTime)}`;
const pinOf = (rows) =>
  crypto
    .createHash("sha1")
    .update(rows.map((row) => `${idText(row)}|${row.title}|${new Date(row.reminderTime).getTime()}|${row.memo || ""}|${Boolean(row.completed)}`).sort().join("\n"))
    .digest("hex")
    .slice(0, 16);

const loadOpen = (ctx) => (ctx.deps?.listOpenReminders || listOpenReminders)(ctx.academyId, ctx.user);
const loadOne = (ctx, id) => (ctx.deps?.findOwnReminder || findOwnReminder)(ctx.academyId, ctx.user, id);

/** 이름이나 id로 끝내지 않은 본인 리마인더를 고른다. @returns {{ rows } | { error }} */
export const pickReminders = (open, data) => {
  const ask = String(data.reminder || "").trim();
  if (ID_RE.test(ask)) {
    const row = open.find((one) => idText(one) === ask.toLowerCase());
    return row ? { rows: [row] } : { error: "그 id의 끝내지 않은 리마인더가 없습니다. get_my_todos의 reminders에서 id를 확인하세요." };
  }
  const key = squash(ask);
  const exact = open.filter((one) => squash(one.title) === key);
  const rows = exact.length ? exact : open.filter((one) => squash(one.title).includes(key));
  if (!rows.length) {
    const have = open.slice(0, 5).map(line);
    return { error: `끝내지 않은 리마인더 가운데 ${quoteWith(ask, "이/가")} 들어간 것이 없습니다.${have.length ? ` 지금 있는 리마인더: ${have.join(", ")}.` : " 끝내지 않은 리마인더가 없습니다."}` };
  }
  if (rows.length === 1 || (data.all && data.action !== "update")) {
    return rows.length > MANY_MAX ? { error: `맞는 리마인더가 ${rows.length}개라 한 번에 ${MANY_MAX}개까지만 다룹니다. 더 좁혀 주세요.` } : { rows };
  }
  const list = rows.slice(0, MANY_MAX).map((row) => `${line(row)}(id ${idText(row)})`).join(", ");
  const how = data.action === "update" ? "고칠 것 하나의 id를 reminder에 넣어 다시 부르세요" : "하나면 그 id를, 사용자가 모두라고 했으면 all: true로 다시 부르세요";
  return { error: `이름이 맞는 리마인더가 ${rows.length}개입니다: ${list}. 어느 것인지 사용자 말로 정해지지 않으면 물으세요. ${how}.` };
};

/** update의 새 값. 바뀌는 것이 없거나 지난 시각이면 { error }. */
export const updatePatch = (row, data, now = new Date()) => {
  const was = seoulParts(row.reminderTime);
  const patch = {};
  if (data.date || data.time) {
    const at = seoulDateTime(data.date || was.date, data.time || was.time);
    if (!at) return { error: "없는 날짜입니다." };
    if (at.getTime() <= now.getTime()) return { error: "이미 지난 시각으로는 옮길 수 없습니다." };
    if (!sameInstant(at, row.reminderTime)) patch.reminderTime = at;
  }
  if (data.title && data.title !== row.title) patch.title = data.title;
  if (data.memo !== undefined && data.memo.trim() !== String(row.memo || "")) patch.memo = data.memo.trim();
  if (!Object.keys(patch).length) return { error: "바꿀 값이 없습니다. date·time·title·memo 가운데 바뀌는 것을 넣으세요." };
  return { patch };
};

const updateFields = (row, patch) => [
  { label: "구분", value: "리마인더 고치기(새로 만들지 않음)" },
  { label: "내용", value: patch.title ? `${row.title} → ${patch.title}` : row.title },
  { label: "알림 시각", value: patch.reminderTime ? `${seoulLabel(row.reminderTime)} → ${seoulLabel(patch.reminderTime)}` : seoulLabel(row.reminderTime) },
  ...(patch.memo !== undefined ? [{ label: "메모", value: `${row.memo || "(없음)"} → ${patch.memo || "(지움)"}` }] : []),
];

const plan = async (ctx, data) => {
  const picked = pickReminders(await loadOpen(ctx), data);
  if (picked.error) return picked;
  const { rows } = picked;
  if (data.action === "update") {
    const next = updatePatch(rows[0], data, ctx.now ? new Date(ctx.now) : new Date());
    if (next.error) return next;
    const changes = [next.patch.reminderTime ? `알림 시각을 ${particle(seoulLabel(next.patch.reminderTime), "으로/로")}` : "", next.patch.title ? `내용을 ${quoteWith(next.patch.title, "으로/로")}` : "", next.patch.memo !== undefined ? "메모를" : ""].filter(Boolean);
    return {
      rows,
      patch: next.patch,
      summary: `리마인더 ${line(rows[0])}의 ${changes.join(", ")} 고칩니다. 새 리마인더를 만들지 않고 이 리마인더를 고칩니다.`,
      card: { fields: updateFields(rows[0], next.patch) },
    };
  }
  const what = rows.length === 1 ? `리마인더 ${line(rows[0])}` : `리마인더 ${rows.length}건(${rows.map(line).join(", ")})`;
  return {
    rows,
    summary: `${what}${particle(what, "을/를")}${data.action === "delete" ? " 지웁니다. 지운 리마인더는 되살릴 수 없습니다." : " 완료로 표시합니다. 알림이 더 오지 않습니다."}`,
    card: {
      ...(data.action === "delete" ? { danger: true } : {}),
      fields: [
        { label: "구분", value: data.action === "delete" ? "리마인더 지우기" : "리마인더 완료 표시" },
        ...rows.map((row, index) => ({ label: rows.length === 1 ? "리마인더" : `리마인더 ${index + 1}`, value: `${row.title} · ${seoulLabel(row.reminderTime)}` })),
      ],
      note: data.action === "delete" ? "지운 리마인더는 되살릴 수 없습니다." : "",
    },
  };
};

const manageReminder = defineTool({
  name: "manage_reminder",
  label: "리마인더 관리",
  description:
    "있는 내 리마인더 고치기·완료·지우기(새로 만들지 않음).",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "reminders",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    // 본인 리마인더만 다루므로 학생 모드에서도 쓴다.
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  promptHints: ["있던 리마인더는 manage_reminder."],
  include: (deps) => wantsBoardWork(deps, "schedule"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return {
      summary: result.summary,
      input: { ...data, reminder: result.rows.map(idText).join(","), all: result.rows.length > 1 },
      pin: pinOf(result.rows),
      card: result.card,
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const ids = String(data.reminder || "").split(",").filter((id) => ID_RE.test(id));
    const rows = (await Promise.all(ids.map((id) => loadOne(ctx, id)))).filter(Boolean);
    if (!ids.length || rows.length !== ids.length || rows.some((row) => row.completed)) {
      throw new AlterError("NOT_FOUND", 404, "카드의 리마인더가 지워졌거나 이미 완료됐습니다. 다시 요청해 주세요.");
    }
    if (pin && pinOf(rows) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 리마인더가 바뀌었습니다. 다시 요청해 주세요.");
    const one = { academyId: ctx.academyId, user: ctx.user };
    if (data.action === "update") {
      const next = updatePatch(rows[0], data, ctx.now ? new Date(ctx.now) : new Date());
      if (next.error) throw new AlterError("INVALID_INPUT", 400, next.error);
      const saved = await (ctx.deps?.updatePersonalReminder || updatePersonalReminder)({ ...one, id: ids[0], patch: next.patch });
      if (!saved) throw new AlterError("NOT_FOUND", 404, "리마인더를 찾지 못했습니다.");
      return {
        summary: `리마인더를 ${particle(line(saved), "으로/로")} ${DONE_WORD.update}`,
        refresh: "reminders",
        saved: { kind: "reminder", id: ids[0] },
        expect: { action: "update", ids, title: saved.title, at: saved.reminderTime },
      };
    }
    const run = data.action === "delete" ? ctx.deps?.deletePersonalReminder || deletePersonalReminder : ctx.deps?.completePersonalReminder || completePersonalReminder;
    for (const id of ids) await run({ ...one, id });
    const what = rows.length === 1 ? `리마인더 ${line(rows[0])}` : `리마인더 ${rows.length}건`;
    return { summary: `${what}${particle(what, "을/를")} ${DONE_WORD[data.action]}`, refresh: "reminders", expect: { action: data.action, ids } };
  },
  // 저장 뒤 다시 읽기(#879).
  async verify(ctx, _data, done) {
    const expect = done?.expect;
    if (!expect?.ids?.length) return null;
    const read = ctx.deps?.readReminder || readReminder;
    const rows = await Promise.all(expect.ids.map((id) => read(ctx.academyId, id)));
    if (expect.action === "delete") return rows.every((row) => !row) ? { ok: true } : { ok: false, note: "지운 리마인더가 아직 남아 있습니다." };
    if (rows.some((row) => !row)) return { ok: false, note: "리마인더를 다시 찾지 못했습니다." };
    if (expect.action === "complete") return rows.every((row) => row.completed) ? { ok: true } : { ok: false, note: "완료 표시가 남지 않았습니다." };
    const [row] = rows;
    return row.title === expect.title && sameInstant(row.reminderTime, expect.at) ? { ok: true } : { ok: false, note: "저장된 리마인더가 요청과 다릅니다." };
  },
});

export default manageReminder;
