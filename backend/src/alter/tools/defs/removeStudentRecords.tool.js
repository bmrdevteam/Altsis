/**
 * 학생 기록(학교 기록 양식)에서 줄·칸 값을 지운다. 확인 카드를 누른 뒤에만 지운다(#1252).
 *
 * Alter로 넣은 기록을 Alter로 되돌릴 길이 없었다: 지워 달라고 하면 화면 안내만 했고, 그 화면은 학생 필터를 먼저 골라야
 * 줄이 보였다. 지우기는 넣기(save_student_records)와 같은 항목·학생 범위 판정(lib/archiveTarget.js)과
 * 같은 저장 경로(controllers/archives findByRegistration → updateByRegistration)를 쓴다. 그래서 고칠 수 있는 사람만 지운다.
 * 무엇을 지울지는 lib/archiveRemove.js가 정한다: 여러 줄 기록은 줄 번호·마지막 줄·글 일부, 한 줄 기록은 칸 이름.
 */

import { openTitle, sayDone, sayParts } from "../../core/say.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { archiveRemovalCard, archiveRemovalPin, nextRemovedData, planArchiveRemoval } from "../lib/archiveRemove.js";
import {
  archivePath,
  idText,
  loadArchiveData,
  loadArchiveTarget,
  resolveArchiveItem,
  toRow,
  writeArchiveItem,
} from "../lib/archiveTarget.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";

const input = z
  .object({
    item: z.string().trim().min(1).max(60).describe("학생 기록 항목 이름(학교 기록 양식)"),
    entries: z
      .array(
        z
          .object({
            student: z.string().trim().min(1).max(40).describe("학생 이름 또는 학생 아이디"),
            rows: z.array(z.number().int().min(1).max(500)).max(20).optional().describe("여러 줄 기록: 지울 줄 번호(get_student_records의 「줄」, 학사 검색의 entry_index)"),
            last: z.boolean().optional().describe("여러 줄 기록: 마지막 줄(방금 넣은 줄)을 지울 때 true"),
            match: z.string().trim().max(60).optional().describe("여러 줄 기록: 지울 줄에 든 글 일부(한 줄만 맞아야 함)"),
            fields: z.array(z.string().trim().min(1).max(60)).max(20).optional().describe("한 줄 기록: 비울 칸 이름(없으면 그 학생 이 항목의 모든 칸)"),
          })
          .strict()
      )
      .min(1)
      .max(50),
  })
  .strict();

/** 지울 것 계산: 항목·학생 범위는 넣기와 같게, 그 학생들의 지금 값으로. */
const plan = async (ctx, data) => {
  const found = resolveArchiveItem(await loadArchiveTarget(ctx), data.item, ctx.user?._id);
  if (found.error) return found;
  const { item, scope, mine } = found;
  const values = await loadArchiveData(ctx, mine, item);
  const rows = mine.map((reg) => toRow(reg, values.get(idText(reg))));
  const others = found.others.map((reg) => toRow(reg, undefined));
  return { item, values, ...planArchiveRemoval({ item, rows, entries: data.entries, others, selfOnly: scope === "self" }) };
};

const problemLine = (problems) => (problems.length ? ` 지우지 못하는 것: ${problems.slice(0, 5).join("; ")}${problems.length > 5 ? ` 외 ${problems.length - 5}건` : ""}.` : "");

const controllers = async (ctx) => ctx.deps?.archiveControllers || (await import("../../../controllers/archives.js"));

const removeStudentRecords = defineTool({
  name: "remove_student_records", mcp: "off",
  label: "학생 기록 지우기",
  activity: "학생 기록에서 지우는 중",
  description:
    "학생 기록(학교 기록 양식 항목)에서 값을 지웁니다: 여러 줄 기록(상담·봉사 등)은 줄을 빼고(rows 줄 번호, last 마지막 줄, match 글 일부), 한 줄 기록은 칸을 비웁니다(fields). 확인 카드를 누르면 학생 기록 화면과 같은 권한으로 지워지고, 지운 값은 되살릴 수 없습니다. 어느 줄인지 모르면 지우지 않고 그 학생의 줄 목록을 돌려주니 사용자에게 고르게 하세요.",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "archives",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
    piiSensitive: true,
  },
  promptHints: ["학생 기록 줄 지우기·칸 비우기·방금 넣은 기록 되돌리기: remove_student_records(화면 안내로 대신하지 않음)."],
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "record"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: result.code || "INVALID_INPUT", summary: result.error, ...(result.offer ? { offer: result.offer } : {}) };
    const { item, changes, problems, issues, append } = result;
    if (!changes.length) {
      return { error: issues[0]?.code || "NO_CHANGE", summary: `학생 기록 「${item.label}」에서 지울 것이 없습니다.${problemLine(problems)}`.slice(0, 600) };
    }
    const what = append ? `${changes.reduce((sum, one) => sum + one.indexes.length, 0)}줄` : "칸 값";
    return {
      summary: sayParts(`학생 기록 「${item.label}」에서 ${changes.length}명의 ${what}${particle(what, "을/를")} 지웁니다. 지운 값은 되살릴 수 없습니다.${problemLine(problems)}`.slice(0, 400), [append ? ["say.summary.recordRowsRemove", { item: item.label, n: changes.length, rows: changes.reduce((sum, one) => sum + one.indexes.length, 0) }] : ["say.summary.recordCellsClear", { item: item.label, n: changes.length }], ["say.note.removedValuesGone"], problems.length ? null : false]),
      input: {
        item: item.label,
        entries: changes.map((one) => ({ student: one.registration, ...(append ? { rows: one.indexes.map((index) => index + 1) } : { fields: one.fields }) })),
      },
      pin: archiveRemovalPin(changes),
      card: archiveRemovalCard({ changes, append }),
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError(result.code === "NOT_FOUND" ? "NOT_FOUND" : "NO_PERMISSION_PATH", 403, result.error);
    const { item, values, changes, problems, append } = result;
    // 카드의 학생·줄이 그대로 다시 골라져야 하고, 그 학생들 값이 카드를 만들 때와 같아야 지운다(그새 줄이 늘면 번호가 밀린다).
    if (problems.length || changes.length !== data.entries.length || (pin && archiveRemovalPin(changes) !== pin)) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 그 학생 기록이 바뀌었습니다. 지금 값을 다시 보고 요청해 주세요.");
    }
    const api = await controllers(ctx);
    const forbidden = "이 학생 기록을 고칠 권한이 없습니다. 기록 양식 권한은 학교 관리자가 정합니다.";
    let done = 0;
    for (const change of changes) {
      try {
        await writeArchiveItem({ api, user: ctx.user, registration: change.registration, item, base: values.get(change.registration), next: (current) => nextRemovedData(item, current, change), forbidden, callController, AlterError });
        done += 1;
      } catch (caught) {
        const err = caught?.status === 403 ? new AlterError("NO_PERMISSION_PATH", 403, caught.message) : caught;
        if (!done) throw err;
        throw new AlterError(err.code || "PARTIAL", err.status || 500, `${changes.length}명 중 ${done}명만 지웠습니다. 나머지는 학생 기록 화면에서 확인해 주세요.`);
      }
    }
    return {
      summary: sayDone(`학생 기록 「${item.label}」에서 ${done}명 ${append ? "고른 줄을 뺐습니다" : "고른 칸을 비웠습니다"}: ${changes.map((one) => `${one.studentName}(${one.removed.join(", ")})`).join("; ")}`.slice(0, 400), append ? "say.done.recordRowsRemoved" : "say.done.recordCellsCleared", { label: item.label, n: done }, true),
      links: [{ kind: "page", title: openTitle(item.label, "openStudentRecord"), path: archivePath(item.label) }],
      refresh: "archives",
      expect: { label: item.label, dataType: item.dataType, append, changes: changes.map(({ registration, indexes, fields, before }) => ({ registration, indexes, fields, before })) },
    };
  },
  // 지운 뒤 다시 읽기: 여러 줄이면 줄 수가 줄었는지, 한 줄이면 칸이 비었는지 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.changes?.length) return null;
    const target = await loadArchiveTarget(ctx);
    if (target.error) return null;
    const ids = new Set(expect.changes.map((one) => one.registration));
    const values = await loadArchiveData(ctx, target.regs.filter((reg) => ids.has(idText(reg))), expect);
    const miss = expect.changes.filter((one) => {
      const current = values.get(one.registration);
      const before = JSON.parse(one.before || "null");
      if (expect.append) return (Array.isArray(current) ? current.length : 0) !== (Array.isArray(before) ? before.length : 0) - one.indexes.length;
      return (one.fields || []).some((label) => String(current?.[label] ?? "").trim() !== "");
    });
    return miss.length ? { ok: false, note: `학생 기록 ${miss.length}명이 지운 결과와 다릅니다.` } : { ok: true };
  },
});

export default removeStudentRecords;
