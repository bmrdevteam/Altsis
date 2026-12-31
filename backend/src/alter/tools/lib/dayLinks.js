/**
 * 하루 정리의 '챙길 것'과 '먼저 할 한 가지'를 코드가 고른다(get_my_day에서 옮김).
 *
 * 모델에게 고르라고 하면 저가 모델은 빈칸이 가장 많은 수업 같은 일반론을 골랐다(2026-12-12 하루 평가 1·2번).
 * 차례는 "지금 손대지 않으면 틀어지는 것 → 날짜가 정해진 작은 일 → 시험 준비 → 알아 두면 되는 것 → 빈 시간 활용"이다.
 *  1. 겹친 일정(둘 중 하나는 옮기거나 빠져야 함)
 *  2. 상담 학생의 평가 빈칸(상담 전에 끝낼 수 있음)
 *  3. 내가 받는 활동이 오늘·내일 마감인데 안 낸 사람이 있음(마감 전에만 알릴 수 있음)
 *  4. 내가 낼 것의 가까운 마감
 *  4-1. 나를 기다리는 결재(내가 처리해야 신청한 사람이 다음으로 감)
 *  5. 시각이 지났는데 끝내지 않은 리마인더
 *  6. 시험 전 평가 빈칸, 시험 기간에 잡힌 수업
 *  7. 안 읽은 1:1 메시지
 *  8. 상담 준비(빈칸 없음)
 *  9. 가장 긴 빈 시간에 할 수 있는 할 일(위 줄과 겹치지 않는 첫 할 일)
 */

import { addDays, agendaByDay, byDayLines, dayLabel, eventSpan, spanLabel } from "./dayAgenda.js";
import { inFreeBlock, placeInFree } from "./dayModel.js";
import { clip } from "./compact.js";
import { wallParts } from "./wallTime.js";

export const EXAM_RE = /시험|고사|평가회|수행\s*평가/;
/** 시험 기간은 학교 일정만(개인 일정 「학부모 상담(시험학생API 학부모)」의 「시험」을 시험 기간으로 읽었다, daybrief r3). */
export const isExamEvent = (item) => item?.kind === "school" && EXAM_RE.test(item?.title || "");
const MEETING_RE = /상담|면담/;
const LINK_CAP = 6;

/** 여러 날 시험 기간에 걸린 내 수업: ["12월 16일(수) 2학년 과학", …]. */
export const examClasses = (events = [], exam) => {
  const span = eventSpan(exam);
  if (!span) return [];
  return events
    .filter((item) => item?.kind === "class")
    .map((item) => ({ item, at: eventSpan(item) }))
    .filter(({ at }) => at && at.from >= span.from && at.from <= span.to)
    // 같은 날 같은 수업이 두 번이면 시각으로 가른다(「12월 18일(금) [측정] 과학 탐구」가 두 번 똑같이 나왔다).
    .map(({ item, at }) => `${dayLabel(at.from)}${item.allDay ? "" : ` ${String(item.start || "").slice(11, 16)}`} ${item.title}`);
};

/** 보드 미제출 할 일 중 기간 안에 마감이 있는 것: "「양식」 12월 15일(화)". */
export const dueSoon = (boardItems, from, until, at) =>
  (boardItems || [])
    .filter((item) => item?.kind === "unsubmitted" && item?.closeAt)
    .map((item) => ({ item, day: wallParts(new Date(item.closeAt), at).date }))
    .filter(({ day }) => day >= from && day <= until)
    .map(({ item, day }) => `「${clip(item.formTitle || item.boardTitle, 60)}」 ${dayLabel(day)}`);

/** 오늘 수업이 없을 때 다음 수업 있는 날 한 줄("12월 14일(월): …"). 없으면 "". */
export const nextSchoolDayLine = (events = [], after) => {
  const next = events
    .filter((item) => item?.kind === "class")
    .map((item) => ({ item, span: eventSpan(item) }))
    .filter(({ span }) => span && span.from > after)
    .sort((a, b) => (a.span.from < b.span.from ? -1 : 1))[0];
  if (!next) return "";
  const day = next.span.from;
  const sameDay = events.filter((item) => {
    const span = eventSpan(item);
    return span && span.from <= day && span.to >= day;
  });
  return byDayLines(agendaByDay(sameDay, day, day));
};

/** 챙길 마감: 안 낸 사람이 있거나, 아직 비공개·받을 사람 0명인 활동(마감 전에 공개·명단을 챙겨야 함). */
export const needsCare = (row) => row.missing > 0 || row.draft === true || !row.total;

/**
 * 내가 받는 활동 가운데 물은 날(지난 날이면 오늘)이나 그 다음 날이 마감이고 챙길 것이 있는 것.
 * 늘 실제 오늘을 기준으로 골라서, 이틀 뒤의 우선순위를 물으면 그날 17:00 마감이 빠지고 다음 주 일이 들어갔다(db43 db2-priority).
 */
export const urgentClosing = (closing = [], today = "", from = today) => {
  const day = from > today ? from : today;
  const next = day ? addDays(day, 1) : "";
  // 안 낸 사람이 있거나, 아직 비공개·받을 사람 0명인 활동(마감 전에 공개·명단을 챙겨야 함).
  return (closing || []).filter((row) => needsCare(row) && (row.closeDay === day || row.closeDay === next));
};

// 할 일 줄의 마지막 「제목」. 이미 챙길 것에 오른 일인지 볼 때 쓴다.
const lastTitle = (line = "") => {
  const titles = String(line).match(/「[^」]+」/g);
  return titles ? titles[titles.length - 1] : "";
};

/**
 * @param {{
 *   events?: object[], gapLines?: string[], dueLines?: string[], meetingNote?: string,
 *   clashLines?: string[], closingLines?: string[], overdueLines?: string[], directLines?: string[],
 *   approvalLines?: string[],
 *   free?: { blocks: Array<{from:string,to:string,minutes:number}>, tasks: string[] } | null,
 * }} input
 */
export const dayLinks = ({
  events = [],
  gapLines = [],
  dueLines = [],
  meetingNote = "",
  clashLines = [],
  closingLines = [],
  overdueLines = [],
  directLines = [],
  approvalLines = [],
  free = null,
  dues = {},
}) => {
  const links = [];
  if (clashLines.length) links.push(`시간 겹침: ${clashLines[0]}${clashLines.length > 1 ? ` (겹침 ${clashLines.length - 1}건 더)` : ""}`);
  const meeting = events.find((item) => MEETING_RE.test(item?.title || ""));
  // 빈칸은 상담 전에 할 일이고, 그 밖의 학생 사실(명부에 없음·다 채움)은 준비할 때 알 것이다.
  const gapNote = /빈칸:/.test(meetingNote);
  const meetingLine = meeting
    ? `「${meeting.title}」(${spanLabel(meeting)}) ${!meetingNote || gapNote ? "전에" : "준비:"} ${meetingNote || "상담에서 나눌 이야기·요청 사항을 정리해 둘 것"}`
    : "";
  // 상담 학생에게 빈칸이 있으면 상담 전에 끝낼 수 있는 가장 구체적인 일이다.
  if (meetingLine && gapNote) links.push(meetingLine);
  const dueAt = closingLines.length || dueLines.length ? links.length : -1; // 마감 줄의 자리(빈 시간을 붙일 곳)
  if (closingLines.length) links.push(`마감 전 확인: ${closingLines[0]}`);
  if (dueLines.length) links.push(`내가 아직 안 낸 활동, 곧 마감: ${dueLines[0]}`);
  // 결재는 할 일 목록에만 있으면 빈 시간 줄 하나에 밀려 답에서 빠졌다(2026-12-14 하루 평가 5번).
  if (approvalLines.length) {
    const first = String(approvalLines[0]).replace(/^\d+\.\s*/, "").replace(/^결재:\s*/, "");
    links.push(`결재 대기 ${approvalLines.length}건: ${first}${approvalLines.length > 1 ? ` 외 ${approvalLines.length - 1}건` : ""}`);
  }
  if (overdueLines.length) links.push(`끝내지 않은 리마인더: ${overdueLines[0]}`);
  const exam = events.find(isExamEvent);
  if (exam && gapLines.length) {
    const first = gapLines[0].replace(/ 비어 있음.*$/, "");
    const more = gapLines.length > 1 ? ` (다른 수업 ${gapLines.length - 1}개도 남음)` : "";
    links.push(`「${exam.title}」(${spanLabel(exam)}) 전에 평가 빈칸이 남아 있음: ${first}${more}`);
  }
  const during = exam ? examClasses(events, exam) : [];
  if (during.length) {
    links.push(
      `「${exam.title}」 기간에 잡힌 내 수업 ${during.length}회(${during.slice(0, 3).join(", ")}${
        during.length > 3 ? " 외" : ""
      }): 시험 시간표에 맞춰 그대로 하는지 확인 필요`
    );
  }
  if (directLines.length) links.push(`답을 기다릴 수 있는 메시지: ${directLines[0]}`);
  if (meetingLine && !gapNote) links.push(meetingLine);
  // 빈 시간 줄은 위에 이미 오른 일을 되풀이하지 않는다(같은 마감이 '곧 마감'과 '빈 시간'에 두 번 나왔다).
  const listed = links.join(" ");
  const task = (free?.tasks || []).find((line) => {
    const title = lastTitle(line);
    return !(title && listed.includes(title)) && !/^(\d+\.\s*)?결재:/.test(line);
  });
  if (task && free.blocks?.length) {
    const longest = [...free.blocks].sort((a, b) => b.minutes - a.minutes)[0];
    links.push(inFreeBlock(longest, `할 수 있는 일: ${String(task).replace(/^\d+\.\s*/, "")}`));
  } else if (free?.blocks?.length) {
    // 할 일 목록이 비어도 마감 전에 챙길 활동이 있으면 그 줄에 빈 시간을 붙인다. 빈 시간을 물으면 넣을 일이 있어야 한다
    // (2026-12-17 하루 정리 측정 db-free-time: 비공개 활동 17:00 마감인데 「휴식·행정 업무」 같은 일반론만 권함).
    // 빈 칸은 조언(dayPlan)과 같은 차례로 나눈다: 먼저 정리할 겹침(늦어도 앞 일정 시작 전)이 앞 빈 칸을 쓴다.
    const [, slot] = placeInFree([{ due: dues.clash || "", fixed: !dues.clash }, { due: dues.closing || "9999-12-31 23:59" }], free.blocks);
    if (dueAt >= 0 && slot) links[dueAt] = inFreeBlock(slot, links[dueAt]);
  }
  return links.slice(0, LINK_CAP);
};

/** 빈 칸 나누기에 쓸 때(dayModel.placeInFree): 첫 겹침의 앞 일정 시작, 급한 마감 활동의 마감 시각. */
export const freeDues = (clashRows = [], closingRows = []) => ({
  clash: clashRows[0]?.at || "",
  closing: closingRows[0] ? `${closingRows[0].closeDay} ${closingRows[0].closeTime}` : "",
});
