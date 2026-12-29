/**
 * 내가 멘토인 수업의 평가 칸(세특·멘토평가·성취도 등)에 값을 넣는다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 2026-12-12 평가·학습 자료 영역 점검: Alter는 세특 초안을 써도 저장하지 못했다. 초안 카드의 「평가 표에 넣기」는
 * 평가 화면을 열어 칸을 채울 뿐이고, "홍길동03 성취도 A로 넣어 줘" 같은 한 칸 입력은 길이 없었다.
 * 저장은 평가 화면과 같은 controllers/enrollments.updateEvaluation을 같은 사용자로 부른다. 그래서 권한
 * (멘토 또는 학교 관리자, 학기 평가 권한), 교사가 쓰는 항목만, 같은 과목 다른 학기 수업에도 함께 들어가는 규칙이 화면과 같다.
 * 어느 학생·어느 항목·어떤 값인지는 lib/evaluationWrite.js가 정한다.
 */

import { coursePath } from "../lib/screenPaths.js";
import { openTitle, sayJoin } from "../../core/say.js";
import { z } from "zod";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { resolveFormEvaluation } from "../../../utils/evaluationForm.js";
import { AlterError } from "../../core/errors.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { coursesReader, pickCourseInReach } from "../lib/evaluationDraftTarget.js";
import { tableEntries } from "../lib/evaluationTable.js";
import { pinOf, planEvaluationSave, saveSummary, VALUE_MAX } from "../lib/evaluationWrite.js";

// 세특 초안 한 수업(수강생 수 × 항목)이 카드 하나에 들어가게. 학생 이름은 카드에 다섯까지만 보인다.
const ENTRY_MAX = 150;
const STUDENT_SCAN = 500;
// 평가는 암호화 필드다. 암호문(_ct)과 인증값(_ac)을 같이 골라 읽어야 풀린다.
const ENROLLMENT_FIELDS = "studentId studentName studentGrade +evaluation _ct _ac";

const input = z
  .object({
    course: z.string().trim().min(1).max(80).describe("수업 이름"),
    entries: z
      .array(
        z
          .object({
            student: z.string().trim().min(1).max(40).describe("학생 이름 또는 학생 아이디(사용자가 말한 그대로)"),
            label: z.string().trim().min(1).max(60).describe("평가 항목 이름(예: 세부 능력 및 특기 사항, 성취도)"),
            value: z.string().max(VALUE_MAX).describe("넣을 값. 선택 항목은 선택지 그대로, 글 항목은 고친 전체 글"),
          })
          .strict()
      )
      .min(1)
      .max(ENTRY_MAX)
      .optional()
      .describe("넣을 칸들. 사용자가 이번 턴에 학생 표를 붙여 넣거나 첨부했으면 쓰지 말고 fromTable을 주세요"),
    fromTable: z
      .boolean()
      .optional()
      .describe("이번 턴에 붙여 넣거나 첨부한 학생 표를 통째로 넣을 때 true. 코드가 열을 평가 항목에, 줄을 수강생에 맞춥니다"),
    columns: z
      .array(z.object({ header: z.string().trim().min(1).max(60), label: z.string().trim().min(1).max(60) }).strict())
      .max(20)
      .optional()
      .describe("fromTable일 때, 표의 열 이름이 평가 항목 이름과 달라 사용자가 짝을 정했으면 { header: 표의 열, label: 평가 항목 }"),
    overwrite: z.boolean().optional().describe("이미 쓴 칸도 바꿀 때만 true(사용자가 고쳐 쓰라고 했을 때)"),
  })
  .strict();

const ID = /^[0-9a-f]{24}$/i;
const idText = (value) => String(value?._id ?? value ?? "");
const evaluationPath = (syllabusId) => `${coursePath("mentoring", syllabusId)}#평가`;

/** 수업·양식·수강생·평가 권한. 시험에서는 ctx.deps.loadEvaluationTarget으로 바꾼다. */
const loadTarget = async (ctx, courseName) => {
  if (ctx.deps?.loadEvaluationTarget) return ctx.deps.loadEvaluationTarget(courseName);
  const { Enrollment, Registration, Season } = await import("../../../models/index.js");
  const academyId = ctx.academyId;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = ctx.user?._id;
  const schoolId = ctx.school?._id;
  if (!academyId || !seasonId || !userId || !schoolId) return { error: "이번 학기에 내가 멘토인 수업이 없습니다." };
  const read = coursesReader({ academyId, schoolId, seasonId });
  const courses = await read({ "teachers._id": userId });
  const loadSchool = isSchoolManager(ctx.user, schoolId) ? () => read() : null; // 학교 관리자는 화면처럼 학교 전체 수업에 쓴다(#708)
  // 카드를 누를 때(commit)는 카드에 담은 수업 id로 다시 찾는다.
  const byId = (rows) => rows.find((row) => idText(row) === String(courseName));
  const sameId = byId(courses) || (loadSchool && ID.test(String(courseName)) ? byId(await loadSchool()) : null);
  const picked = sameId ? { course: sameId } : await pickCourseInReach({ own: courses, loadSchool, explicit: courseName });
  if (picked.ambiguous) {
    return { error: `이름이 맞는 수업이 여럿입니다: ${picked.ambiguous.slice(0, 8).map((row) => row.classTitle).join(", ")}. 어느 수업인지 사용자에게 물으세요.` };
  }
  if (!picked.course) {
    const mine = courses.slice(0, 8).map((row) => row.classTitle).join(", ");
    return { error: mine ? `「${courseName}」 이름의 내 멘토 수업이 없습니다. 내 수업: ${mine}.` : "이번 학기에 내가 멘토인 수업이 없습니다." };
  }
  const [season, registration] = await Promise.all([
    Season(academyId).findById(seasonId).select("formEvaluation").lean(),
    Registration(academyId).findOne({ season: seasonId, user: userId }).select("formEvaluation permissionEvaluationV2").lean(),
  ]);
  const docs = await Enrollment(academyId)
    .find({ syllabus: picked.course._id })
    .select(ENROLLMENT_FIELDS)
    .sort({ studentName: 1, _id: 1 })
    .limit(STUDENT_SCAN);
  return {
    course: picked.course,
    form: resolveFormEvaluation(registration?.formEvaluation, season?.formEvaluation) || [],
    allowed: Boolean(registration?.permissionEvaluationV2) || isSchoolManager(ctx.user, schoolId),
    rows: docs.map((doc) => ({
      _id: doc._id,
      studentId: String(doc.studentId ?? "").trim(),
      studentName: doc.studentName,
      evaluation: doc.evaluation && typeof doc.evaluation === "object" ? doc.evaluation : {},
    })),
  };
};

const plan = async (ctx, data) => {
  const target = await loadTarget(ctx, data.course);
  if (target.error) return { error: target.error };
  const { course, form, rows } = target;
  if (!target.allowed) return { error: `이번 학기 평가 입력 권한이 없어 「${course.classTitle}」 평가를 저장할 수 없습니다. 학교 관리자에게 평가 권한을 받아야 합니다.` };
  if (!rows.length) return { error: `「${course.classTitle}」에 수강생이 없습니다.` };
  // 붙여 넣은 표는 코드가 칸으로 바꾼다(모델이 줄을 옮겨 적지 않는다). 따로 말한 칸(entries)도 함께 넣는다.
  const fromTable = data.fromTable === true ? tableEntries({ table: ctx.pastedTable, form, rows, columns: data.columns }) : null;
  if (fromTable && !fromTable.entries.length) {
    return { error: `표를 「${course.classTitle}」 평가에 넣을 수 없습니다: ${fromTable.problems.slice(-5).join("; ")}.` };
  }
  const entries = [...(fromTable?.entries || []), ...(Array.isArray(data.entries) ? data.entries : [])];
  if (!entries.length) return { error: "넣을 칸이 없습니다. entries를 주거나, 사용자가 표를 붙여 넣었으면 fromTable: true를 주세요." };
  const planned = planEvaluationSave({ form, rows, entries, overwrite: data.overwrite === true });
  const { changes, kept } = planned;
  const problems = [...(fromTable?.problems || []), ...planned.problems];
  if (changes.length > ENTRY_MAX) {
    return { error: `한 번에 ${ENTRY_MAX}칸까지 넣을 수 있는데 ${changes.length}칸입니다. 항목(열)을 나눠 두 번에 넣자고 사용자에게 말하세요.` };
  }
  const problemLine = problems.length ? ` 넣지 못하는 것: ${problems.slice(0, 5).join("; ")}${problems.length > 5 ? ` 외 ${problems.length - 5}건` : ""}.` : "";
  if (!changes.length) {
    const keptLine = kept.length ? `이미 쓴 칸 ${kept.length}개는 덮어쓰라고 하지 않아 그대로 둡니다(사용자가 고쳐 쓰라고 했을 때만 overwrite).` : "지금 값과 같아 바꿀 칸이 없습니다.";
    return { error: `「${course.classTitle}」 평가에 저장할 칸이 없습니다. ${problems.length ? "" : keptLine}${problemLine}`.trim() };
  }
  return {
    summary: sayJoin([fromTable ? `${ctx.pastedTable.source}에서 읽음. ` : "", saveSummary({ classTitle: course.classTitle, form, changes, kept }), problemLine]).slice(0, 300),
    input: {
      course: idText(course),
      entries: changes.map((one) => ({ student: one.enrollment, label: one.label, value: one.value })),
      overwrite: true,
    },
    pin: pinOf(changes),
    course,
  };
};

const controllers = async (ctx) => ctx.deps?.enrollmentControllers || (await import("../../../controllers/enrollments.js"));

const saveCourseEvaluations = defineTool({
  name: "save_course_evaluations", mcp: "off",
  label: "수업 평가 저장",
  activity: "수업 평가 칸에 넣는 중",
  description:
    "이번 학기 내 수업(학교 관리자는 전체)의 평가 칸(세특·멘토평가·성취도 등 교사 항목)에 학생별 값을 저장합니다. 확인 카드를 누르면 평가 화면 규칙으로 저장됩니다. 이미 쓴 칸은 overwrite일 때만 바꿉니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "evaluations",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: [
    "수업 평가 칸에 값 넣기·세특 저장: save_course_evaluations.",
  ],
  // 평가 이야기를 할 때(또는 평가 화면에서)만 싣는다. 쓰기라 사람이 보는 채팅에서만.
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "evaluation"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return { summary: result.summary, input: result.input, pin: result.pin };
  },
  async commit(ctx, data, { pin } = {}) {
    const target = await loadTarget(ctx, data.course);
    if (target.error || idText(target.course) !== String(data.course)) {
      throw new AlterError("FORBIDDEN", 403, "이 수업의 멘토가 아니게 되었거나 수업을 찾지 못했습니다.");
    }
    const byId = new Map(target.rows.map((row) => [idText(row), row]));
    const changes = data.entries.map((one) => {
      const row = byId.get(String(one.student));
      if (!row) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 수강생이 바뀌었습니다. 다시 요청해 주세요.");
      return { enrollment: one.student, studentName: row.studentName, label: one.label, value: one.value, before: String(row.evaluation?.[one.label] ?? "") };
    });
    if (pin && pinOf(changes) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 그 평가 칸이 바뀌었습니다. 지금 값을 다시 보고 요청해 주세요.");
    }
    const grouped = new Map();
    for (const one of changes) {
      if (!grouped.has(one.enrollment)) grouped.set(one.enrollment, {});
      grouped.get(one.enrollment)[one.label] = one.value;
    }
    const api = await controllers(ctx);
    let saved = 0;
    for (const [enrollment, evaluation] of grouped) {
      try {
        await callController(api.updateEvaluation, {
          user: ctx.user,
          params: { _id: enrollment },
          body: { evaluation },
          label: "수업 평가 저장",
          forbidden: "이 수업 평가를 저장할 권한이 없습니다. 학교 관리자에게 평가 권한을 받아야 합니다.",
        });
        saved += 1;
      } catch (err) {
        if (!saved) throw err;
        throw new AlterError(err.code || "PARTIAL", err.status || 500, `${grouped.size}명 중 ${saved}명만 저장했습니다. 나머지는 평가 화면에서 확인해 주세요.`);
      }
    }
    const labels = [...new Set(changes.map((one) => one.label))].join("·");
    return {
      summary: `「${target.course.classTitle}」 평가 ${labels} 칸에 ${saved}명 저장했습니다.`,
      links: [{ kind: "page", title: openTitle(target.course.classTitle, "openEvaluation"), path: evaluationPath(idText(target.course)) }],
      refresh: "evaluations",
    };
  },
  // 저장 뒤 다시 읽기(#879): 수강생 평가를 같은 길로 다시 읽어 칸마다 저장한 값인지 본다.
  async verify(ctx, data) {
    const target = await loadTarget(ctx, data.course);
    if (target.error) return null;
    const byId = new Map(target.rows.map((row) => [idText(row), row]));
    const off = data.entries.filter((one) => String(byId.get(String(one.student))?.evaluation?.[one.label] ?? "") !== String(one.value));
    return off.length ? { ok: false, note: `평가 ${off.length}칸이 저장한 값과 다릅니다.` } : { ok: true };
  },
});

export default saveCourseEvaluations;
