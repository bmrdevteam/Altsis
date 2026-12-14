/**
 * 학생 기록(학교 기록 양식) 칸에 값을 넣는다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 2026-12-12 평가·학습 자료 영역 점검: Alter는 학생 기록을 읽기만 했다. 기록 초안은 학생 기록 화면에서만 나왔고,
 * 그 카드도 화면 칸을 채울 뿐 저장하지 않았다. "김하늘 진로 희망에 수의사 넣어 줘" 같은 한 칸 입력은 길이 없었다.
 * 저장은 학생 기록 화면과 같은 controllers/archives(findByRegistration → updateByRegistration)를 같은 사용자로 부른다.
 * 그래서 항목 권한(관리자·전체 학생·내 학생), 다른 사람이 엑셀로 잠근 동안 막히는 규칙이 화면과 같다.
 * 어느 항목·학생·칸·값인지는 lib/archiveWrite.js가 정한다.
 */

import { z } from "zod";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import {
  archiveEditScope,
  archivePinOf,
  archiveSaveSummary,
  inScope,
  matchArchiveItem,
  matchArchiveStudent,
  nextArchiveData,
  planArchiveSave,
  writableArchiveFields,
} from "../lib/archiveWrite.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { VALUE_MAX } from "../lib/evaluationWrite.js";

// 기록 초안 한 번(학생 30명 × 칸 몇 개)이 카드 하나에 들어가게.
const ENTRY_MAX = 150;
const STUDENT_SCAN = 3000;
const REG_FIELDS = "user userId userName grade group teacher subTeacher";

const input = z
  .object({
    item: z.string().trim().min(1).max(60).describe("학생 기록 항목 이름(학교 기록 양식, 예: 행동특성, 진로 희망, 상담 기록)"),
    entries: z
      .array(
        z
          .object({
            student: z.string().trim().min(1).max(40).describe("학생 이름 또는 학생 아이디(사용자가 말한 그대로)"),
            field: z.string().trim().min(1).max(60).describe("그 기록의 칸 이름"),
            value: z.string().max(VALUE_MAX).describe("넣을 값. 선택 칸은 선택지 그대로, 글 칸은 고친 전체 글"),
          })
          .strict()
      )
      .min(1)
      .max(ENTRY_MAX),
    overwrite: z.boolean().optional().describe("이미 쓴 칸도 바꿀 때만 true(사용자가 고쳐 쓰라고 했을 때)"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const archivePath = (label) => `/archive/${encodeURIComponent(String(label))}`;

/** 내가 고칠 수 있는 기록 항목과 그 범위의 학생 등록. 시험에서는 ctx.deps.loadArchiveTarget으로 바꾼다. */
const loadTarget = async (ctx) => {
  if (ctx.deps?.loadArchiveTarget) return ctx.deps.loadArchiveTarget();
  const { Registration, School } = await import("../../../models/index.js");
  const academyId = ctx.academyId;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = ctx.user?._id;
  const schoolId = ctx.school?._id;
  if (!academyId || !seasonId || !userId || !schoolId) return { error: "이번 학기 이 학교의 학생 기록을 찾지 못했습니다." };
  const [school, teacherReg] = await Promise.all([
    School(academyId).findById(schoolId).select("formArchive").lean(),
    Registration(academyId).findOne({ season: seasonId, user: userId, role: "teacher" }).select("_id").lean(),
  ]);
  const manager = isSchoolManager(ctx.user, schoolId);
  const items = (school?.formArchive || [])
    .map((item) => ({ item, scope: archiveEditScope(item, { manager, teacher: Boolean(teacherReg) }) }))
    .filter((one) => one.scope && writableArchiveFields(one.item).length);
  const regs = items.length
    ? await Registration(academyId)
        .find({ season: seasonId, school: schoolId, role: "student" })
        .select(REG_FIELDS)
        .sort({ userName: 1, _id: 1 })
        .limit(STUDENT_SCAN)
        .lean()
    : [];
  return { items, regs };
};

/** 그 학생들의 이 항목 기록 값. 기록은 암호화돼 있어 lean 없이 읽는다. */
const loadData = async (ctx, regs, label) => {
  if (ctx.deps?.loadArchiveData) return ctx.deps.loadArchiveData(regs, label);
  const { Archive } = await import("../../../models/index.js");
  const docs = await Archive(ctx.academyId).find({ school: ctx.school?._id, user: { $in: regs.map((reg) => reg.user) } });
  const byUser = new Map(docs.map((doc) => [idText(doc.user), doc.data?.[label]]));
  return new Map(regs.map((reg) => [idText(reg), byUser.get(idText(reg.user))]));
};

const toRow = (reg, data) => ({
  _id: reg._id,
  user: reg.user,
  studentId: String(reg.userId ?? "").trim(),
  studentName: reg.userName,
  data,
});

const plan = async (ctx, data) => {
  const target = await loadTarget(ctx);
  if (target.error) return { error: target.error };
  if (!target.items.length) return { error: "이번 학기에 내가 고칠 수 있는 학생 기록 항목이 없습니다. 학교 기록 양식의 권한은 학교 관리자가 정합니다." };
  const picked = matchArchiveItem(
    target.items.map((one) => one.item),
    data.item
  );
  const listed = target.items.map((one) => one.item.label).slice(0, 8).join(", ");
  if (picked.ambiguous) return { error: `이름이 맞는 기록 항목이 여럿입니다: ${picked.ambiguous.map((item) => item.label).join(", ")}. 어느 항목인지 사용자에게 물으세요.` };
  if (!picked.item) return { error: `「${data.item}」 이름의 고칠 수 있는 기록 항목이 없습니다. 고칠 수 있는 항목: ${listed}.` };
  const { item } = picked;
  const scope = target.items.find((one) => one.item.label === item.label)?.scope;
  const mine = target.regs.filter((reg) => inScope(scope, reg, ctx.user?._id));
  if (!mine.length) return { error: scope === "mine" ? `${quoteWith(item.label, "은/는")} 담임·부담임인 학생만 고칠 수 있는데, 이번 학기 내 반 학생이 없습니다.` : "이번 학기 학생이 없습니다." };
  const bare = mine.map((reg) => toRow(reg, undefined));
  const needed = new Map();
  for (const entry of data.entries) {
    const who = matchArchiveStudent(bare, entry.student);
    if (who.row) needed.set(idText(who.row), mine.find((reg) => idText(reg) === idText(who.row)));
  }
  const values = needed.size ? await loadData(ctx, [...needed.values()], item.label) : new Map();
  const rows = mine.map((reg) => toRow(reg, values.get(idText(reg))));
  const { changes, kept, problems, append } = planArchiveSave({ item, rows, entries: data.entries, overwrite: data.overwrite === true });
  const outsideMine = scope === "mine" ? " 이 항목은 내가 담임·부담임인 학생만 고칠 수 있습니다." : "";
  const problemLine = problems.length
    ? ` 넣지 못하는 것: ${problems.slice(0, 5).join("; ")}${problems.length > 5 ? ` 외 ${problems.length - 5}건` : ""}.${problems.some((one) => one.includes("학생이 아닙니다")) ? outsideMine : ""}`
    : "";
  if (!changes.length) {
    const keptLine = kept.length ? `이미 쓴 칸 ${kept.length}개는 덮어쓰라고 하지 않아 그대로 둡니다(사용자가 고쳐 쓰라고 했을 때만 overwrite).` : problems.length ? "" : "지금 값과 같아 바꿀 칸이 없습니다.";
    return { error: `학생 기록 「${item.label}」에 저장할 칸이 없습니다. ${keptLine}${problemLine}`.trim() };
  }
  return {
    summary: `${archiveSaveSummary({ item, changes, kept, append })}${problemLine}`.slice(0, 300),
    input: {
      item: item.label,
      entries: changes.map((one) => ({ student: one.registration, field: one.label, value: one.value })),
      overwrite: true,
    },
    pin: archivePinOf(changes),
  };
};

const controllers = async (ctx) => ctx.deps?.archiveControllers || (await import("../../../controllers/archives.js"));

const saveStudentRecords = defineTool({
  name: "save_student_records",
  label: "학생 기록 저장",
  activity: "학생 기록에 넣는 중",
  description:
    "이번 학기 이 학교 학생의 학교 기록(행동특성·진로 희망·상담 기록 같은 기록 양식 항목) 칸에 값을 저장합니다. 확인 카드를 누르면 학생 기록 화면과 같은 권한으로 저장됩니다. 한 줄 기록은 칸을 바꾸고(이미 쓴 칸은 overwrite일 때만), 여러 줄 기록(상담·봉사 등)은 학생마다 한 줄을 덧붙입니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "archives",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
    piiSensitive: true,
  },
  promptHints: ["학생 기록(행동특성·진로·상담 기록) 칸에 값 넣기·기록 초안 저장: save_student_records."],
  // 학생 기록 이야기를 할 때(또는 학생 기록 화면에서)만 싣는다. 쓰기라 사람이 보는 채팅에서만.
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "record"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return { summary: result.summary, input: result.input, pin: result.pin };
  },
  async commit(ctx, data, { pin } = {}) {
    const target = await loadTarget(ctx);
    const found = target.error ? null : target.items.find((one) => one.item.label === data.item);
    if (!found) throw new AlterError("FORBIDDEN", 403, "이 학생 기록 항목을 고칠 권한이 없어졌거나 항목을 찾지 못했습니다.");
    const { item, scope } = found;
    // 카드에 담긴 칸도 누를 때 다시 본다: 파일·개인정보 칸이나 양식에서 빠진 칸에는 쓰지 않는다.
    const writable = new Set(writableArchiveFields(item).map((field) => field.label));
    const offField = data.entries.find((one) => !writable.has(String(one.field)));
    if (offField) throw new AlterError("CHANGED_SINCE_CARD", 409, `「${offField.field}」 칸은 Alter가 쓸 수 없거나 기록 양식에서 바뀌었습니다. 다시 요청해 주세요.`);
    const regById = new Map(target.regs.filter((reg) => inScope(scope, reg, ctx.user?._id)).map((reg) => [idText(reg), reg]));
    const regs = [...new Set(data.entries.map((one) => String(one.student)))].map((id) => {
      const reg = regById.get(id);
      if (!reg) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학생 등록이나 권한이 바뀌었습니다. 다시 요청해 주세요.");
      return reg;
    });
    const values = await loadData(ctx, regs, item.label);
    const append = String(item.dataType || "array") === "array";
    const changes = data.entries.map((one) => {
      const current = values.get(String(one.student));
      const before = append
        ? `#${Array.isArray(current) ? current.length : 0}`
        : String((current && typeof current === "object" && !Array.isArray(current) ? current[one.field] : "") ?? "");
      return { registration: String(one.student), label: one.field, value: one.value, before };
    });
    if (pin && archivePinOf(changes) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 그 학생 기록이 바뀌었습니다. 지금 값을 다시 보고 요청해 주세요.");
    }
    const grouped = new Map();
    for (const one of changes) {
      if (!grouped.has(one.registration)) grouped.set(one.registration, {});
      grouped.get(one.registration)[one.label] = one.value;
    }
    const api = await controllers(ctx);
    const forbidden = "이 학생 기록을 고칠 권한이 없습니다. 기록 양식 권한은 학교 관리자가 정합니다.";
    let saved = 0;
    for (const [registration, fields] of grouped) {
      try {
        // 화면처럼 그 학생 기록을 열고(없으면 화면과 같이 만든다) 이 항목 값에 바꾼 칸만 얹어 저장한다.
        const opened = await callController(api.findByRegistration, {
          user: ctx.user,
          query: { registration, label: item.label },
          label: "학생 기록 열기",
          forbidden,
        });
        const archive = opened?.archive;
        if (!archive?._id) throw new AlterError("TOOL_ERROR", 500, "학생 기록을 열지 못했습니다.");
        await callController(api.updateByRegistration, {
          user: ctx.user,
          params: { _id: idText(archive) },
          body: { registration, label: item.label, data: nextArchiveData(item, archive.data?.[item.label], fields) },
          label: "학생 기록 저장",
          forbidden,
        });
        saved += 1;
      } catch (err) {
        if (!saved) throw err;
        throw new AlterError(err.code || "PARTIAL", err.status || 500, `${grouped.size}명 중 ${saved}명만 저장했습니다. 나머지는 학생 기록 화면에서 확인해 주세요.`);
      }
    }
    const labels = [...new Set(changes.map((one) => one.label))].join("·");
    return {
      summary: append
        ? `학생 기록 「${item.label}」에 ${saved}명 한 줄씩 덧붙였습니다(${labels}).`
        : `학생 기록 「${item.label}」 ${labels} 칸에 ${saved}명 저장했습니다.`,
      links: [{ kind: "page", title: `학생 기록 「${String(item.label).slice(0, 30)}」 열기`, path: archivePath(item.label) }],
      refresh: "archives",
      expect: { label: item.label, append, changes: changes.map(({ registration, label, value, before }) => ({ registration, label, value, before })) },
    };
  },
  // 저장 뒤 다시 읽기(#879): 그 학생들 기록을 다시 읽어 칸 값(여러 줄이면 늘어난 줄)을 본다.
  async verify(ctx, data, done) {
    const expect = done?.expect;
    if (!expect?.changes?.length) return null;
    const target = await loadTarget(ctx);
    if (target.error) return null;
    const ids = new Set(expect.changes.map((one) => one.registration));
    const values = await loadData(ctx, target.regs.filter((reg) => ids.has(idText(reg))), expect.label);
    const miss = expect.changes.filter((one) => {
      const current = values.get(one.registration);
      if (expect.append) return !(Array.isArray(current) && current.length > Number(String(one.before).slice(1)));
      return !current || typeof current !== "object" || String(current[one.label] ?? "") !== String(one.value);
    });
    const people = new Set(miss.map((one) => one.registration)).size;
    return people ? { ok: false, note: `학생 기록 ${people}명이 저장한 값과 다릅니다.` } : { ok: true };
  },
});

export default saveStudentRecords;
