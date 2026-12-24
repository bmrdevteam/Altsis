/**
 * 내가 담당 교사인 수업을 승인하거나 승인을 취소한다(#1159 P0-4). 확인 카드를 누른 뒤에만 저장한다.
 *
 * 수업 화면의 「승인」·「승인 취소」와 같은 controllers/syllabuses.confirm·cancelConfirm을 같은 사용자로 부른다.
 * 그 컨트롤러는 요청한 사람 본인의 담당 교사 칸(teachers[i].confirmed)만 바꾸므로, 다른 교사 대신 승인하는 길은 없다.
 * 승인하면 다른 담당 교사와(담당 교사가 아니면) 개설한 사람에게 「수업 승인」 알림이 가고,
 * 담당 교사가 모두 승인하면 수업 내용은 고칠 수 없고 수강신청·초대가 열린다. 카드에 이 둘을 적는다.
 * 승인 취소는 수강생이 한 명이라도 있으면 컨트롤러가 거절(SYLLABUS_ENROLLED_ALREADY)하므로 카드 전에 거른다.
 */

import { coursePath } from "../lib/screenPaths.js";
import { listParam, openTitle, say, sayDone, sayField, sayJoin, sayValue } from "../../core/say.js";
import { createHash } from "crypto";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { matchCourse } from "../lib/evaluationDraftTarget.js";

const MAX_COURSES = 20;
const COURSE_SCAN = 300;
const COURSE_FIELDS = "classTitle user teachers count season school";

const input = z
  .object({
    action: z.enum(["confirm", "cancel"]).describe("confirm 승인, cancel 승인 취소"),
    courses: z
      .array(z.string().trim().min(1).max(80))
      .max(MAX_COURSES)
      .optional()
      .describe("수업 이름(사용자가 말한 그대로). confirm에서 비우면 내 승인이 남은 수업 모두"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const pinOf = (parts) => createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 12);

/** 이번 학기 이 학교에서 내가 담당 교사인 수업. 시험에서는 ctx.deps.loadConfirmCourses. */
const loadMine = async (ctx) => {
  if (ctx.deps?.loadConfirmCourses) return ctx.deps.loadConfirmCourses();
  const { Syllabus } = await import("../../../models/index.js");
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const schoolId = ctx.school?._id || ctx.season?.school;
  const userId = ctx.user?._id;
  if (!ctx.academyId || !seasonId || !schoolId || !userId) return { error: "이번 학기 이 학교의 수업을 찾지 못했습니다." };
  const courses = await Syllabus(ctx.academyId)
    .find({ season: seasonId, school: schoolId, "teachers._id": userId })
    .select(COURSE_FIELDS)
    .sort({ classTitle: 1, _id: 1 })
    .limit(COURSE_SCAN)
    .lean();
  return { courses };
};

const myLine = (course, userId) => (course?.teachers || []).find((one) => idText(one) === idText(userId));
const othersLeft = (course, userId) => (course?.teachers || []).filter((one) => idText(one) !== idText(userId) && !one.confirmed);
const titleOf = (course) => String(course?.classTitle || "이름 없는 수업");

/** 말한 이름마다 내 담당 수업 하나로 정한다. 이름이 여럿에 맞으면 묻는다. */
const pickNamed = (courses, said) => {
  const picked = [];
  for (const name of said) {
    const hit = matchCourse(courses, "", name);
    if (hit.ambiguous) return { error: `${quoteWith(name, "은/는")} 여러 수업에 맞습니다: ${hit.ambiguous.slice(0, 8).map(titleOf).join(", ")}. 어느 수업인지 사용자에게 물으세요.` };
    if (!hit.course) {
      return {
        error: `「${name}」 이름의 수업 가운데 내가 담당 교사인 수업이 없습니다. 승인은 담당 교사 본인만 할 수 있고, 내가 개설만 한 수업은 담당 교사가 승인합니다. 내 담당 수업: ${courses.slice(0, 8).map(titleOf).join(", ") || "없음"}.`,
      };
    }
    if (!picked.some((row) => idText(row) === idText(hit.course))) picked.push(hit.course);
  }
  return { picked };
};

/** 카드와 저장이 같이 쓰는 판정. 바꿀 수업·건너뛸 수업·핀을 낸다. */
const sortOut = (courses, userId, action) => {
  const targets = [];
  const skipped = [];
  for (const course of courses) {
    const mine = myLine(course, userId);
    if (!mine) skipped.push(`${titleOf(course)}(담당 교사 아님)`);
    else if (action === "confirm" && mine.confirmed) skipped.push(`${titleOf(course)}(이미 승인함)`);
    else if (action === "cancel" && !mine.confirmed) skipped.push(`${titleOf(course)}(아직 승인 전)`);
    else if (action === "cancel" && Number(course.count) > 0) skipped.push(`${titleOf(course)}(수강생 ${Number(course.count)}명이 있어 승인 취소 불가)`);
    else targets.push(course);
  }
  const pin = pinOf(targets.map((course) => [idText(course), Boolean(myLine(course, userId)?.confirmed), Number(course.count) || 0]));
  return { targets, skipped, pin };
};

const plan = async (ctx, data) => {
  const mine = await loadMine(ctx);
  if (mine.error) return { error: mine.error };
  const courses = mine.courses || [];
  if (!courses.length) return { error: "이번 학기에 내가 담당 교사인 수업이 없습니다. 승인은 담당 교사 본인만 할 수 있습니다." };
  const said = (data.courses || []).map(String).filter(Boolean);
  if (data.action === "cancel" && !said.length) return { error: "승인을 취소할 수업 이름(courses)을 사용자에게 물으세요." };
  let chosen = courses;
  if (said.length) {
    const named = pickNamed(courses, said);
    if (named.error) return named;
    chosen = named.picked;
  } else {
    chosen = courses.filter((course) => !myLine(course, ctx.user?._id)?.confirmed);
    if (!chosen.length) return { same: true, summary: `이번 학기 내 담당 수업 ${courses.length}개는 모두 내가 이미 승인했습니다.` };
  }
  const { targets, skipped, pin } = sortOut(chosen, ctx.user?._id, data.action);
  if (!targets.length) {
    if (data.action === "cancel") return { error: `승인을 취소할 수업이 없습니다: ${skipped.join(", ")}.` };
    return { same: true, summary: `바꿀 수업이 없습니다: ${skipped.join(", ")}.` };
  }
  const confirm = data.action === "confirm";
  const fields = targets.map((course) => {
    const left = othersLeft(course, ctx.user?._id);
    // 값의 글자는 전과 같다(core/sayingCards.js의 틀). 수업 이름(이름표)은 사용자 자료라 그대로다.
    const value = !confirm ? sayValue("say.value.courseUnconfirm") : left.length ? sayValue("say.value.courseOthersLeft", { names: left.map((one) => one.userName).join(", ") }) : sayValue("say.value.courseLocks");
    return sayField(titleOf(course), value);
  });
  const locking = confirm ? targets.filter((course) => !othersLeft(course, ctx.user?._id).length).length : 0;
  const notes = [
    // 글자는 전과 같다(core/sayings.js의 틀). 조각마다 종류가 붙어 다른 언어 화면이 그 언어로 그린다.
    say(confirm ? "say.note.confirmNotifies" : "say.note.unconfirmNotifies").text,
    ...(locking ? [say("say.note.confirmLocks", { n: locking }).text] : []),
    ...(skipped.length ? [say("say.note.skipped", { list: skipped.join(", ") }).text] : []),
  ];
  const verb = confirm ? "승인" : "승인 취소";
  return {
    title: confirm ? "수업 승인" : "수업 승인 취소",
    summary: `내 담당 수업 ${targets.length}개를 ${verb}합니다: ${targets.map(titleOf).join(", ")}.${skipped.length ? ` 건너뜀: ${skipped.join(", ")}.` : ""}`,
    input: { action: data.action, courses: targets.map(idText) },
    pin,
    card: { fields: fields.slice(0, 12), note: sayJoin(notes, " ") },
  };
};

const syllabusApi = async (ctx) => ctx.deps?.syllabusControllers || (await import("../../../controllers/syllabuses.js"));

export default defineTool({
  name: "confirm_course", mcp: "off",
  label: "수업 승인",
  activity: "수업 승인을 준비하는 중",
  description:
    "이번 학기 내가 담당 교사인 수업을 승인(confirm)하거나 승인을 취소(cancel)합니다. 수업 화면의 「승인」과 같고 내 담당 교사 칸만 바뀝니다(다른 교사 대신 승인할 수 없음). confirm에서 courses를 비우면 내 승인이 남은 수업 모두. 수강생이 있는 수업은 승인 취소할 수 없습니다.",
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
    "내가 담당 교사인 수업 승인·승인 취소(수업 확인): confirm_course. 다른 교사의 승인이나 내가 개설만 한 수업의 승인은 대신할 수 없으니 그 교사에게 부탁하라고 말하세요. 양식 결재는 decide_approvals입니다.",
  ],
  // 수업 갈래(수업 화면, 「수업 승인」 같은 말)에만 싣는다. 보드 화면이 여는 결재 갈래에 실으면 보드 턴이 무거워진다.
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "course"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    if (result.same) return { read: true, summary: result.summary };
    return { summary: result.summary, title: result.title, input: result.input, pin: result.pin, card: result.card };
  },
  async commit(ctx, data, { pin } = {}) {
    const mine = await loadMine(ctx);
    if (mine.error) throw new AlterError("FORBIDDEN", 403, mine.error);
    const ids = (data.courses || []).map(String);
    const byId = new Map((mine.courses || []).map((course) => [idText(course), course]));
    const courses = ids.map((id) => byId.get(id)).filter(Boolean);
    if (courses.length !== ids.length) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드에 있던 수업 가운데 지금 내 담당이 아닌 수업이 있습니다. 다시 요청해 주세요.");
    const now = sortOut(courses, ctx.user?._id, data.action);
    if (now.targets.length !== courses.length || (pin && now.pin !== pin)) {
      throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 수업 승인 상태나 수강생 수가 바뀌었습니다. 다시 요청해 주세요.");
    }
    const api = await syllabusApi(ctx);
    const call = data.action === "confirm" ? api.confirm : api.cancelConfirm;
    const done = [];
    const failed = [];
    for (const course of courses) {
      try {
        await callController(call, {
          user: ctx.user,
          params: { _id: idText(course) },
          label: data.action === "confirm" ? "수업 승인" : "수업 승인 취소",
          forbidden: "이 수업의 담당 교사가 아니라 승인을 바꿀 수 없습니다.",
        });
        done.push(course);
      } catch (err) {
        failed.push(`${titleOf(course)}(${err?.message || "바꾸지 못함"})`);
      }
    }
    if (!done.length) throw new AlterError("TOOL_ERROR", 400, `바꾸지 못했습니다: ${failed.join(", ")}`);
    const verb = data.action === "confirm" ? "승인했습니다" : "승인을 취소했습니다";
    return {
      summary: sayDone(`${done.map((course) => `「${titleOf(course)}」`).join(", ")} 수업을 ${verb}.${failed.length ? ` 바꾸지 못한 수업: ${failed.join(", ")}.` : ""}`, data.action === "confirm" ? "say.done.courseConfirmed" : "say.done.courseUnconfirmed", { n: done.length, names: listParam(done.slice(0, 3).map(titleOf), done.length) }, failed.length > 0),
      links: done.slice(0, 3).map((course) => ({ kind: "page", title: openTitle(titleOf(course)), path: coursePath("mentoring", course) })),
      refresh: "syllabus",
      expect: { courses: done.map(idText) },
    };
  },
  // 저장 뒤 다시 읽기(#879): 내 담당 교사 칸이 요청대로인지 본다.
  async verify(ctx, data, done) {
    const ids = done?.expect?.courses || [];
    if (!ids.length) return null;
    const mine = await loadMine(ctx);
    if (mine.error) return { ok: false, note: mine.error };
    const want = data.action === "confirm";
    const wrong = ids.filter((id) => {
      const course = (mine.courses || []).find((row) => idText(row) === id);
      return !course || Boolean(myLine(course, ctx.user?._id)?.confirmed) !== want;
    });
    return wrong.length ? { ok: false, note: `수업 ${wrong.length}개의 내 승인 상태가 요청과 다릅니다.` } : { ok: true };
  },
});
