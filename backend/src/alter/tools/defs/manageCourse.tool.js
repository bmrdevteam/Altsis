/**
 * 이번 학기 내 수업을 운영한다: 학생을 수강생으로 초대하고, 수강정원·강의실을 바꾼다. 확인 카드를 누른 뒤에만 저장한다.
 *
 * 2026-12-12 피클 측정(#781 #782): 수업 화면에 「초대」 버튼과 수정 폼의 「수강정원」 칸이 있는데 Alter에는 닿는 도구가 없어,
 * "학생 한 명 추가해 줘"에 학기 전체 학생 수강신청 권한을 여는 카드를 냈고, "정원 25명으로"에는 직접 고치라고만 했다.
 * 저장은 화면과 같은 컨트롤러를 같은 사용자로 부른다. 초대는 controllers/enrollments.enroll(수업 화면 「초대」),
 * 정원·강의실은 controllers/syllabuses.updateV2(수업 수정 화면, 나머지 칸은 지금 값 그대로)라서
 * 정원 초과·시간 겹침·강의실 겹침·승인 전 수업·권한 규칙과 초대 알림이 화면과 같다.
 * 카드에 들어가는 까닭(이미 수강 중, 정원, 승인 전, 교사 수강신청 권한)은 코드가 먼저 세어 적는다.
 */
import { coursePath } from "../lib/screenPaths.js";
import { listParam, openTitle, say, sayAs, sayDone, sayField, sayParts, sayWord, wordIfEmpty } from "../../core/say.js";
import { createHash } from "crypto";
import { z } from "zod";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { AlterError } from "../../core/errors.js";
import { particle, quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { matchCourse } from "../lib/evaluationDraftTarget.js";
import { roomOnList } from "../lib/seasonLists.js";
import { planSubject, subjectRow, subjectText } from "../lib/courseSubject.js";
import { syllabusEditBlock } from "../lib/syllabusWrite.js";
import { ambiguousCandidates, candidatePool } from "../lib/candidates.js";
import { classroomClashError, commitBlocks, planCourseTime, sameTime, timePin } from "../lib/courseTime.js";
import { courseField, limitSay, peopleChange, peopleValue } from "../lib/courseCard.js";
import { commitCourseDelete, planCourseDelete } from "../lib/courseDelete.js";
import { otherEditsNote } from "../lib/courseEdits.js";

const MAX_INVITE = 30;
const COURSE_SCAN = 300;
const COURSE_FIELDS = "classTitle user teachers count limit classroom school season";
// 수업 수정 화면이 보내는 필수 칸. 바꾸는 칸 말고는 지금 값을 그대로 넘긴다.
const KEEP_FIELDS = ["classTitle", "time", "point", "classroom", "subject", "teachers", "info", "limit"];
// 칸 하나만 바꾸는 일: 저장할 칸, 입력 값 이름, 말할 이름.
const FIELD_EDITS = {
  limit: { field: "limit", arg: "limit", label: "수강정원" },
  classroom: { field: "classroom", arg: "classroom", label: "강의실" },
  rename: { field: "classTitle", arg: "title", label: "수업 이름" },
  subject: { field: "subject", arg: "subject", label: "교과목" },
};

const input = z
  .object({
    course: z.string().trim().min(1).max(80).describe("수업 이름(사용자가 말한 그대로)"),
    action: z.enum(["invite", "limit", "classroom", "time", "rename", "subject", "delete"]).describe("invite 수강생 초대, limit 수강정원, classroom 강의실, time 시간(요일·교시), rename 이름 바꾸기, subject 교과목, delete 수업 지우기. 한 번에 한 칸만 바꾸니 여러 칸이면 칸마다 따로 부르세요(한 카드에 묶임)"),
    students: z.array(z.string().trim().min(1).max(40)).max(MAX_INVITE).optional().describe("초대할 학생 이름"),
    limit: z.number().int().min(0).max(999).optional().describe("새 수강정원(0은 제한 없음)"),
    classroom: z.string().trim().max(40).optional().describe("새 강의실 이름(빈 글은 없음)"),
    periods: z.array(z.string().trim().min(1).max(20)).max(20).optional().describe("time: 바꾼 뒤 수업 시간 전체(예: [\"월 3교시\", \"수 4교시\"])"),
    title: z.string().trim().min(1).max(80).optional().describe("새 이름"),
    subject: z.string().trim().min(1).max(80).optional().describe("새 교과목"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const limitText = (limit) => (Number(limit) > 0 ? `${limit}명` : "제한 없음");

/** 이번 학기 내가 개설했거나 멘토인 수업(관리자는 학교 수업 전체)과 내 학기 권한. 시험에서는 ctx.deps.loadCourseTarget. */
const loadTarget = async (ctx) => {
  if (ctx.deps?.loadCourseTarget) return ctx.deps.loadCourseTarget();
  const { Registration, Syllabus } = await import("../../../models/index.js");
  const academyId = ctx.academyId;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = ctx.user?._id;
  const schoolId = ctx.school?._id;
  if (!academyId || !seasonId || !userId || !schoolId) return { error: "이번 학기 이 학교의 수업을 찾지 못했습니다." };
  const manager = isSchoolManager(ctx.user, schoolId);
  const filter = manager
    ? { season: seasonId, school: schoolId }
    : { season: seasonId, school: schoolId, $or: [{ user: userId }, { "teachers._id": userId }] };
  const [registration, courses] = await Promise.all([
    Registration(academyId).findOne({ season: seasonId, user: userId }).select("permissionSyllabusV2 permissionEnrollmentV2").lean(),
    Syllabus(academyId).find(filter).select(COURSE_FIELDS).sort({ classTitle: 1, _id: 1 }).limit(COURSE_SCAN).lean(),
  ]);
  return {
    manager,
    canEditSyllabus: Boolean(registration?.permissionSyllabusV2),
    canInvite: Boolean(registration?.permissionEnrollmentV2),
    courses,
  };
};

/** 그 수업의 지금 값 전체. 시험에서는 ctx.deps.loadSyllabus. */
const loadSyllabus = async (ctx, id) =>
  ctx.deps?.loadSyllabus ? ctx.deps.loadSyllabus(id) : (await import("../../../models/index.js")).Syllabus(ctx.academyId).findById(id).lean();

/** 그 학기 강의실 목록(학교 관리 > 학기 > 「강의실」 탭, 수업 수정 화면의 고르기 칸). 시험에서는 ctx.deps.loadSeasonRooms. */
const loadSeasonRooms = async (ctx, seasonId) => {
  if (ctx.deps?.loadSeasonRooms) return ctx.deps.loadSeasonRooms(seasonId);
  const { Season } = await import("../../../models/index.js");
  return (await Season(ctx.academyId).findById(seasonId).select("classrooms").lean())?.classrooms || [];
};

/** 이번 학기 학생 등록(이름으로 찾기)과 그 수업의 지금 수강생. 시험에서는 ctx.deps.loadRoster. */
const loadRoster = async (ctx, syllabus) => {
  if (ctx.deps?.loadRoster) return ctx.deps.loadRoster(syllabus);
  const { Enrollment, Registration } = await import("../../../models/index.js");
  const [students, enrolled] = await Promise.all([
    Registration(ctx.academyId).find({ season: syllabus.season, role: "student" }).select("user userId userName grade").limit(3000).lean(),
    Enrollment(ctx.academyId).find({ syllabus: syllabus._id }).select("student").lean(),
  ]);
  return { students, enrolledIds: (enrolled || []).map((row) => idText(row.student)) };
};

const pickCourse = (ctx, target, said) => {
  if (target.error) return { error: target.error };
  if (!target.courses.length) return { error: "이번 학기에 내가 개설했거나 멘토인 수업이 없습니다." };
  const picked = matchCourse(target.courses, "", said);
  if (picked.ambiguous) return { error: `이름이 맞는 수업이 여럿입니다: ${picked.ambiguous.slice(0, 8).map((row) => row.classTitle).join(", ")}. 어느 수업인지 사용자에게 물으세요.` };
  if (!picked.course) return { error: `「${said}」 이름의 내 수업을 찾지 못했습니다. 내 수업: ${target.courses.slice(0, 8).map((row) => row.classTitle).join(", ")}. 새로 여는 수업이면 create_course로 개설합니다(있는 다른 수업을 고치는 카드로 대신하지 마세요).` };
  return { course: picked.course };
};

const mentorOf = (course, userId) => (course?.teachers || []).some((one) => idText(one) === idText(userId));
const unconfirmed = (course) => (course?.teachers || []).some((one) => !one.confirmed);

/** 초대할 학생. 이름마다 이번 학기 학생 등록 하나로 정한다(동명이인이면 묻는다). */
const pickStudents = (students, enrolledIds, said) => {
  const chosen = [];
  const already = [];
  for (const name of said) {
    const text = String(name).trim();
    const exact = students.filter((row) => row.userName === text || row.userId === text);
    const hits = exact.length ? exact : students.filter((row) => squash(row.userName).includes(squash(text)));
    if (!hits.length) return { error: `${quoteWith(text, "은/는")} 이번 학기 학생 명단에 없습니다. 이름을 다시 확인해 달라고 사용자에게 물으세요.` };
    if (hits.length > 1) {
      const labels = hits.map((row) => `${row.userName}${row.grade ? `(${row.grade})` : ""}`);
      // 버튼 글은 이름 그대로 둔다(고른 이름이 다음 턴에 정확히 맞게). 학년은 설명으로, 같은 이름이면 아이디를 붙인다.
      const sameName = (row) => hits.filter((one) => one.userName === row.userName).length > 1;
      const options = hits.map((row) => ({
        label: sameName(row) ? `${row.userName} ${row.userId}` : row.userName,
        description: row.grade ? String(row.grade) : undefined,
      }));
      return { error: ambiguousCandidates(text, labels), candidatePool: candidatePool(text, labels, { options }) };
    }
    const [one] = hits;
    if (enrolledIds.includes(idText(one.user))) already.push(one.userName);
    else if (!chosen.some((row) => idText(row._id) === idText(one._id))) chosen.push(one);
  }
  return { chosen, already };
};

const pinOf = (parts) => createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 12);

const planInvite = async (ctx, target, course, data) => {
  if (!data.students?.length) return { error: "초대할 학생 이름(students)을 사용자에게 물으세요." };
  if (!mentorOf(course, ctx.user?._id) && !target.manager) {
    return { error: `${quoteWith(course.classTitle, "은/는")} 내가 멘토인 수업이 아니라 수강생을 초대할 수 없습니다. 멘토 선생님이나 학교 관리자가 초대합니다.` };
  }
  if (!target.canInvite) {
    return {
      error:
        "수강생 초대는 교사의 이번 학기 수강신청 권한이 열려 있어야 합니다. 지금 닫혀 있어 초대할 수 없습니다. 학교 관리자가 학기 설정에서 「수강신청 권한(교사)」을 열면 됩니다(교사에게만 적용, 학생 권한과 별개). 학생 수강신청 권한을 열면 모든 학생이 스스로 신청하게 되니 대신 권하지 마세요.",
    };
  }
  const syllabus = await loadSyllabus(ctx, course._id);
  if (!syllabus) return { error: "그 수업을 찾지 못했습니다." };
  const { students, enrolledIds } = await loadRoster(ctx, syllabus);
  // 없는 학생이면 그 말이 먼저다(#1476: 승인 전 수업이라는 거절만 하고 「없는학생99」가 명단에 없다는 말은 없었다).
  const picked = pickStudents(students || [], enrolledIds || [], data.students);
  if (picked.error) return { error: picked.error, candidatePool: picked.candidatePool };
  if (unconfirmed(course)) return { error: `${quoteWith(course.classTitle, "은/는")} 아직 승인되지 않은 수업이라 수강생을 초대할 수 없습니다. 멘토 선생님 승인이 먼저입니다.` };
  const alreadyLine = picked.already.length ? ` 이미 수강 중: ${picked.already.join(", ")}.` : "";
  if (!picked.chosen.length) return { error: `새로 초대할 학생이 없습니다.${alreadyLine}` };
  const count = Number(syllabus.count) || 0;
  const limit = Number(syllabus.limit) || 0;
  if (limit > 0 && count + picked.chosen.length > limit) {
    return {
      error: `수강생 ${count}명, 정원 ${limit}명이라 ${picked.chosen.length}명을 더 넣으면 정원을 넘습니다. 정원을 먼저 늘릴지(manage_course limit) 사용자에게 물으세요.${alreadyLine}`,
    };
  }
  const names = picked.chosen.map((row) => row.userName).join(", ");
  return {
    summary: sayParts(`「${syllabus.classTitle}」에 ${names} 학생을 수강생으로 초대합니다(지금 ${count}명 → ${count + picked.chosen.length}명, 정원 ${limitText(limit)}).${alreadyLine} ${say("say.note.inviteEffects").text}`,
      [["say.summary.courseInvite", { course: syllabus.classTitle, names, n: count, to: count + picked.chosen.length, limitSay: limitSay(limit) }], picked.already.length && ["say.note.alreadyEnrolled", { names: picked.already.join(", ") }], ["say.note.inviteEffects"]]),
    input: { course: idText(syllabus), action: "invite", students: picked.chosen.map((row) => idText(row._id)) },
    pin: pinOf([idText(syllabus), picked.chosen.map((row) => idText(row._id)).sort()]),
    card: {
      fields: [
        { label: "수업", value: syllabus.classTitle },
        { label: "초대할 학생", value: names },
        sayField("수강생", peopleChange(`${count}명 → ${count + picked.chosen.length}명`, count, count + picked.chosen.length), peopleValue(count)),
      ],
      note: say("say.note.inviteNotifies").text,
    },
  };
};

const planEdit = async (ctx, target, course, data) => {
  if (!target.canEditSyllabus) return { error: "이번 학기 강의계획서(수업 정보)를 고칠 권한이 없습니다. 권한은 학교 관리자가 정합니다." };
  const blocked = syllabusEditBlock({ syllabus: course, userId: ctx.user?._id, manager: target.manager, permitted: true });
  if (blocked) return { error: `${quoteWith(course.classTitle, "은/는")} ${blocked}` };
  const syllabus = await loadSyllabus(ctx, course._id);
  if (!syllabus) return { error: "그 수업을 찾지 못했습니다." };
  if (data.action === "time") return planCourseTime(ctx, syllabus, data.periods);
  if (data.action === "rename") return planRename(target, syllabus, data.title);
  if (data.action === "subject") return planSubject(ctx, syllabus, data.subject, pinOf);
  const count = Number(syllabus.count) || 0;
  if (data.action === "limit") {
    if (data.limit === undefined) return { error: "새 수강정원(limit, 0은 제한 없음)을 사용자에게 물으세요." };
    const before = Number(syllabus.limit) || 0;
    if (before === data.limit) return { error: `「${syllabus.classTitle}」의 정원은 이미 ${limitText(before)}입니다.` };
    if (data.limit > 0 && data.limit < count) return { error: `지금 수강생이 ${count}명이라 정원을 ${data.limit}명으로 줄일 수 없습니다(수강생 수 이상이어야 합니다).` };
    return {
      summary: sayAs(`「${syllabus.classTitle}」의 수강정원을 ${limitText(before)} → ${limitText(data.limit)}${particle(limitText(data.limit), "으로/로")} 바꿉니다(지금 수강생 ${count}명). 이 카드는 수강정원만 바꿉니다.`, "say.summary.courseLimit", { course: syllabus.classTitle, beforeSay: limitSay(before), afterSay: limitSay(data.limit), n: count }).text,
      input: { course: idText(syllabus), action: "limit", limit: data.limit },
      pin: pinOf([idText(syllabus), "limit", before, count]),
      card: { fields: [courseField(syllabus), sayField("수강정원", ...[data.limit, before].map((n) => (n > 0 ? peopleValue(n) : sayWord("say.word.noLimit"))))], note: say("say.note.enrolledNow", { n: count }).text },
    };
  }
  if (data.classroom === undefined) return { error: "새 강의실(classroom)을 사용자에게 물으세요." };
  const room = roomOnList(await loadSeasonRooms(ctx, syllabus.season), data.classroom);
  if (room.error) return { error: room.error };
  const before = String(syllabus.classroom || "");
  if (before === room.name) return { error: `「${syllabus.classTitle}」의 강의실은 이미 ${before || "없음"}입니다.` };
  const clash = await classroomClashError(ctx, syllabus, room.name);
  if (clash) return { error: clash };
  const shown = room.name || "없음";
  return {
    summary: sayAs(`「${syllabus.classTitle}」의 강의실을 ${before || "없음"} → ${shown}${particle(shown, "으로/로")} 바꿉니다.`, "say.summary.courseClassroom", { course: syllabus.classTitle, ...wordIfEmpty({ before, after: room.name }, "say.word.none") }).text,
    input: { course: idText(syllabus), action: "classroom", classroom: room.name },
    pin: pinOf([idText(syllabus), "classroom", before]),
    card: { fields: [courseField(syllabus), sayField("강의실", room.name || sayWord("say.word.none"), before || sayWord("say.word.none"))] },
  };
};

/** 수업 이름 바꾸기(#1159 47R). 수업 화면 「수정」의 이름 칸과 같은 저장(updateV2)이며 수강 신청에도 새 이름이 퍼진다. */
const planRename = (target, syllabus, title) => {
  if (!title) return { error: "새 수업 이름(title)을 사용자에게 물으세요." };
  if (title === syllabus.classTitle) return { error: `수업 이름은 이미 「${title}」입니다.` };
  const twin = target.courses.find((row) => idText(row) !== idText(syllabus) && squash(row.classTitle) === squash(title));
  return {
    summary: sayParts(`「${syllabus.classTitle}」 수업 이름을 ${quoteWith(title, "으로/로")} 바꿉니다(수강생 ${Number(syllabus.count) || 0}명의 수강 신청에도 새 이름이 들어감).${twin ? " 이번 학기에 같은 이름 수업이 이미 있습니다." : ""}`, [["say.summary.courseRename", { course: syllabus.classTitle, title, n: Number(syllabus.count) || 0 }], twin && ["say.note.sameNameExists"]]),
    input: { course: idText(syllabus), action: "rename", title },
    pin: pinOf([idText(syllabus), "rename", syllabus.classTitle]),
    card: { fields: [{ label: "수업 이름", value: title, before: syllabus.classTitle }], ...(twin ? { note: say("say.note.sameNameExists").text } : {}) },
  };
};

const plan = async (ctx, data) => {
  const target = await loadTarget(ctx);
  const picked = pickCourse(ctx, target, data.course);
  if (picked.error) return { error: picked.error };
  if (data.action === "delete") return planCourseDelete(target, await loadSyllabus(ctx, picked.course._id), ctx.user?._id);
  return data.action === "invite" ? planInvite(ctx, target, picked.course, data) : planEdit(ctx, target, picked.course, data);
};

const enrollmentApi = async (ctx) => ctx.deps?.enrollmentControllers || (await import("../../../controllers/enrollments.js"));
const syllabusApi = async (ctx) => ctx.deps?.syllabusControllers || (await import("../../../controllers/syllabuses.js"));

/** 수업 시간 저장: 카드의 칸 이름으로 블록을 다시 짓고 수업 수정 화면과 같은 updateV2를 부른다. */
const commitTime = async (ctx, syllabus, data, pin, link) => {
  if (pin && timePin(syllabus) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 수업 정보(시간·수강생·강의실)가 바뀌었습니다. 지금 값을 다시 보고 요청해 주세요.");
  const built = await commitBlocks(ctx, syllabus, data.periods || []);
  if (built.error) throw new AlterError("CHANGED_SINCE_CARD", 409, built.error);
  const body = Object.fromEntries(KEEP_FIELDS.map((key) => [key, syllabus[key]]));
  body.time = built.blocks;
  await callController((await syllabusApi(ctx)).updateV2, {
    user: ctx.user,
    params: { _id: idText(syllabus) },
    body,
    label: "수업 시간 바꾸기",
    forbidden: "이 수업 정보를 고칠 권한이 없습니다. 강의계획서 권한은 학교 관리자가 정합니다.",
  });
  return { summary: sayDone(`「${syllabus.classTitle}」의 수업 시간을 바꿨습니다.`, "say.done.courseTimeChanged", { course: syllabus.classTitle }), links: [link], refresh: "syllabus", expect: { syllabus: idText(syllabus) } };
};

const manageCourse = defineTool({
  name: "manage_course", mcp: "off",
  label: "수업 고치기",
  activity: "수업 정보를 준비하는 중",
  description:
    "이번 학기 내 수업(개설했거나 멘토인 수업)에 학생을 수강생으로 초대하거나(invite, 수업 화면의 「초대」와 같음), 수강정원(limit)·강의실(classroom)·수업 시간(time, 수강생 없는 수업만)·이름(rename)을 바꾸거나, 수강생 없는 수업을 지웁니다(delete). 이 수업만 바뀌고 학기 권한은 바뀌지 않습니다.",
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
  promptHints: [
    "한 수업의 학생 초대·수강정원·강의실·시간·이름·교과목 바꾸기: manage_course. 학기 수강신청 권한(change_setting)으로 대신하지 마세요.",
    // #1199: 기능이 없다고 하거나 학생 초대·강의실 같은 다른 일을 보기로 내밀었다. 화면에는 있다(수업 수정의 「교사」 칸).
    "수업 담당 교사 바꾸기·더하기는 Alter가 저장하지 않습니다. 수업 화면 「수정」의 「교사」 칸 옆 「수정」에서 교사를 고르고 저장합니다(그 수업 교사나 학교 관리자, 새 교사가 승인해야 승인 완료). 기능이 없다고 하거나 초대·강의실을 보기로 주지 마세요.",
  ],
  // 이 도구가 하지 않는 수업 일(routing/rules/notFor.js). 폐강을 정원 「제한 없음」 카드로 바꿔 치웠다(#797).
  // 새 수업 개설은 이제 create_course가 한다(#1159 P1-11). 없는 이름의 수업은 pickCourse가 create_course로 보낸다.
  // 지우기는 이제 delete가 한다(#1159 42R). 지우라는 말 없이 「폐강·닫기」만 시키면 그런 기능이 없다고 한다.
  notFor: [
    {
      asks: /^(?![^]*(?:삭제|지워|지우|없애|정원만|강의실만))[^]*(?:폐강|폐지|(?:수업|강좌|과목)(?:을|를)?\s*(?:닫아|닫고|문\s*닫))/,
      say:
        "수업 폐강(수강생을 둔 채 수업만 닫기)은 Altsis에 없는 기능이라 Alter가 하지 않습니다. 수업 자체를 지우려면 「지워 줘」로 다시 부탁하면 수강생이 없는 수업은 Alter가 확인 카드로 지우고, 수강생이 있는 수업은 수업 화면(수업 > 개설 수업 또는 담당 수업에서 그 수업 열기)의 「삭제」 버튼을 씁니다(수강생 평가도 함께 지워짐).",
    },
  ],
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "course"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    const followUp = otherEditsNote(ctx, data, result.input.course) || undefined; // 함께 준 다른 칸(#1968, lib/courseEdits.js)
    return { summary: result.summary, input: result.input, pin: result.pin, card: result.card, followUp, ...(result.input.action === "invite" ? {} : { target: `${result.input.course}:${result.input.action}` }) };
  },
  async commit(ctx, data, { pin } = {}) {
    const target = await loadTarget(ctx);
    const course = target.error ? null : target.courses.find((row) => idText(row) === String(data.course));
    if (!course) throw new AlterError("FORBIDDEN", 403, "이 수업을 고칠 권한이 없어졌거나 수업을 찾지 못했습니다.");
    const syllabus = await loadSyllabus(ctx, course._id);
    if (!syllabus) throw new AlterError("NOT_FOUND", 404, "그 수업을 찾지 못했습니다.");
    // 바로가기 단추 이름은 저장 뒤 이름이다(49R: 이름을 바꾼 뒤에도 옛 이름 「… 열기」가 남음).
    const linkTo = (title) => ({ kind: "page", title: openTitle(title), path: coursePath(mentorOf(syllabus, ctx.user?._id) || target.manager ? "mentoring" : "created", syllabus) });
    const link = linkTo(syllabus.classTitle);
    if (data.action === "invite") {
      const ids = (data.students || []).map(String);
      if (pin && pinOf([idText(syllabus), [...ids].sort()]) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드와 초대할 학생이 다릅니다. 다시 요청해 주세요.");
      const { students } = await loadRoster(ctx, syllabus);
      const byId = new Map((students || []).map((row) => [idText(row._id), row]));
      const api = await enrollmentApi(ctx);
      const done = [];
      const users = [];
      const failed = [];
      for (const id of ids) {
        const one = byId.get(id);
        if (!one) {
          failed.push("한 학생(학기 명단에서 빠짐)");
          continue;
        }
        try {
          await callController(api.enroll, {
            user: ctx.user,
            body: { syllabus: idText(syllabus), registration: id },
            label: "수강생 초대",
            forbidden: "수강생을 초대할 권한이 없습니다. 교사 수강신청 권한은 학교 관리자가 정합니다.",
          });
          done.push(one.userName);
          users.push(idText(one.user));
        } catch (err) {
          failed.push(`${one.userName}(${err?.message || "초대하지 못함"})`);
        }
      }
      if (!done.length) throw new AlterError("TOOL_ERROR", 400, `초대하지 못했습니다: ${failed.join(", ")}`);
      return {
        summary: sayDone(`「${syllabus.classTitle}」에 ${done.join(", ")} 학생을 수강생으로 초대했습니다.${failed.length ? ` 넣지 못한 학생: ${failed.join(", ")}.` : ""}`, "say.done.courseInvited", { course: syllabus.classTitle, names: listParam(done.slice(0, 5), done.length) }, failed.length > 0),
        links: [link],
        refresh: "syllabus",
        expect: { syllabus: idText(syllabus), users },
      };
    }
    if (data.action === "time") return commitTime(ctx, syllabus, data, pin, link);
    if (data.action === "delete") return commitCourseDelete(ctx, syllabus, pin, await syllabusApi(ctx));
    const edit = FIELD_EDITS[data.action];
    const before = data.action === "limit" ? [idText(syllabus), "limit", Number(syllabus.limit) || 0, Number(syllabus.count) || 0] : [idText(syllabus), data.action, String(syllabus[edit.field] || "")];
    if (pin && pinOf(before) !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 수업 정보가 바뀌었습니다. 지금 값을 다시 보고 요청해 주세요.");
    const body = Object.fromEntries(KEEP_FIELDS.map((key) => [key, syllabus[key]]));
    body[edit.field] = data[edit.arg];
    if (data.action === "subject") body.subject = await subjectRow(ctx, syllabus, data.subject);
    const api = await syllabusApi(ctx);
    await callController(api.updateV2, {
      user: ctx.user,
      params: { _id: idText(syllabus) },
      body,
      label: `${edit.label} 바꾸기`,
      forbidden: "이 수업 정보를 고칠 권한이 없습니다. 강의계획서 권한은 학교 관리자가 정합니다.",
    });
    const shown = data.action === "limit" ? limitText(data.limit) : data[edit.arg] || "없음";
    const to = data.action === "rename" ? quoteWith(shown, "으로/로") : `${shown}${particle(shown, "으로/로")}`;
    return { summary: sayDone(`「${syllabus.classTitle}」의 ${edit.label}${particle(edit.label, "을/를")} ${to} 바꿨습니다.`, `say.done.courseField.${data.action === "limit" && !(Number(data.limit) > 0) ? "limitNone" : data.action}`, { course: syllabus.classTitle, ...wordIfEmpty({ to: data.action === "limit" ? Number(data.limit) || 0 : String(data[edit.arg] || "") }, "say.word.none") }), links: [linkTo(body.classTitle)], refresh: "syllabus", expect: { syllabus: idText(syllabus) } };
  },
  // 저장 뒤 다시 읽기(#879): 수업을 다시 읽어 수강생·정원·강의실이 요청대로인지 본다.
  async verify(ctx, data, done) {
    const id = done?.expect?.syllabus;
    if (!id) return null;
    const syllabus = await loadSyllabus(ctx, id);
    if (done.expect.deleted) return syllabus ? { ok: false, note: "수업이 아직 남아 있습니다." } : { ok: true };
    if (!syllabus) return { ok: false, note: "수업을 다시 찾지 못했습니다." };
    if (data.action === "invite") {
      const { enrolledIds } = await loadRoster(ctx, syllabus);
      const miss = (done.expect.users || []).filter((user) => !(enrolledIds || []).includes(user)).length;
      return miss ? { ok: false, note: `초대한 학생 ${miss}명이 수강생 명단에 없습니다.` } : { ok: true };
    }
    if (data.action === "time") return sameTime(syllabus, data.periods || []) ? { ok: true } : { ok: false, note: "수업 시간이 요청과 다릅니다." };
    const edit = FIELD_EDITS[data.action];
    const now = data.action === "subject" ? subjectText(syllabus.subject) : String(syllabus[edit.field] || "");
    const same = data.action === "limit" ? Number(syllabus.limit) === Number(data.limit) : squash(now) === squash(data[edit.arg] || "");
    return same ? { ok: true } : { ok: false, note: `수업의 ${edit.label}${particle(edit.label, "이/가")} 요청과 다릅니다.` };
  },
});

export default manageCourse;
