/**
 * Courses this teacher owns or teaches: time, room, enrolled count.
 * Student names stay out.
 */

import { z } from "zod";
import { logger } from "../../../log/logger.js";
import { SCHOOL_COURSES_MAX, loadCourseRows, readsSchoolCourses, schoolCoursesResult, withNamedSchoolCourses } from "../lib/courseReach.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import { gateTeacher } from "../lib/readGate.js";
import { teachesCourse } from "../lib/courseRole.js";
import { particle } from "../../core/particle.js";
import { blockDay, blockPeriod } from "../lib/timeBlock.js";
import { loadDayEventsByWeekday, loadWeekDays } from "../lib/dateEvents.js";
import { koWeekday, kstToday } from "../../core/koDates.js";
import { zoneOf } from "../../core/time.js";
import { asksRemaining, loadRemainingClassesLine } from "../lib/remainingClasses.js";
import { asksCoursePlan, coursePlanText, loadSeasonForCourses, syllabusFields } from "../lib/coursePlan.js";
import { say } from "../../core/say.js";

export { teachesCourse };

const LIMIT = 20;

const clamp = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return LIMIT;
  return Math.max(1, Math.min(LIMIT, Math.floor(n)));
};

const projectTime = (blocks) =>
  (Array.isArray(blocks) ? blocks : [])
    .slice(0, 8)
    .map((block) =>
      compact({
        label: clip(block?.label, 40),
        day: clip(block?.day, 8),
        start: clip(block?.start, 8),
        end: clip(block?.end, 8),
      })
    );

const DAY_ORDER = ["월", "화", "수", "목", "금", "토", "일"];
const dayIndex = (day) => {
  const i = DAY_ORDER.indexOf(String(day || "").trim().slice(0, 1));
  return i < 0 ? DAY_ORDER.length : i;
};

/** 한 수업의 시간을 한 줄로: "화 7·8교시 14:50–16:25". 블록이 없으면 undefined. */
export const courseWhen = (time = []) => {
  const blocks = Array.isArray(time) ? time : [];
  if (!blocks.length) return undefined;
  const byDay = new Map();
  for (const block of blocks) {
    const day = blockDay(block);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(block);
  }
  const parts = [...byDay].map(([day, list]) => {
    // label은 Altsis에서 "화5" 모양이다. 예전에는 "교시"만 떼어 "화 화5·화6교시"가 됐다(2026-12-11 하루 평가 2차-e).
    const nums = list.map(blockPeriod);
    const numbered = nums.every((n) => n != null);
    const labels = numbered
      ? [...nums].sort((a, b) => a - b).map(String)
      : list.map((b) => String(b?.label || "").trim()).filter(Boolean);
    const starts = list.map((b) => b?.start).filter(Boolean).sort();
    const ends = list.map((b) => b?.end).filter(Boolean).sort();
    // 연달아 붙은 교시는 한 덩어리 수업이다. 교체·이동 부탁에서 한 교시만 옮기면 연강이 깨지는 것을
    // 모델이 "5·6교시"만 보고 놓쳤다(2026-12-11 하루 평가 2차 8번). 묶음을 말로 적어 둔다.
    const sorted = numbered ? [...nums].sort((a, b) => a - b) : [];
    const run = sorted.length >= 2 && sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
    const period = labels.length
      ? numbered
        ? `${labels.join("·")}교시${run ? `(${sorted.length}교시 연속)` : ""}`
        : labels.join("·")
      : "";
    const clock = starts.length && ends.length ? `${starts[0]}–${ends[ends.length - 1]}` : "";
    return [day, period, clock].filter(Boolean).join(" ");
  });
  const line = parts.filter(Boolean).join(", ");
  return line || undefined;
};

/**
 * 수업을 요일·시작 시각 차례로. 저장 차례대로 내보내 답의 표가 요일 순이 아니었다(2026-12-11 측정 1~7차 내내).
 * 시간이 없는 수업은 맨 뒤. 같은 값이면 원래 차례.
 */
export const orderCourses = (courses = []) =>
  (courses || [])
    .map((course, index) => {
      const first = [...(course?.time || [])].sort(
        (a, b) => dayIndex(a?.day) - dayIndex(b?.day) || String(a?.start || "").localeCompare(String(b?.start || ""))
      )[0];
      return { course, index, day: first ? dayIndex(first.day) : DAY_ORDER.length + 1, start: String(first?.start || "") };
    })
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.index - b.index)
    .map(({ course }) => course);

/** 담당 교사 확인 수로 화면 「상태」 열과 같은 말: 승인됨 / 미승인 / 일부 승인(n/m). */
export const confirmStatus = (teachers = []) => {
  const list = Array.isArray(teachers) ? teachers : [];
  if (!list.length) return undefined;
  const done = list.filter((t) => t?.confirmed).length;
  if (done === 0) return "미승인";
  if (done === list.length) return "승인됨";
  return `일부 승인(${done}/${list.length})`;
};

const OPENED_RE = /개설/;

/**
 * 같은 요일·교시에 걸친 수업 짝을 코드로 센다. 강의실이 같으면 따로 적는다. 모델이 표를 눈으로 맞대다
 * 빠진 수업을 「겹침 없음」으로 확정했다(#775).
 */
export const clashFacts = (courses = []) => {
  const bySlot = new Map();
  for (const course of courses || []) {
    for (const block of course?.time || []) {
      const day = blockDay(block);
      const period = blockPeriod(block);
      if (!day || period == null) continue;
      const key = `${day}${period}`;
      if (!bySlot.has(key)) bySlot.set(key, []);
      const list = bySlot.get(key);
      if (!list.includes(course)) list.push(course);
    }
  }
  const lines = [];
  for (const [slot, list] of bySlot) {
    if (list.length < 2) continue;
    const rooms = new Map();
    for (const c of list) {
      const room = String(c?.room || "").trim();
      if (!room) continue;
      rooms.set(room, [...(rooms.get(room) || []), c.classTitle]);
    }
    const sameRoom = [...rooms].filter(([, titles]) => titles.length > 1).map(([room, titles]) => `${room}: ${titles.map((t) => `「${t}」`).join("·")}`);
    lines.push(
      `${slot}교시 ${list.map((c) => `「${c.classTitle}」`).join("·")}${sameRoom.length ? ` — 같은 강의실(${sameRoom.join(", ")})` : " — 강의실은 다름"}`
    );
  }
  return lines.slice(0, 12);
};

const RATE_RE = /(\d{1,3})\s*%\s*(미만|이하|이상|초과|넘)/;
const rateOf = (c) => Math.round(((c.enrolled || 0) / c.limit) * 100);
const RATE_TEST = {
  미만: (r, n) => r < n,
  이하: (r, n) => r <= n,
  이상: (r, n) => r >= n,
  초과: (r, n) => r > n,
  넘: (r, n) => r > n,
};

/**
 * 정원 대비 수강 사실(코드로 셈). 요청에 "50% 미만"처럼 기준이 있으면 그 기준으로, 없으면 절반 미만으로 나눈다.
 * 걸러 낸 수는 늘 "전체 N개 중 M개"로 적어, 조건에 맞는 수를 전체 수처럼 말하지 않게 한다(#809).
 */
export const capacityFacts = (courses, message = "") => {
  const all = Array.isArray(courses) ? courses : [];
  const sized = all.filter((c) => Number(c?.limit) > 0);
  const line = (c) => `「${c.classTitle}」 ${c.enrolled || 0}/${c.limit} ${rateOf(c)}%`;
  const m = String(message || "").match(RATE_RE);
  const n = m ? Number(m[1]) : 50;
  const word = m ? (m[2] === "넘" ? "초과" : m[2]) : "미만";
  const hit = sized.filter((c) => RATE_TEST[word](rateOf(c), n));
  const rest = sized.filter((c) => !hit.includes(c));
  const over = sized.filter((c) => (c.enrolled || 0) > c.limit);
  const noLimit = all.length - sized.length;
  return [
    `정원 대비 수강(코드로 셈, 전체 ${all.length}개 기준${noLimit ? `, 정원 없는 ${noLimit}개 제외` : ""}):`,
    `충원율 ${n}% ${word} ${hit.length}개(전체 ${all.length}개 중)${hit.length ? ` ${hit.map(line).join(", ")}` : ""};`,
    `나머지 ${rest.length}개${rest.length ? ` ${rest.map(line).join(", ")}` : ""};`,
    `정원 초과 ${over.length ? over.map(line).join(", ") : "없음"}.`,
    `조건에 맞는 수를 말할 때는 "전체 ${all.length}개 중 ${hit.length}개"처럼 전체와 나눠 말하세요.`,
  ].join(" ");
};

export const listMyCourses = async (academyId, schoolId, seasonId, userId, limit, { school = false } = {}) => {
  const { rows, counts } = await loadCourseRows({ academyId, schoolId, seasonId, userId, limit, school });
  return orderCourses(
    (rows || []).map((row) => {
      const time = projectTime(row.time);
      const teaches = teachesCourse(row, userId);
      return compact({
        classTitle: clip(row.classTitle, 80),
        teaches,
        // 개설만 한 수업은 누가 가르치는지 함께 적는다. 내 수업은 이름을 되풀이하지 않는다.
        teachers: teaches
          ? undefined
          : (row.teachers || []).map((t) => clip(t?.userName, 20)).filter(Boolean).slice(0, 4),
        // 영어 답이 수업 이름만 늘어놓았다(2026-12-11 4~7차). 시간을 한 줄로 미리 만들어 그대로 옮기게 한다.
        when: courseWhen(time),
        room: clip(row.classroom, 40),
        time,
        enrolled: counts.get(String(row._id)) || 0,
        limit: Number(row.limit) > 0 ? Number(row.limit) : undefined,
        // 개설 수업 표의 「상태」 열과 같은 셈(structureCourseRows). 없으면 Alter가 승인됨을 「정보 없음」으로 답하고
        // 결재 대기를 다시 찾았다(#775).
        status: confirmStatus(row.teachers),
        // 수업계획서 원본. 도구 결과로 나가기 전에 plan 글로 바꾸거나 지운다.
        info: row.info && typeof row.info === "object" ? row.info : undefined,
      });
    })
  );
};

// 요일 글자가 다른 낱말의 끝("내일", "매일", "휴일")이면 요일이 아니다. "내일 5교시"를 일요일 5교시로 읽어
// "내 수업 없음, 그대로 쓰세요"를 냈다(2026-12-12 하루 평가 day-advise-swap).
const DAY_RE = /(?<![가-힣])([월화수목금토일])(?:요일)?\s*(\d{1,2})\s*교시/g;
const RELATIVE_DAY_RE = /(?<![가-힣])(오늘|내일|모레|글피)(?=\s*\d{1,2}\s*교시)/g;
const RELATIVE_DAYS = { 오늘: 0, 내일: 1, 모레: 2, 글피: 3 };

/**
 * 요청에 나온 "화요일 5교시", "목 3교시", "내일 5교시" 같은 칸. 같은 칸은 한 번만.
 * 오늘·내일·모레·글피는 now(한국 시각)로 요일을 푼다.
 */
export const askedSlots = (text = "", now = new Date(), zone = undefined) => {
  const out = [];
  const seen = new Set();
  const today = kstToday(now, zone);
  const anchored = String(text || "").replace(
    RELATIVE_DAY_RE,
    (word) => `${koWeekday(today + RELATIVE_DAYS[word] * 24 * 60 * 60 * 1000)}요일`
  );
  for (const m of anchored.matchAll(DAY_RE)) {
    const key = `${m[1]}${Number(m[2])}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ day: m[1], period: Number(m[2]) });
  }
  return out.slice(0, 6);
};


/**
 * 요청에 나온 교시마다 내 수업이 있는지 코드로 맞춰 한 줄씩 적는다. 모델이 시간표와 요청을 맞대 보다
 * 남의 수업을 내 것으로 읽거나, 연강을 놓치고, 빈 칸을 말하지 못했다(2026-12-11 하루 평가 2차 8번).
 */
export const slotFacts = (slots = [], taught = [], openedOnly = [], userMessage = "") => {
  // 그날 내 수업 교시 전체. 다른 시간을 제안할 때 근거가 된다(같은 측정: "다른 시간은 더 확인해야"로 끝남).
  const dayLine = (day) => {
    const periods = taught
      .flatMap((c) => (c?.time || []).filter((b) => blockDay(b) === day).map(blockPeriod))
      .filter((n) => n != null)
      .sort((a, b) => a - b);
    return periods.length ? ` 그날 내 수업: ${[...new Set(periods)].join("·")}교시.` : " 그날 내 수업 없음.";
  };
  // 요청을 보낸 선생님의 수업 칸이면, 맞바꾸기에서 원래 오가는 칸이라는 것까지 적는다. 모델이 "목요일 3교시도
  // 선생님 수업 시간이라 맞교환이 어렵다"고 거꾸로 읽었다(2026-12-12 하루 평가 8번).
  const asker = (other) =>
    (other.teachers || []).some((name) => name && String(userMessage).includes(name))
      ? " 요청한 선생님 본인의 수업 칸이라, 서로 바꾸는 일에서 원래 오가는 자리일 뿐 교체를 막는 이유가 아닙니다."
      : "";
  return slots.map(({ day, period }) => {
    const at = (course) => (course?.time || []).some((b) => blockDay(b) === day && blockPeriod(b) === period);
    const mine = taught.find(at);
    if (mine) {
      const sameDay = (mine.time || []).filter((b) => blockDay(b) === day).map(blockPeriod).filter((n) => n != null).sort((a, b) => a - b);
      const joined = sameDay.length >= 2 && sameDay.includes(period - 1) ? period - 1 : sameDay.includes(period + 1) ? period + 1 : null;
      const run = joined ? ` ${Math.min(period, joined)}·${Math.max(period, joined)}교시가 이어진 수업이라 이 교시만 옮기면 연강이 나뉩니다.` : "";
      return `${day} ${period}교시: 내 수업 「${mine.classTitle}」.${run}${dayLine(day)}`;
    }
    const other = openedOnly.find(at);
    // 남의 수업이 있다는 말을 모델이 "나와 겹친다"로 읽고 교체를 말렸다(2026-12-11 하루 평가 2차-g 8번).
    // 내 시간과 겹치지 않는다는 것까지 적는다.
    const otherNote = other
      ? ` 이 시간의 「${other.classTitle}」${particle(other.classTitle, "은/는")} ${(other.teachers || []).join("·") || "다른 선생님"} 수업이고 내 시간과 겹치지 않습니다.${asker(other)}`
      : "";
    return `${day} ${period}교시: 내 수업 없음, 나는 비어 있습니다.${otherNote}${dayLine(day)}`;
  });
};

/**
 * 요청 교시가 내 연강의 한 칸이면, 연강을 통째로 옮길 만한 칸을 코드로 찾는다. 요청에 나온 다른 요일에서
 * 내가 비어 있는 이어진 교시들이다. 모델이 "한 교시만은 어렵다"까지는 짚고 대안은 "다른 시간을 찾아보자"로
 * 끝냈다(2026-12-12 하루 평가 8번). 상대 선생님·학생 시간은 코드가 모르므로 확인할 것으로 남긴다.
 */
export const blockMoveFacts = (slots = [], taught = [], dayEvents = new Map(), weekDays = []) => {
  const periodsOn = (day) =>
    new Set(taught.flatMap((c) => (c?.time || []).filter((b) => blockDay(b) === day).map(blockPeriod)).filter((n) => n != null));
  const allPeriods = taught.flatMap((c) => (c?.time || []).map(blockPeriod)).filter((n) => n != null);
  const last = Math.max(7, ...allPeriods);
  const lines = [];
  for (const { day, period } of slots) {
    const mine = taught.find((c) => (c?.time || []).some((b) => blockDay(b) === day && blockPeriod(b) === period));
    if (!mine) continue;
    // period가 속한 이어진 내 수업 칸(같은 수업).
    const own = new Set((mine.time || []).filter((b) => blockDay(b) === day).map(blockPeriod).filter((n) => n != null));
    let lo = period;
    let hi = period;
    while (own.has(lo - 1)) lo -= 1;
    while (own.has(hi + 1)) hi += 1;
    const size = hi - lo + 1;
    if (size < 2) continue;
    for (const other of slots) {
      if (other.day === day) continue;
      const taken = periodsOn(other.day);
      const fits = [];
      for (let start = 1; start + size - 1 <= last; start += 1) {
        const run = Array.from({ length: size }, (_, i) => start + i);
        if (run.every((n) => !taken.has(n))) fits.push(run);
      }
      // 요청 교시를 포함한 칸을 앞에 둔다.
      fits.sort((a, b) => Number(b.includes(other.period)) - Number(a.includes(other.period)) || a[0] - b[0]);
      const shown = fits.slice(0, 3).map((run) => `${run.join("·")}교시`);
      // 그 요일이 시험·행사 날이면 함께 적는다. 빈 칸이라도 그날 수업을 옮겨 오기 어려울 수 있다.
      const event = dayEvents.get(other.day);
      const eventNote = event ? ` 그날 학교 일정: ${event}. 이 칸을 권하기 전에 그 일정과 맞는지 따지세요.` : "";
      lines.push(
        shown.length
          ? `「${mine.classTitle}」 ${day} ${lo}·${hi}교시를 통째로 옮긴다면 ${other.day}요일에 내가 비어 있는 이어진 ${size}교시: ${shown.join(", ")}(요청한 선생님과 학생 시간은 코드가 모름).${eventNote}`
          : `「${mine.classTitle}」 ${day} ${lo}·${hi}교시를 통째로 옮길 이어진 빈 칸이 ${other.day}요일에는 없습니다.${eventNote}`
      );
    }
    // 요청한 날이 시험·행사 날이면, 같은 주에서 학교 일정이 없는 날의 빈 칸을 코드로 찾아 준다.
    // 모델이 "시험 일정 확인이 먼저"로 끝내지 않고 구체 날짜를 권하게 한다(2026-12-12 하루 평가 8번).
    const blocked = slots.some((other) => other.day !== day && dayEvents.has(other.day));
    if (!blocked || !weekDays.length) continue;
    const asked = new Set(slots.map((s) => s.day));
    const clear = [];
    for (const wd of weekDays) {
      if (wd.events || asked.has(wd.day)) continue;
      const taken = periodsOn(wd.day);
      const runs = [];
      for (let start = 1; start + size - 1 <= last && runs.length < 2; start += 1) {
        const run = Array.from({ length: size }, (_, i) => start + i);
        if (run.every((n) => !taken.has(n))) runs.push(`${run.join("·")}교시`);
      }
      if (runs.length) clear.push(`${wd.label} ${runs.join(", ")}`);
      if (clear.length >= 2) break;
    }
    lines.push(
      clear.length
        ? `같은 주에서 학교 일정이 없는 날에 내가 비어 있는 이어진 ${size}교시: ${clear.join(" / ")}(요청한 선생님과 학생 시간은 코드가 모름). 시험·행사 날 칸보다 이 날을 먼저 권하세요.`
        : `같은 주에는 학교 일정이 없으면서 내가 이어서 ${size}교시 비어 있는 날이 없습니다.`
    );
  }
  return lines;
};

/**
 * 가르치는 수업과 개설만 한 수업을 나눠 낸다. 한 목록에 섞이면 모델이 남의 시간을 내 시간표로 읽는다.
 */
export const myCoursesResult = (
  courses = [],
  { userMessage = "", dayEvents = new Map(), weekDays = [], remaining = "", now = new Date(), zone = undefined } = {}
) => {
  const all = orderCourses(courses || []);
  const items = all.filter((c) => c?.teaches !== false).map(({ teaches, teachers, ...rest }) => rest);
  const openedOnly = all
    .filter((c) => c?.teaches === false)
    .map((c) =>
      compact({
        classTitle: c.classTitle,
        teachers: c.teachers,
        when: c.when,
        room: c.room,
        enrolled: c.enrolled,
        limit: c.limit,
        status: c.status,
      })
    );
  // 「개설 수업」을 물으면 가르치는 수업과 개설만 한 수업을 합친 전체가 답의 대상이다. 가르치는 수업만 보이고
  // 개설만 한 수업을 빼 4건만 정리했다(#775).
  const asksOpened = OPENED_RE.test(String(userMessage || ""));
  const summaryParts = [
    items.length
      ? `내가 가르치는 수업 ${items.length}개(courses, 요일 차례). 수업마다 when·room·enrolled를 함께 보이세요.`
      : "내가 가르치는 수업 없음.",
  ];
  if (openedOnly.length) {
    summaryParts.push(
      `openedOnly ${openedOnly.length}개는 내가 개설만 하고 다른 선생님(teachers)이 가르치는 수업입니다. 내 시간표·빈 시간·수업 교체를 따질 때는 courses만 보고, openedOnly 시간은 그 선생님의 시간으로 말하세요.`
    );
    // 사용자는 진행 줄에서 「개설만 N개」를 본다. 답의 표가 courses만 보이면 빠진 수업이 왜 없는지 답이 말해야 숫자가 맞는다(#748).
    summaryParts.push(
      asksOpened
        ? `개설 수업을 물었으므로 표에는 courses ${items.length}개와 openedOnly ${openedOnly.length}개를 합친 ${all.length}개를 모두 넣으세요(시간·강의실·수강/정원·상태가 줄마다 있음).`
        : `답에서 수업을 표·목록으로 보이면 courses ${items.length}개만 넣고, 개설만 한 ${openedOnly.length}개는 다른 선생님이 가르쳐 넣지 않았다고 한 문장으로 밝히세요(사용자가 그 수업도 물었으면 따로 나눠 보이세요).`
    );
  }
  if (asksOpened && all.length) {
    const withStatus = all.filter((c) => c?.status);
    if (withStatus.length) {
      const approved = withStatus.filter((c) => c.status === "승인됨").map((c) => `「${c.classTitle}」`);
      const waiting = withStatus.filter((c) => c.status !== "승인됨").map((c) => `「${c.classTitle}」(${c.status})`);
      summaryParts.push(
        `승인 상태(화면 「상태」 열과 같은 셈, 코드로 셈): 승인 완료 ${approved.length}/${withStatus.length}${approved.length ? ` ${approved.join(", ")}` : ""}${waiting.length ? `; 승인 전 ${waiting.join(", ")}` : ""}. 승인 상태는 이 값으로 답하고 결재 대기를 따로 찾지 마세요.`
      );
    }
    // 정원 점검도 코드로 센다. 걸러 낸 수는 전체 수와 함께 적는다(#809: "개설 수업 4개 모두 50% 미만"이라 답해
    // 전체 7개 가운데 4개인 것을 학교에 4개뿐인 것처럼 읽혔다).
    if (/정원|충원|수강\s*률|수강생\s*비율/.test(String(userMessage || ""))) {
      summaryParts.push(capacityFacts(all, userMessage));
    }
    const clashes = clashFacts(all);
    summaryParts.push(
      clashes.length
        ? `같은 요일·교시에 걸친 수업(코드로 맞춤, 전체 ${all.length}개 기준): ${clashes.join(" / ")}.`
        : `같은 요일·교시에 걸친 수업 없음(코드로 맞춤, 전체 ${all.length}개 기준).`
    );
  }
  const asked = askedSlots(userMessage, now, zone);
  const slots = slotFacts(
    asked,
    all.filter((c) => c?.teaches !== false),
    all.filter((c) => c?.teaches === false),
    userMessage
  );
  if (slots.length) summaryParts.push(`요청에 나온 교시(코드로 맞춤): ${slots.join(" / ").replace(/\.?$/, ".")} 이 교시 값을 그대로 쓰세요.`);
  const moves = blockMoveFacts(asked, all.filter((c) => c?.teaches !== false), dayEvents, weekDays);
  // 답장 초안이 받는 사람에게 "상대 선생님 일정도 확인해 보겠다"고 말했다(2026-12-12 8번). 그 선생님께 묻게 한다.
  if (moves.length) summaryParts.push(`대안으로 줄 수 있는 칸(코드로 찾음): ${moves.join(" ")} 답장 초안에서는 이 칸이 되는지 받는 선생님께 직접 물으세요.`);
  if (remaining) summaryParts.push(remaining);
  const planned = items.filter((c) => c.plan).length;
  if (planned) {
    summaryParts.push(
      `plan ${planned}개는 선생님이 쓴 수업계획서입니다. 계획·진도를 짤 때는 이 단원·성취기준·평가 계획을 이어 가고, 계획서에 없는 단원은 지어내지 말고 제안이라고 밝히세요.`
    );
  } else if (items.length && asksCoursePlan(userMessage)) {
    summaryParts.push("수업계획서가 비어 있어 단원·진도를 모릅니다. 계획을 짤 때는 이 점을 한 줄로 밝히고 진도를 알려 달라고 하세요.");
  }
  const out = compact({
    summary: summaryParts.join(" "),
    display: (openedOnly.length
      ? say("say.display.coursesTaughtOpened", { n: items.length, opened: openedOnly.length })
      : say(items.length ? "say.display.courses" : "say.display.coursesNone", { n: items.length })
    ).text,
    count: items.length,
    courses: items,
    openedOnly: openedOnly.length ? openedOnly : undefined,
  });
  return { ...out, courses: items };
};

const NOT_A_NAME = new Set(["내", "제", "나", "저", "우리", "본인", "자기", "이번", "다음", "지금", "오늘", "내일", "그", "이", "어느", "무슨", "모든", "전체"]);
const OTHER_TEACHER_RE =
  /([가-힣A-Za-z][가-힣A-Za-z0-9]{0,19}?)\s*(선생님|교사|쌤)?\s*(이|가|께서|의)\s*(?:(?:[가-힣A-Za-z0-9]+\s+){0,3}?(?:맡은|맡고|맡는|담당|가르치)|하는\s*수업|수업)/; // 「…선생님이 이번 학기 맡은」(#2641)

/**
 * 요청이 다른 선생님의 수업을 묻는가. 그 이름, 아니면 "".
 * #906: 「선생님02가 맡은 수업 알려줘」를 「담당 수업은 get_my_courses」 안내대로 내 수업으로 읽어 "볼 수 없습니다"라고 답했다.
 * @param {string} message
 * @param {{ userName?: string, userId?: string }} user
 */
export const otherTeacherAsked = (message = "", user = {}) => {
  const m = String(message || "").match(OTHER_TEACHER_RE);
  if (!m) return "";
  const name = m[1].trim();
  if (!name || NOT_A_NAME.has(name)) return "";
  // 「선생님이 맡은 수업」처럼 호칭만 있으면 말하는 사람(나)일 수 있다.
  if (!m[2] && /^(선생님|교사|쌤)$/.test(name)) return "";
  const self = [user?.userName, user?.userId].map((v) => String(v || "").trim().toLowerCase()).filter(Boolean);
  // 「김교사가」처럼 호칭이 이름의 일부일 수도 있어 붙인 꼴도 본다.
  const forms = [name, `${name}${m[2] || ""}`].map((v) => v.toLowerCase());
  return forms.some((form) => self.includes(form)) ? "" : name;
};

export default defineTool({
  name: "get_my_courses", mcp: "read", studentData: false,
  label: "내 수업",
  description: "내가 맡거나 개설한 수업(scope school: 학교 전체 수업 목록)의 시간·강의실·수강 인원·승인 상태. 수강생 이름 없음.",
  input: z
    .object({
      limit: z.number().int().min(1).max(20).optional(),
      scope: z.enum(["school"]).optional(),
    })
    .strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "내가 맡거나 개설한 수업의 시간·강의실·수강 인원은 get_my_courses만 보세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const gate = await gateTeacher(ctx);
    if (!gate.ok) return { ...gate.error, courses: [] };
    const schoolId = ctx.school?._id;
    const seasonId = String(ctx.seasonId || ctx.season?._id || "");
    const userId = ctx.user?._id;
    if (!ctx.academyId || !schoolId || !seasonId || !userId) {
      return { summary: "수업 없음", count: 0, courses: [] };
    }
    const limit = clamp(rawArgs.limit);
    const manager = readsSchoolCourses(ctx.user, schoolId);
    const other = otherTeacherAsked(ctx.userMessage ?? ctx.message ?? "", ctx.user);
    if (other && rawArgs.scope !== "school") {
      const note = `${say("read.otherTeacher", { name: other }).text}. 이 도구는 내 수업만 읽습니다.`; // 다음 도구는 followUp(MCP에는 없음)
      return { summary: note, note, followUp: "search_school_data로 그 선생님 수업을 찾으세요.", count: 0, courses: [] };
    }
    try {
      const load = ctx.listMyCourses || listMyCourses;
      const loadSchool = () => load(ctx.academyId, schoolId, seasonId, userId, SCHOOL_COURSES_MAX, { school: true }); // 수업 > 전체 목록과 같음(#1179·#900)
      if (rawArgs.scope === "school") return schoolCoursesResult(await loadSchool(), SCHOOL_COURSES_MAX, { who: ctx.user?.userName });
      const courses = await load(ctx.academyId, schoolId, seasonId, userId, limit);
      const userMessage = ctx.userMessage ?? ctx.message ?? "";
      const now = ctx.now ? new Date(ctx.now) : new Date();
      // 교시를 묻는 요청에만 그 날짜들의 학교 행사를 읽는다.
      const dayEvents = askedSlots(userMessage, now, zoneOf(ctx)).length
        ? await loadDayEventsByWeekday(ctx, userMessage, now)
        : new Map();
      // 요청한 날에 행사가 있을 때만 그 주의 다른 날을 더 읽는다.
      const weekDays = dayEvents.size ? await loadWeekDays(ctx, userMessage, now) : [];
      // 계획·진도·남은 수업을 물을 때만 학기(기간·수업계획서 양식)를 읽는다.
      const wantsPlan = asksCoursePlan(userMessage);
      const season = wantsPlan || asksRemaining(userMessage) ? await loadSeasonForCourses(ctx).catch(() => null) : null;
      const fields = wantsPlan ? syllabusFields(season) : [];
      const withPlans = (courses || []).map(({ info, ...course }) => {
        const plan = wantsPlan && course.teaches !== false ? coursePlanText(info, fields) : "";
        return plan ? { ...course, plan } : course;
      });
      // 남은 수업 횟수를 물으면 학기 끝·학교 일정으로 코드가 센다(모델은 날짜 범위를 세지 못함).
      const remaining = await loadRemainingClassesLine(
        ctx,
        withPlans.filter((c) => c?.teaches !== false),
        userMessage,
        now,
        season
      );
      const result = myCoursesResult(withPlans, { userMessage, dayEvents, weekDays, remaining, now, zone: zoneOf(ctx) });
      const reach = withPlans.length ? "" : ` 이 계정${ctx.user?.userName ? `(${ctx.user.userName})` : ""}이 교사·개설자인 이번 학기 수업은 0개입니다. 내 수업을 물었으면 없다고 답하세요.${manager ? ' 학교 전체 수업은 사용자가 학교 전체를 물을 때만 scope "school"로 보고, 그 수업을 내 수업이라 부르지 마세요.' : ""}`;
      const named = await withNamedSchoolCourses({ result, mine: withPlans, userMessage, loadSchool });
      return reach ? { ...named, summary: `${named.summary}${reach}` } : named;
    } catch (err) {
      logger.error(`alter get_my_courses: ${err.message}`);
      return { summary: "수업을 불러오지 못했습니다.", error: "수업을 불러오지 못했습니다.", courses: [] };
    }
  },
});
