/**
 * 알림의 제안을 눌러 시작한 턴이 이미 아는 사실: 누른 글의 본문과 날짜, 상담 일정의 시각과 학생.
 *
 * 사실을 넘기지 않으면 Alter가 그 글·일정을 도구로 다시 찾느라 모델을 더 부른다. 여기서 코드로 읽어 턴 앞에 싣는다.
 * 화면은 무엇을 눌렀는지(type·id)만 보내고, 볼 수 있는 사람인지는 서버가 화면과 같은 판정으로 다시 본다.
 * 날짜·시각처럼 코드가 정한 것만 사실(facts)이고, 남이 쓴 제목·본문은 자료 칸(data)이다.
 */
import { CalendarEvent } from "../../../models/index.js";
import { loadReadablePost } from "../../../services/livePostBoard.js";
import { logger } from "../../../log/logger.js";
import { koDateLabel, kstToday, MENTION_RES, resolveDate } from "../../core/koDates.js";
import { maskSensitiveText } from "../../core/safety.js";
import { zoneOf } from "../../core/time.js";
import { dataBlock } from "../../core/untrusted.js";
import { loadCourseEvaluations } from "./courseEvaluations.js";
import { notStartedLabels } from "./evaluationGaps.js";
import { noteToolRead } from "./externalGuard.js";
import { meetingStudentNote } from "./meetingPrep.js";
import { studentOf } from "./sharedAppointment.js";
import { allDayLabel, wallLabel } from "./wallTime.js";

const ID_RE = /^[a-f0-9]{24}$/i;
const TYPES = new Set(["post", "calendarEvent"]);
const BODY_CHARS = 3000;
const NONE = { facts: "", data: "" };

/** 요청 본문의 notice 값에서 쓸 수 있는 것만(alterAgent.js가 ctx.notice로 넣는다). */
export const noticeRefOf = (value) =>
  value && TYPES.has(value.type) && ID_RE.test(String(value.id || "")) ? { type: value.type, id: String(value.id) } : null;

const DAY_MS = 24 * 60 * 60 * 1000;
/** 이보다 먼 날짜는 연도 계산이 어긋났거나 지금 챙길 일이 아니다. */
const AHEAD_DAYS = 200;
const DATES_MAX = 6;

/**
 * 글에 적힌 날짜(「1월 5일」·「2027-01-05」) 가운데 오늘부터의 것(UTC 0시 ms). 제안을 보일지와 턴 앞 사실이 같은 셈을 쓴다.
 * 「오늘」·「내일」 같은 말은 세지 않는다: 인사말에도 나오고, 언제 쓴 글인지에 따라 날이 달라진다.
 * 글을 쓴 날(writtenAt)도 세지 않는다: 「2026-12-18 01:28 결과」처럼 쓴 때를 적은 것이지 일정이 아니다.
 */
export const upcomingDates = (text, now, zone, writtenAt) => {
  const today = kstToday(now, zone);
  const written = writtenAt ? kstToday(writtenAt, zone) : null;
  const found = MENTION_RES.flatMap(({ re, parts }) => [...String(text || "").matchAll(re)].map((m) => resolveDate(parts(m), today)));
  return [...new Set(found)].filter((t) => t != null && t !== written && t >= today && t <= today + AHEAD_DAYS * DAY_MS).sort((a, b) => a - b).slice(0, DATES_MAX);
};

/** 이 사람이 캘린더에서 보는 일정: 내 일정이거나, 지금 학교의 학교 일정. */
export const canSeeEvent = (event, user, schoolId) =>
  Boolean(event) && (String(event.user) === String(user?._id) || (event.scope === "school" && String(event.school) === String(schoolId || "")));

const quoted = (name, text) => dataBlock(name, maskSensitiveText(text).text.slice(0, BODY_CHARS), { notice: "" });

const postFacts = async (ctx, id, now) => {
  const { post, board } = await (ctx.deps?.loadReadablePost || loadReadablePost)(ctx.academyId, id, ctx.user, { lean: true });
  if (!post) return NONE;
  const body = `${post.title || ""}\n${post.content || ""}`;
  const dates = upcomingDates(body, now, zoneOf(ctx), post.createdAt).map(koDateLabel);
  noteToolRead({ name: "read_board_posts", untrustedOutput: true }, ctx, null);
  return {
    facts: `사용자가 새 글 알림에서 이 요청을 눌렀습니다. 글은 자료 칸 notice_post에 있으니 다시 찾지 마세요. 글에 나온 앞으로의 날짜(코드로 찾음): ${dates.join(", ") || "없음"}.`,
    data: quoted("notice_post", `보드: ${board?.name || ""}\n${body}`),
  };
};

const eventFacts = async (ctx, id) => {
  const load = ctx.deps?.loadEvent || ((eventId) => CalendarEvent(ctx.academyId).findById(eventId).lean());
  const event = await load(id);
  if (!canSeeEvent(event, ctx.user, ctx.school?._id)) return NONE;
  const when = event.isAllDay ? allDayLabel(event.start, ctx) : wallLabel(event.start, ctx);
  const name = studentOf(event.title);
  const scope = { academyId: ctx.academyId, schoolId: ctx.school?._id, seasonId: ctx.seasonId, user: ctx.user, registration: ctx.registration };
  const loadEvals = ctx.deps?.loadCourseEvaluations || loadCourseEvaluations;
  const all = name && scope.seasonId ? await loadEvals({ academyId: scope.academyId, schoolId: scope.schoolId, seasonId: scope.seasonId, userId: ctx.user._id }).catch(() => null) : null;
  const student = await meetingStudentNote(scope, { name, notStarted: notStartedLabels(all?.courses || []), loadEvals });
  noteToolRead({ name: "get_calendar", untrustedOutput: true, studentData: Boolean(student) }, ctx, student ? { summary: student } : null);
  return {
    facts: `사용자가 일정 알림에서 이 요청을 눌렀습니다. 일정은 자료 칸 notice_event에 있으니 다시 찾지 마세요. 시각(코드로 찾음): ${when}.${student ? ` ${student}.` : ""}`,
    data: quoted("notice_event", `${event.title || ""}\n${event.description || ""}`),
  };
};

/** @returns {Promise<{ facts: string, data: string }>} 누른 알림이 없거나 볼 수 없으면 빈 글 */
export const loadNoticeFacts = async (ctx, now = new Date()) => {
  const ref = ctx?.notice;
  if (!ref) return NONE;
  try {
    return ref.type === "post" ? await postFacts(ctx, ref.id, now) : await eventFacts(ctx, ref.id);
  } catch (err) {
    logger.error(`alter notice facts: ${err.message}`);
    return NONE;
  }
};
