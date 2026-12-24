/**
 * 이미 있는 본인 리마인더를 고치기(시각·내용·메모), 완료 표시, 완료 되돌리기, 지우기. 확인 카드를 누른 뒤에만 저장한다(#1223 #1224).
 * 완료한 리마인더는 되돌리기·지우기만 다룬다(13라운드: 완료 뒤 찾지도 지우지도 못해 시험 리마인더가 남았다).
 *
 * 전에는 리마인더 도구가 만들기(create_reminder)뿐이라, "알림 시각을 바꿔 줘"는 같은 제목의 새 리마인더 카드가 되고,
 * "두 건 지워 줘"에도 메모에 "삭제 요청"을 적은 새 리마인더 카드가 떴다. 지우지 못한 리마인더는 24시간 밖이면 화면에서도 안 보였다.
 * 저장은 화면 API와 같은 services/personalReminders.js로 한다. 본인 것만 다룬다.
 */

import crypto from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { quotedNames } from "../../core/quotedName.js";
import {
  completePersonalReminder,
  deletePersonalReminder,
  findOwnReminder,
  listDoneReminders,
  listOpenReminders,
  reopenPersonalReminder,
  updatePersonalReminder,
} from "../../../services/personalReminders.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { readReminder, sameInstant } from "../lib/savedRead.js";
import { DATE_RE, MEMO_MAX, seoulDateTime, seoulLabel, seoulParts, TIME_RE } from "../lib/wallTime.js";
import { saidField, say, sayDone, sayField, sayValueAs } from "../../core/say.js";

const ACTIONS = ["update", "complete", "reopen", "delete"];
const ID_RE = /^[a-f0-9]{24}$/i;
const MANY_MAX = 10;
const DONE_WORD = { update: "고쳤습니다", complete: "완료로 표시했습니다", reopen: "완료를 되돌렸습니다", delete: "지웠습니다" };
// 어느 리마인더에서 고르나: 고치기·완료는 끝내지 않은 것, 되돌리기는 완료한 것, 지우기는 둘 다.
const POOL = { update: ["open"], complete: ["open"], reopen: ["done"], delete: ["open", "done"] };
const POOL_WORD = { update: "끝내지 않은", complete: "끝내지 않은", reopen: "완료한", delete: "" };

const input = z
  .object({
    action: z.enum(ACTIONS).describe("update 고치기, complete 완료, reopen 완료 되돌리기, delete 지우기"),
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
const afterTo = (word) => `${word}${particle(word, "으로/로")}`;
const line = (row, at) => `「${row.title}」 ${seoulLabel(row.reminderTime, at)}${row.completed ? "(완료)" : ""}`;
const pinOf = (rows) =>
  crypto
    .createHash("sha1")
    .update(rows.map((row) => `${idText(row)}|${row.title}|${new Date(row.reminderTime).getTime()}|${row.memo || ""}|${Boolean(row.completed)}`).sort().join("\n"))
    .digest("hex")
    .slice(0, 16);

const loadOpen = (ctx) => (ctx.deps?.listOpenReminders || listOpenReminders)(ctx.academyId, ctx.user);
const loadDone = (ctx) => (ctx.deps?.listDoneReminders || listDoneReminders)(ctx.academyId, ctx.user);
const loadPool = async (ctx, action) => {
  const kinds = POOL[action] || POOL.update;
  const [open, done] = await Promise.all([kinds.includes("open") ? loadOpen(ctx) : [], kinds.includes("done") ? loadDone(ctx) : []]);
  return [...open, ...done];
};
const loadOne = (ctx, id) => (ctx.deps?.findOwnReminder || findOwnReminder)(ctx.academyId, ctx.user, id);

/** 이름이나 id로 끝내지 않은 본인 리마인더를 고른다. @returns {{ rows } | { error }} */
export const pickReminders = (open, data, at) => {
  const ask = String(data.reminder || "").trim();
  const kind = POOL_WORD[data.action] ?? "끝내지 않은";
  const kindAnd = kind ? `${kind} ` : "";
  if (ID_RE.test(ask)) {
    const row = open.find((one) => idText(one) === ask.toLowerCase());
    return row ? { rows: [row] } : { error: `그 id의 ${kindAnd}리마인더가 없습니다. get_my_todos의 reminders에서 id를 확인하세요.` };
  }
  const key = squash(ask);
  const exact = open.filter((one) => squash(one.title) === key);
  const rows = exact.length ? exact : open.filter((one) => squash(one.title).includes(key));
  if (!rows.length) {
    const have = open.slice(0, 5).map(line);
    return { error: `${kindAnd}리마인더 가운데 ${quoteWith(ask, "이/가")} 들어간 것이 없습니다.${have.length ? ` 지금 있는 리마인더: ${have.join(", ")}.` : ` ${kindAnd}리마인더가 없습니다.`}` };
  }
  if (rows.length === 1 || (data.all && data.action !== "update")) {
    return rows.length > MANY_MAX ? { error: `맞는 리마인더가 ${rows.length}개라 한 번에 ${MANY_MAX}개까지만 다룹니다. 더 좁혀 주세요.` } : { rows };
  }
  const list = rows.slice(0, MANY_MAX).map((row) => `${line(row, at)}(id ${idText(row)})`).join(", ");
  const how = data.action === "update" ? "고칠 것 하나의 id를 reminder에 넣어 다시 부르세요" : "하나면 그 id를, 사용자가 모두라고 했으면 all: true로 다시 부르세요";
  return { error: `이름이 맞는 리마인더가 ${rows.length}개입니다: ${list}. 어느 것인지 사용자 말로 정해지지 않으면 물으세요. ${how}.` };
};

/** update의 새 값. 바뀌는 것이 없거나 지난 시각이면 { error }. */
export const updatePatch = (row, data, now = new Date(), zone = undefined) => {
  const was = seoulParts(row.reminderTime, zone);
  const patch = {};
  if (data.date || data.time) {
    const at = seoulDateTime(data.date || was.date, data.time || was.time, zone);
    if (!at) return { error: "없는 날짜입니다." };
    if (at.getTime() <= now.getTime()) return { error: "이미 지난 시각으로는 옮길 수 없습니다." };
    if (!sameInstant(at, row.reminderTime)) patch.reminderTime = at;
  }
  if (data.title && data.title !== row.title) patch.title = data.title;
  if (data.memo !== undefined && data.memo.trim() !== String(row.memo || "")) patch.memo = data.memo.trim();
  if (!Object.keys(patch).length) return { error: "바꿀 값이 없습니다. date·time·title·memo 가운데 바뀌는 것을 넣으세요." };
  return { patch };
};

const isoOf = (value) => new Date(value).toJSON() || "";
const updateFields = (row, patch, at) => [
  sayField("구분", say("say.value.reminderEdit")),
  { label: "내용", value: patch.title ? `${row.title} → ${patch.title}` : row.title },
  sayField("알림 시각", patch.reminderTime ? sayValueAs(`${seoulLabel(row.reminderTime, at)} → ${seoulLabel(patch.reminderTime, at)}`, "say.value.atChange", { at: isoOf(row.reminderTime), to: isoOf(patch.reminderTime) }) : sayValueAs(seoulLabel(row.reminderTime, at), "say.value.at", { at: isoOf(row.reminderTime) })),
  ...(patch.memo !== undefined ? [{ label: "메모", value: `${row.memo || "(없음)"} → ${patch.memo || "(지움)"}` }] : []),
];

const WILL_WORD = {
  delete: " 지웁니다. 지운 리마인더는 되살릴 수 없습니다.",
  complete: " 완료로 표시합니다. 알림이 더 오지 않습니다.",
  reopen: " 끝내지 않은 것으로 되돌립니다. 알림 시각이 아직 오지 않았으면 그때 다시 알립니다.",
};
const KIND_LABEL = { delete: "리마인더 지우기", complete: "리마인더 완료 표시", reopen: "리마인더 완료 되돌리기" };

const PREREAD_ROWS = 5;

/**
 * 턴 앞 미리 읽기: 요청에 따옴표 이름이 있을 때만 본인 리마인더(끝내지 않은 것·완료한 것)와 코드로 견준다.
 * admin-tools r2(2026-12-17): 「'[측정] 없는 알림' 시간을 바꿔 줘」가 get_my_todos → manage_reminder 거절 → 답(4.37 Alt)이었다.
 * 고를 때와 같은 견줌(pickReminders: 같은 이름이나 이름 일부)으로, 맞는 것은 id를 주고 없는 것은 없다고 알린다.
 * 일정 갈래 턴의 따옴표 이름은 일정 이름일 수도 있어, 리마인더 이야기일 때만 따르라고 적는다.
 */
export const reminderPreread = async (ctx, message) => {
  const names = quotedNames(message);
  if (!names.length) return "";
  const [open, done] = await Promise.all([loadOpen(ctx), loadDone(ctx)]);
  const all = [...open, ...done];
  const found = [];
  const missing = [];
  for (const name of names) {
    const key = squash(name);
    if (!key) continue;
    const rows = all.filter((one) => squash(one.title) === key || squash(one.title).includes(key));
    if (rows.length) found.push(...rows.slice(0, PREREAD_ROWS).map((row) => `${line(row, ctx)}(id ${idText(row)})`));
    else missing.push(name);
  }
  if (!found.length && !missing.length) return "";
  const have = open.slice(0, PREREAD_ROWS).map(line);
  return [
    "[내 리마인더 대조(코드가 턴 앞에 미리 읽음, 끝내지 않은 것·완료한 것 모두)]",
    found.length ? `따옴표 이름과 맞는 리마인더: ${[...new Set(found)].join(", ")}. 고치거나 끝내거나 지우라는 말이면 get_my_todos 없이 그 id로 manage_reminder를 바로 부르세요.` : "",
    missing.length
      ? `따옴표 이름 ${missing.map((name) => `「${name}」`).join(", ")}${particle(missing[missing.length - 1], "이/가")} 들어간 리마인더는 없습니다.${have.length ? ` 끝내지 않은 리마인더: ${have.join(", ")}.` : " 끝내지 않은 리마인더가 없습니다."} 새로 만들라는 말이면 없는 것이 맞으니 create_reminder로 바로 만드세요. 있던 리마인더를 고치거나 끝내거나 지우라는 말일 때만 도구를 부르지 말고 없다고 답하세요. 일정 같은 다른 것의 이름이면 이 줄은 상관없습니다.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
};

const plan = async (ctx, data) => {
  const picked = pickReminders(await loadPool(ctx, data.action), data, ctx);
  if (picked.error) return picked;
  const { rows } = picked;
  if (data.action === "update") {
    const next = updatePatch(rows[0], data, ctx.now ? new Date(ctx.now) : new Date(), ctx);
    if (next.error) return next;
    const changes = [next.patch.reminderTime ? `알림 시각을 ${afterTo(seoulLabel(next.patch.reminderTime, ctx))}` : "", next.patch.title ? `내용을 ${quoteWith(next.patch.title, "으로/로")}` : "", next.patch.memo !== undefined ? "메모를" : ""].filter(Boolean);
    return {
      rows,
      patch: next.patch,
      summary: `리마인더 ${line(rows[0], ctx)}의 ${changes.join(", ")} 고칩니다. 새 리마인더를 만들지 않고 이 리마인더를 고칩니다.`,
      card: { fields: updateFields(rows[0], next.patch, ctx) },
    };
  }
  const what = rows.length === 1 ? `리마인더 ${line(rows[0], ctx)}` : `리마인더 ${rows.length}건(${rows.map((row) => line(row, ctx)).join(", ")})`;
  return {
    rows,
    summary: `${what}${particle(what, "을/를")}${WILL_WORD[data.action]}`,
    card: {
      ...(data.action === "delete" ? { danger: true } : {}),
      fields: [
        saidField({ label: "구분", value: KIND_LABEL[data.action] }),
        ...rows.map((row, index) => sayField(rows.length === 1 ? "리마인더" : say("say.label.reminderN", { n: index + 1 }), sayValueAs(`${row.title} · ${seoulLabel(row.reminderTime, ctx)}`, "say.value.titleAt", { title: String(row.title || ""), at: new Date(row.reminderTime).toISOString() }))),
      ],
      note: data.action === "delete" ? say("say.note.reminderDeleted").text : "",
    },
  };
};

const manageReminder = defineTool({
  name: "manage_reminder", mcp: "off",
  label: "리마인더 관리",
  description:
    "있는 내 리마인더 고치기·완료·되돌리기·지우기(새로 만들지 않음).",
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
  preread: reminderPreread,
  stores: ["리마인더"], // 미리 읽기가 리마인더를 대조한다: 본 것으로 센다(core/unbackedLookup.js)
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
    const stale = data.action === "reopen" ? rows.some((row) => !row.completed) : data.action !== "delete" && rows.some((row) => row.completed);
    if (!ids.length || rows.length !== ids.length || stale) {
      throw new AlterError("NOT_FOUND", 404, "카드의 리마인더가 지워졌거나 완료 상태가 바뀌었습니다. 다시 요청해 주세요.");
    }
    if (pin && pinOf(rows) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 리마인더가 바뀌었습니다. 다시 요청해 주세요.");
    const one = { academyId: ctx.academyId, user: ctx.user };
    if (data.action === "update") {
      const next = updatePatch(rows[0], data, ctx.now ? new Date(ctx.now) : new Date(), ctx);
      if (next.error) throw new AlterError("INVALID_INPUT", 400, next.error);
      const saved = await (ctx.deps?.updatePersonalReminder || updatePersonalReminder)({ ...one, id: ids[0], patch: next.patch });
      if (!saved) throw new AlterError("NOT_FOUND", 404, "리마인더를 찾지 못했습니다.");
      return {
        summary: sayDone(`리마인더를 ${afterTo(line(saved, ctx))} ${DONE_WORD.update}`, "say.done.reminderUpdated", { title: saved.title }, true),
        refresh: "reminders",
        saved: { kind: "reminder", id: ids[0] },
        expect: { action: "update", ids, title: saved.title, at: saved.reminderTime },
      };
    }
    const run = {
      delete: ctx.deps?.deletePersonalReminder || deletePersonalReminder,
      complete: ctx.deps?.completePersonalReminder || completePersonalReminder,
      reopen: ctx.deps?.reopenPersonalReminder || reopenPersonalReminder,
    }[data.action];
    for (const id of ids) await run({ ...one, id });
    const what = rows.length === 1 ? `리마인더 ${line(rows[0], ctx)}` : `리마인더 ${rows.length}건`;
    return { summary: sayDone(`${what}${particle(what, "을/를")} ${DONE_WORD[data.action]}`, `say.done.${rows.length === 1 ? "reminder" : "reminders"}.${data.action}`, rows.length === 1 ? { title: rows[0].title } : { n: rows.length }, rows.length === 1), refresh: "reminders", expect: { action: data.action, ids } };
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
    if (expect.action === "reopen") return rows.every((row) => !row.completed) ? { ok: true } : { ok: false, note: "완료가 되돌려지지 않았습니다." };
    const [row] = rows;
    return row.title === expect.title && sameInstant(row.reminderTime, expect.at) ? { ok: true } : { ok: false, note: "저장된 리마인더가 요청과 다릅니다." };
  },
});

export default manageReminder;
