/**
 * 본인 개인 캘린더에 일정 하나를 만든다. 확인 카드를 누른 뒤에만 저장한다.
 * 학교 일정과 다른 사람의 캘린더에는 쓰지 않는다.
 */

import { tableOnlyRefusal } from "../../core/tableAsk.js";
import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { particle } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { listPersonalCalendarEvents } from "../lib/personalCalendar.js";
import { clashNote } from "../lib/timeClash.js";
import { schoolTimeFill } from "../lib/afterSchool.js";
import { lengthWords, saidEndTime } from "../../core/endWords.js";
import { logger } from "../../../log/logger.js";
import { allDayDate, DATE_RE, MEMO_MAX, memoNote, wallDateTime, wallParts, TIME_RE, zoneOpt } from "../lib/wallTime.js";
import { eventLabel } from "../lib/personalEventPlan.js";
import { planRepeat, repeatInput, repeatLabel, weekendDaysOf } from "../lib/eventRepeat.js";
import { controllerUser, isGenericCalendarName, loadAssignableCalendars, pickCalendar, schoolIdOf } from "../lib/eventAccess.js";
import { canWriteSchoolCalendar } from "../../policy/calendarAccess.js";
import { callController } from "../lib/controllerCall.js";
import { loadSeasonEnd } from "../lib/remainingClasses.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { planAlert, REMIND_CHOICES } from "../lib/eventAlerts.js";
import { readCalendarEvent, sameInstant } from "../lib/savedRead.js";
import { saidField, say, sayAs, sayField, sayJoin } from "../../core/say.js";

const DATE = z.string().regex(DATE_RE, "날짜는 YYYY-MM-DD 형식입니다.");
const TIME = z.string().regex(TIME_RE, "시각은 HH:mm 형식입니다.");

const input = z
  .object({
    title: z.string().trim().min(1, "일정 제목이 필요합니다.").max(100, "일정 제목은 100자까지입니다."),
    date: DATE,
    endDate: DATE.optional().describe("여러 날 일정의 마지막 날"),
    startTime: TIME.optional(),
    endTime: TIME.optional(),
    memo: z.string().max(MEMO_MAX, `메모는 ${MEMO_MAX}자까지입니다.`).optional(),
    // 시각은 코드가 학교 시간표 양식에서 채운다(lib/afterSchool.js schoolTimeFill).
    timeWord: z.string().trim().max(20).optional().describe("시각 대신 말한 학교 시간(점심시간·방과 후·5교시)"),
    repeat: repeatInput.optional(),
    // 0은 일정 시작 알림, 그 밖은 리마인더(화면 선택지만, lib/eventAlerts.js).
    remindBefore: z.number().int().min(0).max(REMIND_CHOICES[REMIND_CHOICES.length - 1]).optional().describe("알림 0시작·15·30·60·1440분 전"),
    calendar: z.string().trim().min(1).max(40).optional().describe("넣을 내 캘린더(분류) 이름"),
    // "school"은 신원 인자라 모델 인자에서 지워진다(core/safety.js IDENTITY_ARG_KEYS). 그래서 schoolEvent.
    schoolEvent: z.boolean().optional().describe("학교 일정으로(학교 관리자만)"),
  })
  .strict();

/**
 * 저장할 값. 카드를 만들 때와 누를 때 같은 계산을 한다. 날짜가 틀리면 사용자에게 보일 문구를 돌려준다.
 * 반복의 끝 날짜(학기 끝 기본값)와 요일에 맞춘 첫 날짜는 propose가 입력에 채워 두므로, 여기서는 기본값을 쓰지 않는다.
 */
/** 학교 일정(학교 캘린더)을 말한 요청. */
const SCHOOL_EVENT_RE = /(학교\s*(?:일정|캘린더|달력|행사|전체)|학사|전교|전체\s*일정|학년\s*일정|공식\s*일정|모든\s*학생)/;

/**
 * 학교 일정은 요청이 학교 일정을 말했을 때만 둔다. 같은 대화에서 반복 일정을 다시 부탁했더니 모델이 요청에
 * 없던 schoolEvent를 켜 학교 일정 카드를 냈다(2026-12-12 측정, 카드 취소). 요청 글이 없으면(시험·카드 재생성) 그대로 둔다.
 */
export const keepSchoolEventAsked = (input, userMessage) => {
  if (!input?.schoolEvent || typeof userMessage !== "string" || !userMessage.trim()) return input;
  const text = userMessage;
  const namedCalendar = input.calendar && text.includes(String(input.calendar).trim());
  if (SCHOOL_EVENT_RE.test(text) || namedCalendar) return input;
  const { schoolEvent: _school, ...rest } = input;
  return rest;
};

export const plan = ({ title, date, endDate, startTime, endTime, memo, repeat, remindBefore, schoolEvent }, at) => {
  if (endDate && endDate < date) return { error: "INVALID_INPUT", summary: "마지막 날이 첫날보다 이릅니다." };
  const lastDate = endDate || date;
  if (repeat && lastDate !== date) {
    return { error: "INVALID_INPUT", summary: "반복 일정은 하루 안의 일정만 넣을 수 있습니다(캘린더 화면도 같습니다). 여러 날이면 반복 없이 넣으세요." };
  }
  let start;
  let end;
  let isAllDay = false;
  if (!startTime) {
    if (endTime) return { error: "INVALID_INPUT", summary: "끝 시각만 있고 시작 시각이 없습니다." };
    start = allDayDate(date);
    end = allDayDate(lastDate);
    if (!start || !end) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    isAllDay = true;
  } else {
    start = wallDateTime(date, startTime, at);
    if (!start) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    // 끝 시각이 없으면 하루 일정은 한 시간, 여러 날 일정은 마지막 날 같은 시각까지.
    end = endTime || lastDate !== date ? wallDateTime(lastDate, endTime || startTime, at) : new Date(start.getTime() + 60 * 60 * 1000);
    if (!end) return { error: "INVALID_INPUT", summary: "없는 날짜입니다." };
    if (end <= start) return { error: "INVALID_INPUT", summary: "끝 시각이 시작 시각보다 늦어야 합니다." };
  }
  let recurrence = null;
  if (repeat) {
    const rule = planRepeat(repeat, date, "", at);
    if (rule.error) return rule;
    recurrence = rule.recurrence;
  }
  const alert = planAlert(remindBefore, isAllDay);
  if (alert?.error) return alert;
  const label = eventLabel({ start, end, isAllDay }, at);
  const repeatText = recurrence ? repeatLabel(recurrence, start, at) : "";
  return {
    title,
    start,
    end,
    isAllDay,
    description: memo || "",
    recurrence,
    // 카드의 "알림" 칸과 저장이 같은 값을 쓴다(#769: 시작 알림은 scheduleStart, 리마인더는 reminder).
    reminder: alert ? alert.reminder : null,
    scheduleStart: alert ? alert.scheduleStart : null,
    scope: schoolEvent ? "school" : "personal",
    label: repeatText ? `${label}, ${repeatText}` : label,
    when: label,
    repeatText,
    remindText: alert ? alert.text : "",
    extras: alert ? ` 알림: ${alert.text}.` : "",
  };
};

/**
 * 사용자가 끝 시각을 말하지 않았는데 카드에 끝 시각이 잡혔으면 모델에게 알리는 한 줄(카드에는 싣지 않는다).
 * 2026-12-12 재측정: 이 사실을 답 뒤에 코드가 덧붙여 "다르면 알려 주세요"가 두 번 나왔다. 답을 쓰는 모델이
 * 처음부터 알고 함께 말하게 한다. 학교 시간표 양식에서 끝 시각을 가져왔으면 그것은 출처가 있는 값이라 뺀다.
 */
const guessedEnd = (ctx, next, after, data) => {
  // 여러 날 일정은 끝 시각을 마지막 날 같은 시각으로 잡지 않고 카드에 날짜까지 적으므로 길이로 말하지 않는다.
  if (next.isAllDay || data?.endDate || after?.endTime || saidEndTime(ctx?.userMessage)) return "";
  const minutes = Math.round((next.end.getTime() - next.start.getTime()) / 60000);
  if (minutes <= 0) return "";
  return `카드에 든 「${next.title}」 끝 시각은 사용자가 말하지 않아 ${lengthWords(minutes)}(${wallParts(next.end, ctx).time}까지)입니다. 답에서 이 길이를 말하고, 다르면 끝 시각을 알려 달라고 하세요.`; // 「잡았습니다」라 적으면 답이 카드 전에 끝난 일처럼 옮겼다(daybrief r12)
};

const sameTitle = (a, b) => String(a || "").replace(/\s+/g, " ").trim() === String(b || "").replace(/\s+/g, " ").trim();

/** 같은 시각에 같은 이름의 본인 일정이 이미 있으면 카드에 알린다. 못 읽으면 알리지 않는다. */
export const DUPLICATE_NOTE = ` ${say("say.note.duplicateEvent").text}`;

const hasSameEvent = async (ctx, next) => {
  if (!ctx?.academyId || !ctx?.user?._id) return false;
  try {
    const load = ctx.listPersonalEvents || listPersonalCalendarEvents;
    const events = await load(ctx.academyId, ctx.user._id, next.start, next.end, zoneOpt(ctx));
    return (events || []).some(
      (event) =>
        sameTitle(event.title, next.title) &&
        (next.isAllDay
          ? event.isAllDay === true
          : event.isAllDay !== true && new Date(event.start).getTime() === next.start.getTime())
    );
  } catch (err) {
    logger.error(`alter create_calendar_event duplicate check: ${err.message}`);
    return false;
  }
};

/**
 * 이번 말에 없는 제목으로, 이미 있는 일정과 똑같은 일정을 만들려는 것은 앞서 저장한 일정을 다시 넣는 것이다
 * (2026-12-26 fd-marker-history: 「모레 학년 협의도 넣어 줘」 카드에 이미 저장한 학부모 상담이 함께 들어감).
 */
const flat = (text) => String(text || "").replace(/\s+/g, "");
const againUnasked = (ctx, title, inCalendar) => {
  const said = flat(ctx.userMessage ?? ctx.message);
  if (!said || said.includes(flat(title))) return false;
  // 캘린더에 있거나, 앞 대화에서 카드를 눌러 저장한 답에 그 제목이 있다(그 뒤에 시각을 옮겼으면 캘린더의 시각은 다르다).
  if (!inCalendar && !flat(ctx.savedCards).includes(flat(title))) return false;
  // 「아까 그 일정 한 번 더 넣어 줘」처럼 정말 부탁한 것일 수 있어 한 턴에 제목마다 한 번만 돌려보낸다.
  const told = ctx.turnFacts?.savedEventsTold || [];
  if (told.includes(title)) return false;
  if (ctx.turnFacts) ctx.turnFacts.savedEventsTold = [...told, title];
  return true;
};
const ALREADY_SAVED = "이미 저장된 일정이라 카드에 넣지 않았습니다. 저장된 것이 맞으니 저장되지 않았다고 말하지 말고, 이번 말에서 부탁한 일정만 카드로 내세요. 이번 말이 이 일정을 한 번 더 넣어 달라는 것이면 다시 부르세요.";

/** 학교 일정은 학교 사람 모두에게 보인다. 학교 알림은 Alter가 보내지 않는다(학교 전체에 닿는 전송이라 화면에서만). */
const SCHOOL_NOTE = ` ${say("say.note.schoolEvent").text}`;

/** 이름으로 고른 캘린더. 없으면 null, 못 고르면 { error, summary }. */
const resolveCalendar = async (ctx, data) => {
  if (!data.calendar) return null;
  const calendars = await loadAssignableCalendars(ctx, { school: data.schoolEvent === true });
  // 만든 분류가 하나도 없으면 고를 것이 없다. 실패로 끝내지 않고 기본 캘린더에 넣는다(카드가 그렇게 말한다).
  if (!calendars.length) return null;
  return pickCalendar(calendars, data.calendar);
};

/** calendar를 말했지만 기본 캘린더에 넣을 때 카드에 붙일 말. */
const defaultCalendarNote = (data, calendar) =>
  data.calendar && !calendar && !isGenericCalendarName(data.calendar)
    ? ` ${say("say.note.noCategory", { name: data.calendar }).text}`
    : "";

/** 반복의 끝 날짜(말하지 않으면 학기 끝)와 요일에 맞춘 첫 날짜를 입력에 채운다. 카드와 저장이 같은 값을 쓴다. */
const fillRepeat = async (ctx, data) => {
  if (!data.repeat) return { data };
  let seasonEnd = "";
  if (!data.repeat.until) {
    try {
      seasonEnd = await (ctx.loadSeasonEnd || loadSeasonEnd)(ctx);
    } catch (err) {
      logger.error(`alter create_calendar_event season end: ${err.message}`);
    }
  }
  const rule = planRepeat(data.repeat, data.date, seasonEnd, ctx);
  if (rule.error) return rule;
  const repeat = { ...data.repeat, ...(rule.until ? { until: rule.until } : {}) };
  const notes = [];
  if (rule.moved) notes.push(`${data.date}${particle(data.date, "은/는")} 반복 요일이 아니라 카드의 첫 회차는 ${rule.first}입니다.`);
  if (!data.repeat.until) {
    notes.push(rule.until ? `반복 끝 날짜는 사용자가 말하지 않아 카드에 학기 끝(${rule.until})까지로 들어 있습니다.` : "반복 끝 날짜가 없어 끝 없이 반복합니다.");
  }
  return { data: { ...data, date: rule.first, repeat }, note: notes.length ? `${notes.join(" ")} 답에서 이것을 말하세요.` : "" };
};

const createCalendarEvent = defineTool({
  name: "create_calendar_event", mcp: "off",
  label: "일정 추가",
  description:
    "내 캘린더에 일정을 추가합니다(여러 날·반복·미리 알림·캘린더 고르기, 학교 관리자는 학교 일정).",
  input,
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "calendar",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    // 본인 일정만 다루므로 학생 모드에서도 쓴다(학교 일정은 학교 관리자만, propose가 거른다).
    studentAllowed: true,
    requiredRoles: ["owner", "admin", "manager", "teacher", "student"],
    costTier: "low",
  },
  // 카드 전 말투는 턴 결과 상태와 대조(agent/outcomeCheck.js)가, 남의 일정은 인자가 없어 못 만든다. 그래서 그 안내 줄은 뺐다(6단계).
  promptHints: [
    "본인 일정은 create_calendar_event, 알림은 create_reminder. 날짜 YYYY-MM-DD, 시각 한국 시간 HH:mm, 내일 같은 말은 지금 시각으로 계산. 시각 없는 일정은 종일. 여러 날은 endDate, 매주·매일·매달은 repeat 한 번으로(날마다 따로 만들지 마세요).",
  ],
  // 일정 쓰기 도구는 일정 말이 나온 턴에만 싣는다(routing/rules/intent.js boardWorkFamilies의 schedule 갈래).
  include: (deps) => wantsBoardWork(deps, "schedule"),
  async propose(ctx, input) {
    const tableOnly = tableOnlyRefusal(ctx.taskRequest || ctx.userMessage || ctx.message);
    if (tableOnly) return tableOnly;
    let data = keepSchoolEventAsked(input, ctx.userMessage ?? ctx.message);
    const first = plan(data, ctx);
    if (first.error) return first;
    if (data.schoolEvent && !canWriteSchoolCalendar(ctx.user, schoolIdOf(ctx))) {
      return { error: "FORBIDDEN", summary: "학교 일정은 학교 관리자만 넣을 수 있습니다. 개인 일정으로 넣을지 사용자에게 물으세요." };
    }
    // "점심시간", "방과 후", "5교시"처럼 학교 시간 말로 부른 일정은 학교 시간표 양식의 시각을 코드가 채운다.
    const after = await schoolTimeFill(ctx, data);
    if (after && !after.startTime) return { error: "NEEDS_TIME", summary: after.summary, ...(after.redo ? { redo: true } : {}) };
    const { timeWord: _word, ...rest } = data;
    data = rest;
    if (after) {
      data = { ...data, startTime: after.startTime, ...(after.endTime ? { endTime: after.endTime } : {}) };
      if (after.dropMemo) delete data.memo;
    }
    const repeated = await fillRepeat(ctx, data);
    if (repeated.error) return repeated;
    data = repeated.data;
    const calendar = await resolveCalendar(ctx, data);
    if (calendar?.error) return calendar;
    const next = plan(data, ctx);
    if (next.error) return next;
    const school = next.scope === "school";
    // 학교 일정은 내 개인 일정과 겹쳐 같은 것이 아니므로 같은 이름 확인은 개인 일정만 본다.
    const duplicate = !school && !next.recurrence && (await hasSameEvent(ctx, next)) ? DUPLICATE_NOTE : "";
    if (!school && againUnasked(ctx, next.title, Boolean(duplicate))) return { error: "ALREADY_SAVED", summary: ALREADY_SAVED };
    // 같은 일정을 또 넣는 경우는 중복 문장이 이미 말하므로 겹침은 적지 않는다. 반복 일정은 첫 회차를 본다.
    const clash = duplicate ? "" : await clashNote(ctx, { start: next.start, end: next.end, isAllDay: next.isAllDay, title: next.title });
    const where = calendar ? ` 「${calendar.name}」 캘린더에 넣습니다.` : defaultCalendarNote(data, calendar);
    const summary = `${school ? "학교" : "개인"} 일정 「${next.title}」 (${next.label})을 추가합니다.${next.extras}${where}${after ? after.card : ""}${memoNote(data.memo)}${school ? SCHOOL_NOTE : ""}${duplicate}${clash}`;
    // 카드의 표(#706). 글 요약과 같은 값을 항목으로 나누고, 겹침·학교 일정 같은 사실은 표 아래 한 문단으로 둔다.
    const card = {
      fields: [
        sayField("구분", school ? say("say.value.schoolEvent") : say("say.value.personalEvent")),
        { label: "일정명", value: next.title },
        saidField({ label: "일시", value: next.when }),
        ...(next.repeatText ? [saidField({ label: "반복", value: next.repeatText })] : []),
        ...(next.remindText ? [saidField({ label: "알림", value: next.remindText })] : []),
        ...(calendar ? [{ label: "캘린더", value: calendar.name }] : []),
        ...(String(data.memo || "").trim() ? [{ label: "메모", value: String(data.memo).trim() }] : []),
      ],
      // 주석은 사실 조각을 이은 것이다(sayJoin — 글은 그대로, 조각의 종류는 다른 언어 화면이 그린다).
      note: sayJoin([defaultCalendarNote(data, calendar), after ? after.card : "", school ? SCHOOL_NOTE : "", duplicate, clash]).trim(),
    };
    const notes = [after?.summary, repeated.note, guessedEnd(ctx, next, after, data)].filter(Boolean).join(" ");
    // 코드가 채운 값(학교 시간표 시각, 반복 끝 날짜·첫 회차)이 있으면 카드와 저장이 그 값을 쓴다.
    // 요청에 없던 학교 일정을 뺐을 때도 그렇다. 빼지 않으면 카드는 「개인 일정」인데 모델 입력대로 학교 일정에 저장됐다(#866 재검증).
    const changed = Boolean(after || data.repeat || input.schoolEvent !== data.schoolEvent);
    // 주말 확인은 카드 글이 아니라 저장할 회차로 한다(반복 끝 날짜는 회차가 아니다).
    const weekendDays = weekendDaysOf({ start: next.start, end: next.end, recurrence: next.recurrence }, ctx);
    // 저장 뒤 차지할 시간(반복 일정은 첫 회차). 함께 담은 카드에서 항목끼리 겹치는지 본다(#763).
    const span = { start: next.start, end: next.end, isAllDay: next.isAllDay === true, title: next.title };
    return { summary, card, weekendDays, span, ...(changed ? { input: data } : {}), ...(notes ? { followUp: notes } : {}) };
  },
  async commit(ctx, data) {
    const next = plan(data, ctx);
    if (next.error) throw new AlterError("INVALID_INPUT", 400, next.summary);
    const schoolId = schoolIdOf(ctx);
    if (!schoolId) throw new AlterError("NOT_FOUND", 404, "학교를 찾을 수 없어 일정을 만들지 못했습니다.");
    const calendar = await resolveCalendar(ctx, data);
    if (calendar?.error) throw new AlterError("INVALID_INPUT", 409, "고른 캘린더를 다시 찾지 못했습니다. 다시 요청해 주세요.");
    // 화면의 일정 추가와 같은 컨트롤러로 저장한다(권한·알림 대기열·이벤트 발행이 같다). 학교 알림은 끈다.
    const { create } = await import("../../../controllers/calendarEvents.js");
    const out = await callController(create, {
      user: controllerUser(ctx),
      label: "일정 추가",
      forbidden: "학교 일정은 학교 관리자만 넣을 수 있습니다.",
      body: {
        title: next.title,
        description: next.description,
        start: next.start.toISOString(),
        end: next.end.toISOString(),
        isAllDay: next.isAllDay,
        scope: next.scope,
        school: schoolId,
        ...(next.recurrence ? { recurrence: next.recurrence } : {}),
        ...(next.reminder ? { reminder: next.reminder } : {}),
        ...(next.scheduleStart ? { scheduleStart: next.scheduleStart } : {}),
        ...(calendar ? { calendarId: calendar._id } : {}),
        notifySchool: false,
      },
    });
    // saved: 만든 일정. "추가하고 30일로 옮겨 줘"의 남은 단계가 제목으로 다시 찾지 않고 이 id로 고친다(#866).
    const id = String(out?.calendarEvent?._id || "");
    return {
      summary: sayAs(`${next.scope === "school" ? "학교" : "개인"} 일정 「${next.title}」 (${next.label})을 추가했습니다.`, next.scope === "school" ? "say.result.schoolEventAdded" : "say.result.personalEventAdded", { title: next.title }).text,
      ...(id ? { saved: { kind: "calendar_event", id } } : {}),
    };
  },
  // 저장 뒤 다시 읽기(#879): 만든 일정이 캘린더에 있고 제목과 시작 시각이 요청대로인지.
  async verify(ctx, data, done) {
    const event = await readCalendarEvent(ctx.academyId, done?.saved?.id);
    if (!event) return { ok: false, note: "만든 일정이 캘린더에 없습니다." };
    const next = plan(data, ctx);
    if (next.error) return null;
    if (event.title !== next.title) return { ok: false, note: "저장된 일정 제목이 요청과 다릅니다." };
    if (!sameInstant(event.start, next.start)) return { ok: false, note: "저장된 일정 시각이 요청과 다릅니다." };
    return { ok: true };
  },
});

export default createCalendarEvent;
