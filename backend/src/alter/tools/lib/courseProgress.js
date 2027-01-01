/**
 * 다음 차시 자료를 쓸 때 그 수업이 어디까지 왔는지(진도)를 턴 앞 사실로 준다.
 *
 * "다음 2학년 과학 수업 지도안 써 줘. 지난 시간에 이어서"에 Alter는 그 수업에서 실제로 한 일을 보지 못했다.
 * 지난 수업 기록 가드(classRecordGuard)는 "지난 시간 … 관찰했다"처럼 결과를 말할 때만, 평가 표 글만 읽었고,
 * 수업 보드에 올린 글·활동(무엇을 언제 했고 학생들이 어디서 많이 틀렸는지)과 수업계획서는 보지 않았다.
 * 그래서 지도안은 진도와 상관없는 일반 차시가 됐다(네 기둥 평가: "지난 수업 기록·진도에 맞춘 자료" 닿지 않음).
 * 진도는 모델이 도구를 골라 찾게 두지 않고, 요청에 수업과 이어 쓰기가 보이면 코드가 읽어 학생 이름 없이 건넨다.
 *
 * 읽는 것: 그 수업의 수업계획서(단원·성취기준·평가 계획), 수업 보드의 최근 활동(제출 수·퀴즈 평균·많이 틀린 문항),
 * 수업 교사가 올린 최근 글, 평가 표의 활동 기록(판단 칸 제외). 모두 반 단위 사실이고 학생 이름은 넣지 않는다.
 */

import { readLine } from "../../core/sayLine.js";
import { logger } from "../../../log/logger.js";
import { conn } from "../../../_database/mongodb/index.js";
import { AltForm, AltSheetRow, Board, Post, Syllabus } from "../../../models/index.js";
import { clipWords } from "../../core/text.js";
import { courseInMessage, recordLines } from "./classRecordGuard.js";
import { coursePlanText, loadSeasonForCourses, syllabusFields } from "./coursePlan.js";
import { loadCourseEvaluations } from "./courseEvaluations.js";
import { digestResponses } from "./responseDigest.js";
import { wallParts } from "./wallTime.js";

// 이어 쓰기: 다음 차시를 지난 수업에 잇는 말.
const PROGRESS_RE =
  /(다음\s*(차시|시간|수업|주\s*수업)|이어\s*(서|지는|가|갈|받)|진도|지난\s*(시간|수업|차시|주)|저번\s*(시간|수업|차시)|앞\s*차시|이번\s*주\s*수업)/;
// 수업 자료: 지도안·학습지·퀴즈처럼 수업에 쓰는 글.
const MATERIAL_RE = /(지도안|계획안|수업\s*(계획|안|자료|설계|준비|흐름)|교수\s*학습|학습지|활동지|형성\s*평가|퀴즈|발문|자료|차시|lesson)/i;

const COURSE_SCAN = 200;
const FORM_SCAN = 4;
const POST_SCAN = 4;
const ROW_SCAN = 800;
const SKIP = new Set(["content", "approval", "circulation", "aiChat"]);

/** 진도가 답에 쓸모 있는 요청인가: 이어 쓰기와 수업 자료(또는 진도라는 말). */
export const asksCourseProgress = (message = "") => {
  const text = String(message || "");
  return PROGRESS_RE.test(text) && (MATERIAL_RE.test(text) || /진도/.test(text));
};

const idOf = (value) => String(value?._id ?? value ?? "");
const plainText = (html) =>
  String(html || "")
    .replace(/<[^<>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const dayOf = (value, zone) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const day = wallParts(date, zone).date;
  return `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`;
};

/** 활동 한 줄: 날짜, 이름, 제출 수, 퀴즈 평균과 가장 많이 틀린 문항(문항 이름까지). */
export const activityProgressLine = ({ form, rows = [], enrolled = 0, at = undefined }) => {
  const people = new Set(rows.map((row) => String(row?._respondent ?? row?._respondentId ?? ""))).size;
  const parts = [`${dayOf(form.createdAt, at) ? `${dayOf(form.createdAt, at)} ` : ""}「${clipWords(form.title, 40)}」`];
  parts.push(`제출 ${people}${enrolled ? `/${enrolled}` : ""}명`);
  if (rows.length) {
    const digest = digestResponses({ form, rows: rows.map((row) => ({ ...row, data: row.data || {} })), textCap: 0 });
    if (digest.quiz?.total) {
      const hard = digest.quiz.hardest;
      const field = hard ? (form.fields || [])[hard.number - 1] : null;
      parts.push(`퀴즈 평균 ${digest.quiz.avg}/${digest.quiz.total}점`);
      if (field && hard.right < digest.respondents) {
        parts.push(`가장 많이 틀린 문항 「${clipWords(field.label, 50)}」(맞힌 사람 ${hard.right}/${digest.respondents})`);
      }
    }
  }
  const asked = (form.fields || [])
    .filter((field) => field.permission !== "owner" && !SKIP.has(field.type) && field.label)
    .slice(0, 3)
    .map((field) => clipWords(field.label, 40));
  if (asked.length) parts.push(`문항: ${asked.join(" / ")}`);
  return parts.join(" · ");
};

/**
 * 진도 사실 글. No DB.
 * @param {{ title: string, plan?: string, activities?: string[], posts?: object[], records?: string[] }} args
 */
export const courseProgressNote = ({ title, plan = "", activities = [], posts = [], records = [], at = undefined }) => {
  if (!plan && !activities.length && !posts.length && !records.length) {
    return `「${title}」 진도: 수업계획서·수업 보드 활동·글·평가 표 기록이 모두 비어 있어 지난 수업에서 무엇을 했는지 알 수 없습니다. 자료를 쓸 때 이 점을 한 줄로 밝히고, 지난 시간 내용을 지어내지 마세요.`;
  }
  const lines = [`「${title}」 진도(코드가 이 수업의 계획서·수업 보드·평가 표에서 읽은 사실, 학생 이름 없음):`];
  if (plan) lines.push(`- 수업계획서: ${plan}`);
  if (activities.length) lines.push(`- 수업 보드 최근 활동(새 것부터): ${activities.join(" ; ")}`);
  if (posts.length) {
    lines.push(
      `- 수업 보드 최근 글(새 것부터): ${posts
        .map((post) => `${dayOf(post.createdAt, at) ? `${dayOf(post.createdAt, at)} ` : ""}「${clipWords(post.title, 40)}」${post.text ? ` ${clipWords(post.text, 100)}` : ""}`)
        .join(" ; ")}`
    );
  }
  if (records.length) lines.push(`- 평가 표의 수업 활동 기록: ${records.map((line) => line.replace(/^-\s*/, "")).join(" ; ")}`);
  lines.push(
    "다음 차시 자료는 가장 최근 활동·글 다음 단계에서 시작하고, 계획서 단원을 따르며, 많이 틀린 문항의 개념은 도입이나 확인 문항에서 다시 짚으세요. 여기 없는 지난 수업 내용은 지어내지 말고, 학생 이름은 쓰지 않습니다."
  );
  return lines.join("\n");
};

/** 수업 보드의 최근 활동·교사 글을 읽는다. */
const loadBoardProgress = async (academyId, syllabus, at) => {
  const boards = await Board(academyId)
    .find({ syllabus: syllabus._id, isActive: { $ne: false } })
    .select("_id")
    .limit(10)
    .lean();
  if (!boards.length) return { activities: [], posts: [] };
  const boardIds = boards.map((board) => board._id);
  const teacherIds = (syllabus.teachers || []).map((teacher) => idOf(teacher));
  const [forms, posts] = await Promise.all([
    AltForm(academyId)
      .find({ board: { $in: boardIds }, isActive: true, isDraft: { $ne: true } })
      .select("title fields settings createdAt")
      .sort({ createdAt: -1 })
      .limit(FORM_SCAN)
      .lean(),
    Post(academyId)
      .find({ board: { $in: boardIds }, isActive: { $ne: false }, isDraft: { $ne: true }, author: { $in: (syllabus.teachers || []).map((teacher) => teacher._id) } })
      .select("title content createdAt author")
      .sort({ createdAt: -1 })
      .limit(POST_SCAN)
      .lean(),
  ]);
  const rows = forms.length
    ? await AltSheetRow(academyId)
        .find({ form: { $in: forms.map((form) => form._id) }, isDraft: { $ne: true }, isActive: { $ne: false } })
        .select("form _respondent _respondentId data")
        .limit(ROW_SCAN)
        .lean()
    : [];
  const enrolled = Number(syllabus.count) || 0;
  const activities = forms
    .filter((form) => (form.fields || []).some((field) => field.permission !== "owner" && !SKIP.has(field.type)))
    .map((form) => activityProgressLine({ form, rows: rows.filter((row) => idOf(row.form) === idOf(form)), enrolled, at }));
  return {
    activities,
    posts: posts
      .filter((post) => teacherIds.includes(idOf(post.author)))
      .map((post) => ({ title: post.title, createdAt: post.createdAt, text: plainText(post.content) })),
  };
};

/**
 * 요청에 내 수업과 이어 쓰기가 보이면 진도 사실을 읽는다. 아니면 빈 결과.
 * @returns {Promise<{ note: string, step: string, records: string[] }>}
 */
export const loadCourseProgressNote = async (ctx, message) => {
  const none = { note: "", step: "", records: [] };
  if (!asksCourseProgress(message)) return none;
  const schoolId = ctx?.school?._id;
  const seasonId = String(ctx?.seasonId || ctx?.season?._id || "");
  const userId = ctx?.user?._id;
  if (!ctx?.academyId || !schoolId || !seasonId || !userId) return none;
  if (typeof ctx.loadCourseProgress === "function") return (await ctx.loadCourseProgress(message)) || none;
  // 연결 없는 학원(단위 시험 등)에서는 DB를 부르지 않는다.
  if (!conn[ctx.academyId]) return none;
  try {
    const courses = await Syllabus(ctx.academyId)
      .find({ season: seasonId, school: schoolId, "teachers._id": userId })
      .select("classTitle info teachers count")
      .limit(COURSE_SCAN)
      .lean();
    const title = courseInMessage(courses.map((row) => row.classTitle), message);
    const syllabus = title ? courses.find((row) => row.classTitle === title) : null;
    if (!syllabus) return none;
    const season = await loadSeasonForCourses(ctx);
    const plan = coursePlanText(syllabus.info, syllabusFields(season), 500);
    const [board, evaluations] = await Promise.all([
      loadBoardProgress(ctx.academyId, syllabus, ctx),
      (ctx.loadCourseEvaluations || loadCourseEvaluations)({
        academyId: ctx.academyId,
        schoolId,
        seasonId,
        userId,
        course: title,
        includeText: true,
      }).catch(() => null),
    ]);
    const records = evaluations?.detail ? recordLines(evaluations.students || []) : [];
    const note = courseProgressNote({ title, plan, activities: board.activities, posts: board.posts, records, at: ctx });
    const found = board.activities.length + board.posts.length;
    return {
      note,
      step: readLine(`「${title}」 진도 확인: 계획서${plan ? " 있음" : " 없음"}, 최근 활동·글 ${found}개, 수업 기록 ${records.length}건`, plan ? "think.progressPlan" : "think.progressNoPlan", { title, found, records: records.length }),
      records,
    };
  } catch (err) {
    logger.error(`alter course progress: ${err.message}`);
    return none;
  }
};
