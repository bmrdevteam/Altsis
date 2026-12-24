/**
 * manage_course 「time」: 내 수업의 수업 시간(요일·교시)을 바꾸는 카드 계획.
 *
 * 저장은 수업 수정 화면과 같은 controllers/syllabuses.updateV2라서 규칙도 화면과 같다:
 * 수강생이 있는 수업은 시간을 바꿀 수 없고, 같은 강의실을 같은 칸에 쓰는 수업이 있으면 저장하지 않는다.
 * 카드 전에 이 둘을 코드가 먼저 세어 말한다(모델이 카드부터 내고 저장에서 실패하지 않게).
 * 칸은 학기 시간표 양식에서 읽는다(lib/timetableSlots.js).
 */
import { say, sayAs, sayJoin } from "../../core/say.js";
import { createHash } from "crypto";
import { particle, quoteWith } from "../../core/particle.js";
import { choiceInfoSelect, peersNote, sameChoicePeers, syllabusSaveFields } from "./syllabusWrite.js";
import { matchSlots, readSaidPeriod, roomClashes, slotText, sortBlocks, timetableSlots } from "./timetableSlots.js";
import { blockDay, blockPeriod } from "./timeBlock.js";

const idText = (value) => String(value?._id ?? value ?? "");
/** 확인 카드 표의 맨 윗줄: 어느 수업을 바꾸는지(수업 이름은 사용자 글 — 값 그대로, 이름표는 화면이 그 언어로 그린다). */
export const courseField = (syllabus) => ({ label: "수업", value: String(syllabus?.classTitle || "") });
const labelsOf = (blocks = []) => blocks.map((block) => String(block?.label || "")).sort();
export const timePin = (syllabus) =>
  createHash("sha1")
    .update(JSON.stringify([idText(syllabus), "time", labelsOf(syllabus?.time), Number(syllabus?.count) || 0, String(syllabus?.classroom || "")]))
    .digest("hex")
    .slice(0, 12);

/** 학기 시간표 양식과 같은 학기 다른 수업(강의실·시간 칸만). 시험에서는 ctx.deps.loadTimeContext. */
const loadTimeContext = async (ctx, seasonId) => {
  if (ctx.deps?.loadTimeContext) return ctx.deps.loadTimeContext(seasonId);
  const { Season, Syllabus } = await import("../../../models/index.js");
  const season = await Season(ctx.academyId).findById(seasonId).select("formTimetable formSyllabus").lean();
  const fields = syllabusSaveFields(season?.formSyllabus);
  const courses = await Syllabus(ctx.academyId).find({ season: seasonId }).select(`classTitle classroom time ${choiceInfoSelect(fields)}`.trim()).limit(1000).lean();
  return { formData: season?.formTimetable?.data || [], courses: courses || [], fields };
};

/**
 * 강의실을 바꾸기 전에 같은 시간에 그 강의실을 쓰는 수업을 센다. 예전에는 저장할 때만 알아, 「강의실과 정원」을 한 카드에
 * 묶은 요청이 강의실만 실패하고 정원은 저장됐다(#1968 68R). 막히면 카드 전에 까닭을, 아니면 "".
 */
export const classroomClashError = async (ctx, syllabus, classroom) => {
  if (!String(classroom || "").trim()) return "";
  const { courses } = await loadTimeContext(ctx, syllabus.season);
  const clash = roomClashes(courses, { classroom, blocks: syllabus.time || [], selfId: String(syllabus._id) });
  return clash.length ? `같은 시간에 강의실 ${quoteWith(classroom, "을/를")} 쓰는 수업이 있어 바꿀 수 없습니다: ${clash.slice(0, 5).join(", ")}. 다른 강의실을 고를지 사용자에게 물으세요.` : "";
};

const slotKey = (block) => `${blockDay(block)}|${blockPeriod(block)}`;
/** 말에 나온 요일·교시(「목요일 3교시에서」, 「월2는」). 숫자 앞까지만 읽어 조사를 떼고, 요일만 있는 말은 다음 낱말과 잇는다. */
export const saidSlotKeys = (message) => {
  const tokens = String(message || "").split(/\s+/).filter(Boolean);
  const keys = new Set();
  tokens.forEach((token, index) => {
    const next = tokens[index + 1] || "";
    const joined = !/\d/.test(token) && /^\d/.test(next) ? token + next : token;
    const read = readSaidPeriod(joined.match(/^(\D*\d{1,2})/)?.[1]);
    if (read) keys.add(`${read.weekday}|${read.period}`);
  });
  return keys;
};

/**
 * 「목 3교시를 목 5교시로」처럼 지금 교시 하나를 바꾸라는 말이면, 말하지 않은 지금 교시는 그대로 둔다(#1159 41R:
 * 모델이 바꾼 뒤 전체 대신 새 교시만 넘겨 월 2교시까지 빠짐). 지금 교시를 하나도 말하지 않았으면 넘긴 교시가 전체다.
 */
export const keepUnsaid = (current = [], next = [], message) => {
  const said = saidSlotKeys(message);
  if (!current.some((block) => said.has(slotKey(block)))) return { blocks: next, kept: [] };
  const labels = new Set(next.map((block) => block.label));
  const kept = current.filter((block) => !labels.has(block.label) && !said.has(slotKey(block)));
  return { blocks: sortBlocks([...next, ...kept]), kept };
};

/**
 * @param {object} ctx
 * @param {object} syllabus 그 수업의 지금 값 전체
 * @param {string[]} periods 사용자가 말한 새 교시들
 */
export const planCourseTime = async (ctx, syllabus, periods) => {
  if (!periods?.length) return { error: "새 수업 시간(요일·교시, 예: 월 3교시)을 사용자에게 물으세요." };
  const count = Number(syllabus.count) || 0;
  if (count > 0) {
    return {
      error: `${quoteWith(syllabus.classTitle, "은/는")} 수강생이 ${count}명 있어 수업 시간을 바꿀 수 없습니다(수업 수정 화면과 같은 규칙: 수강생이 신청한 시간이 바뀌기 때문). 수강생이 없는 수업만 시간을 바꿀 수 있습니다.`,
    };
  }
  const { formData, courses, fields = [] } = await loadTimeContext(ctx, syllabus.season);
  const slots = matchSlots(timetableSlots(formData), periods);
  if (slots.error) return { error: slots.error };
  const { blocks, kept } = keepUnsaid(syllabus.time || [], slots.blocks, ctx.taskRequest || ctx.userMessage);
  const matched = { blocks };
  const keptText = kept.length ? sayAs(`말에 없던 ${slotText(kept)}${particle(slotText(kept), "은/는")} 그대로 둡니다.`, "say.note.timeKept", { slots: slotText(kept) }).text : "";
  const before = slotText(syllabus.time || []);
  const after = slotText(matched.blocks);
  if (labelsOf(syllabus.time).join("|") === labelsOf(matched.blocks).join("|")) return { error: `「${syllabus.classTitle}」의 수업 시간은 이미 ${after}입니다.` };
  const clash = roomClashes(courses, { classroom: syllabus.classroom, blocks: matched.blocks, selfId: idText(syllabus) });
  if (clash.length) {
    return {
      error: `같은 시간에 강의실 ${quoteWith(syllabus.classroom, "을/를")} 쓰는 수업이 있어 저장할 수 없습니다: ${clash.slice(0, 5).join(", ")}. 다른 교시를 고르거나 강의실을 먼저 바꿀지(manage_course classroom) 사용자에게 물으세요.`,
    };
  }
  // 같은 교시·같은 수강대상(고르는 칸 값) 수업은 막지 않고 알린다(#1703).
  const peers = peersNote(sameChoicePeers(courses, fields, syllabus.info || {}, matched.blocks, idText(syllabus)));
  const note = sayJoin([keptText, syllabus.classroom ? say("say.note.classroomKept", { name: syllabus.classroom }).text : "", peers].filter(Boolean), " ");
  return {
    summary: `「${syllabus.classTitle}」의 수업 시간을 ${before} → ${after}${particle(after, "으로/로")} 바꿉니다(수강생 0명). 이 카드는 수업 시간만 바꿉니다.${keptText ? ` ${keptText}` : ""}${peers ? ` ${peers}` : ""}`,
    input: { course: idText(syllabus), action: "time", periods: matched.blocks.map((block) => block.label) },
    pin: timePin(syllabus),
    card: { fields: [courseField(syllabus), { label: "수업 시간", value: after, before }], note: note || undefined },
    blocks: matched.blocks,
  };
};

/** 카드를 누른 뒤: 카드의 칸 이름으로 다시 시간 블록을 짓는다(그사이 양식이 바뀌었으면 막는다). */
export const commitBlocks = async (ctx, syllabus, labels) => {
  const { formData } = await loadTimeContext(ctx, syllabus.season);
  const matched = matchSlots(timetableSlots(formData), labels);
  return matched.error ? { error: "카드를 만든 뒤 학기 시간표 양식이 바뀌었습니다. 다시 요청해 주세요." } : matched;
};

export const sameTime = (syllabus, labels) => labelsOf(syllabus?.time).join("|") === [...labels].map(String).sort().join("|");
