/**
 * 강의계획서 세부 항목(학습 목표·평가 방법·주차별 계획 같은 양식 칸)에 값을 넣는다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 2026-12-12 평가·학습 자료 영역 점검: 강의계획서는 수업 개설·수정 화면에서 초안을 채우고 그 화면에서 저장해야만
 * 끝났다. 화면 밖에서는 초안도 저장도 길이 없었다. 저장은 수업 수정 화면과 같은 controllers/syllabuses.updateV2를
 * 같은 사용자로 부른다. 수업명·시간·강의실·교과·멘토·정원은 지금 값 그대로 넘기고 세부 항목(info)만 바꾼다.
 * 그래서 권한(강의계획서 권한, 개설자·멘토·관리자 규칙)과 수강생이 있을 때 수강 기록에 같이 옮기는 일이 화면과 같다.
 * 어느 칸·값인지, 지금 고칠 수 있는지는 lib/syllabusWrite.js가 정한다.
 */

import { coursePath } from "../lib/screenPaths.js";
import { openTitle, say } from "../../core/say.js";
import { z } from "zod";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { readSyllabusInfoValue } from "../../../services/aiPromptPolicy.js";
import { callController } from "../lib/controllerCall.js";
import { matchCourse } from "../lib/evaluationDraftTarget.js";
import {
  SYLLABUS_VALUE_MAX,
  nextSyllabusInfo,
  planSyllabusSave,
  syllabusEditBlock,
  syllabusFieldList,
  syllabusSaveFields,
  syllabusPinOf,
  syllabusSaveSummary,
} from "../lib/syllabusWrite.js";

const ENTRY_MAX = 40;
const COURSE_SCAN = 300;
const COURSE_FIELDS = "classTitle user teachers count school season";
// 수업 수정 화면이 보내는 필수 칸. 세부 항목(info) 말고는 지금 값을 그대로 넘긴다.
const KEEP_FIELDS = ["classTitle", "time", "point", "classroom", "subject", "teachers", "limit"];

const input = z
  .object({
    course: z.string().trim().min(1).max(80).describe("수업 이름(사용자가 말한 그대로) 또는 수업 id"),
    entries: z
      .array(
        z
          .object({
            field: z.string().trim().min(1).max(60).describe("강의계획서 양식의 칸 이름(예: 학습 목표, 평가 방법, 등급기준)"),
            value: z.string().max(SYLLABUS_VALUE_MAX).describe("그 칸에 넣을 전체 글. 고르는 칸(등급기준·가치분야 등)은 고를 선택지의 이름"),
          })
          .strict()
      )
      .min(1)
      .max(ENTRY_MAX),
    overwrite: z.boolean().optional().describe("이미 쓴 칸도 바꿀 때만 true(사용자가 고쳐 쓰라고 했을 때)"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");

/** 이번 학기 내가 개설했거나 멘토인 수업(관리자는 학교 수업 전체)과 학기 양식. 시험에서는 ctx.deps.loadSyllabusTarget. */
const loadTarget = async (ctx) => {
  if (ctx.deps?.loadSyllabusTarget) return ctx.deps.loadSyllabusTarget();
  const { Registration, Season, Syllabus } = await import("../../../models/index.js");
  const academyId = ctx.academyId;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = ctx.user?._id;
  const schoolId = ctx.school?._id;
  if (!academyId || !seasonId || !userId || !schoolId) return { error: "이번 학기 이 학교의 강의계획서를 찾지 못했습니다." };
  const manager = isSchoolManager(ctx.user, schoolId);
  const filter = manager
    ? { season: seasonId, school: schoolId }
    : { season: seasonId, school: schoolId, $or: [{ user: userId }, { "teachers._id": userId }] };
  const [season, registration, courses] = await Promise.all([
    Season(academyId).findById(seasonId).select("formSyllabus").lean(),
    Registration(academyId).findOne({ season: seasonId, user: userId }).select("permissionSyllabusV2").lean(),
    Syllabus(academyId).find(filter).select(COURSE_FIELDS).sort({ classTitle: 1, _id: 1 }).limit(COURSE_SCAN).lean(),
  ]);
  return {
    fields: syllabusSaveFields(season?.formSyllabus),
    permitted: Boolean(registration?.permissionSyllabusV2),
    manager,
    courses,
  };
};

/** 그 수업의 지금 강의계획서(세부 항목과 화면이 다시 보내는 칸). 시험에서는 ctx.deps.loadSyllabus. */
const loadSyllabus = async (ctx, id) => {
  if (ctx.deps?.loadSyllabus) return ctx.deps.loadSyllabus(id);
  const { Syllabus } = await import("../../../models/index.js");
  return Syllabus(ctx.academyId).findById(id).lean();
};

const pickCourse = (courses, said) => {
  const byId = courses.find((row) => idText(row) === String(said));
  if (byId) return { course: byId };
  return matchCourse(courses, "", said);
};

const plan = async (ctx, data) => {
  const target = await loadTarget(ctx);
  if (target.error) return { error: target.error };
  if (!target.fields.length) return { error: "이번 학기 강의계획서 양식에 입력 칸이 없습니다. 양식은 학교 관리자가 정합니다." };
  if (!target.courses.length) return { error: "이번 학기에 내가 개설했거나 멘토인 수업이 없습니다." };
  const picked = pickCourse(target.courses, data.course);
  const listed = target.courses.slice(0, 8).map((row) => row.classTitle).join(", ");
  if (picked.ambiguous) return { error: `이름이 맞는 수업이 여럿입니다: ${picked.ambiguous.slice(0, 8).map((row) => row.classTitle).join(", ")}. 어느 수업인지 사용자에게 물으세요.` };
  if (!picked.course) return { error: `「${data.course}」 이름의 내 수업을 찾지 못했습니다. 내 수업: ${listed}.` };
  const blocked = syllabusEditBlock({ syllabus: picked.course, userId: ctx.user?._id, manager: target.manager, permitted: target.permitted });
  if (blocked) return { error: `${quoteWith(picked.course.classTitle, "은/는")} ${blocked}` };
  const syllabus = await loadSyllabus(ctx, picked.course._id);
  if (!syllabus) return { error: "그 수업의 강의계획서를 찾지 못했습니다." };
  const { changes, kept, problems } = planSyllabusSave({
    fields: target.fields,
    info: syllabus.info || {},
    entries: data.entries,
    overwrite: data.overwrite === true,
  });
  const problemLine = problems.length
    ? ` 넣지 못하는 것: ${problems.slice(0, 4).join("; ")}${problems.length > 4 ? ` 외 ${problems.length - 4}건` : ""}. 양식 칸: ${syllabusFieldList(target.fields)}.`
    : "";
  if (!changes.length) {
    // 빈 칸이 어디인지는 코드가 센다. "빈 칸 채워 줘"에 모델이 이미 쓴 칸으로 저장을 시도하고 덮어쓸지 되묻던 일(2026-12-12 햇살중).
    const empty = target.fields
      .filter((field) => !Array.isArray(field.options) && !String(readSyllabusInfoValue(syllabus.info || {}, field) ?? "").trim())
      .map((one) => one.name);
    const emptyLine = ` 양식 ${target.fields.length}칸 중 빈 칸: ${empty.length ? empty.slice(0, 8).join(", ") : "없음(모두 채워져 있음)"}.`;
    const keptLine = kept.length ? `이미 쓴 칸 ${kept.length}개(${kept.slice(0, 4).join(", ")})는 덮어쓰라고 하지 않아 그대로 둡니다(사용자가 고쳐 쓰라고 했을 때만 overwrite).` : problems.length ? "" : "지금 값과 같아 바꿀 칸이 없습니다.";
    return { error: `「${syllabus.classTitle}」 강의계획서에 저장할 칸이 없습니다. ${keptLine}${emptyLine}${problemLine}`.replace(/\s+/g, " ").trim() };
  }
  return {
    summary: `${syllabusSaveSummary({ title: syllabus.classTitle, changes, kept })}${problemLine}`.slice(0, 300),
    input: {
      course: idText(syllabus),
      entries: changes.map((one) => ({ field: one.id, value: one.value })),
      overwrite: true,
    },
    pin: syllabusPinOf(syllabus._id, changes),
    // 카드는 칸마다 전·후를 보인다(고르는 칸은 선택지 글로).
    card: {
      fields: changes.map((one) => ({
        label: one.name,
        value: one.choice ? one.shown : one.value,
        before: one.choice ? one.shownBefore : one.before,
      })),
      note: kept.length ? say("say.note.syllabusKept", { n: kept.length, list: kept.slice(0, 4).join(", ") }).text : "",
    },
  };
};

const controllers = async (ctx) => ctx.deps?.syllabusControllers || (await import("../../../controllers/syllabuses.js"));

const saveSyllabusInfo = defineTool({
  name: "save_syllabus_info", mcp: "off",
  label: "강의계획서 저장",
  activity: "강의계획서에 넣는 중",
  description:
    "이번 학기 내 수업(개설했거나 멘토인 수업) 강의계획서의 세부 항목 칸(학습 목표·평가 방법·주차별 계획 등 학교 양식 칸)에 글을 저장하고, 고르는 칸(등급기준·가치분야·역량분야 등)은 선택지 하나로 바꿉니다. 확인 카드를 누르면 수업 수정 화면과 같은 권한으로 저장되고, 수업명·시간·강의실·정원은 바뀌지 않습니다. 이미 쓴 칸은 overwrite일 때만 바꿉니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "syllabus",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager", "teacher"],
    costTier: "low",
  },
  promptHints: ["강의계획서 세부 항목 칸에 글 넣기·강의계획서 초안 저장: save_syllabus_info."],
  // 강의계획서 이야기를 할 때(또는 수업 개설·수정 화면에서)만 싣는다. 쓰기라 사람이 보는 채팅에서만.
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "syllabus"),
  async propose(ctx, data) {
    // 수업 개설·수정 화면은 고친 내용을 화면이 들고 있다가 통째로 저장한다. 여기서 따로 저장하면 화면 저장이 덮는다.
    if (ctx.pageContext?.pageType === "syllabus-edit") {
      return {
        error: "INVALID_INPUT",
        summary:
          "수업 개설·수정 화면이 열려 있어 따로 저장하지 않습니다(화면 저장이 덮습니다). use_skill로 syllabus-draft를 불러 그 칸의 새 값(고르는 칸은 선택지)을 만드세요. 결과 카드의 반영 버튼이 화면 칸에 넣고, 사용자가 화면의 저장 버튼으로 저장합니다.",
      };
    }
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    return { summary: result.summary, input: result.input, pin: result.pin, card: result.card };
  },
  async commit(ctx, data, { pin } = {}) {
    const target = await loadTarget(ctx);
    const course = target.error ? null : target.courses.find((row) => idText(row) === String(data.course));
    if (!course) throw new AlterError("FORBIDDEN", 403, "이 수업의 강의계획서를 고칠 권한이 없어졌거나 수업을 찾지 못했습니다.");
    const blocked = syllabusEditBlock({ syllabus: course, userId: ctx.user?._id, manager: target.manager, permitted: target.permitted });
    if (blocked) throw new AlterError("FORBIDDEN", 403, blocked);
    const syllabus = await loadSyllabus(ctx, course._id);
    if (!syllabus) throw new AlterError("NOT_FOUND", 404, "그 수업의 강의계획서를 찾지 못했습니다.");
    const byId = new Map(target.fields.map((one) => [one.id, one]));
    const changes = data.entries.map((one) => {
      const field = byId.get(String(one.field));
      if (!field) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 강의계획서 양식이 바뀌었습니다. 다시 요청해 주세요.");
      const info = syllabus.info || {};
      if (Array.isArray(field.options)) {
        // 고르는 칸은 카드에 실린 선택지 value 그대로. 그사이 선택지가 바뀌었으면 저장하지 않는다.
        if (!field.options.some((option) => option.value === String(one.value))) {
          throw new AlterError("CHANGED_SINCE_CARD", 409, `카드를 만든 뒤 「${field.name}」 선택지가 바뀌었습니다. 다시 요청해 주세요.`);
        }
        return { id: field.id, name: field.name, value: String(one.value), before: String(info[field.id] ?? info[field.name] ?? "") };
      }
      const before = String(info[field.id] ?? info[field.name] ?? "").trim();
      return { id: field.id, name: field.name, value: one.value, before };
    });
    if (pin && syllabusPinOf(syllabus._id, changes) !== pin) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 그 강의계획서가 바뀌었습니다. 지금 내용을 다시 보고 요청해 주세요.");
    }
    const body = Object.fromEntries(KEEP_FIELDS.map((key) => [key, syllabus[key]]));
    body.info = nextSyllabusInfo(syllabus.info, changes);
    const api = await controllers(ctx);
    await callController(api.updateV2, {
      user: ctx.user,
      params: { _id: idText(syllabus) },
      body,
      label: "강의계획서 저장",
      forbidden: "이 강의계획서를 고칠 권한이 없습니다. 강의계획서 권한은 학교 관리자가 정합니다.",
    });
    // 멘토·관리자는 멘토 수업 화면, 개설자는 개설 수업 화면에서 강의계획서를 본다.
    const mentor = (syllabus.teachers || []).some((one) => idText(one) === idText(ctx.user?._id));
    const tab = mentor || target.manager ? "mentoring" : "created";
    return {
      summary: `「${syllabus.classTitle}」 강의계획서에 ${changes.length}칸을 저장했습니다: ${changes.map((one) => one.name).join(", ")}.`,
      links: [{ kind: "page", title: openTitle(syllabus.classTitle, "openSyllabus"), path: coursePath(tab, syllabus) }],
      refresh: "syllabus",
    };
  },
  // 저장 뒤 다시 읽기(#879): 강의계획서를 다시 읽어 칸마다 저장한 값인지 본다.
  async verify(ctx, data) {
    const syllabus = await loadSyllabus(ctx, data.course);
    if (!syllabus) return { ok: false, note: "강의계획서를 찾지 못했습니다." };
    const info = syllabus.info || {};
    const off = data.entries.filter((one) => String(info[one.field] ?? "") !== String(one.value));
    return off.length ? { ok: false, note: `강의계획서 ${off.length}칸이 저장한 값과 다릅니다.` } : { ok: true };
  },
});

export default saveSyllabusInfo;
