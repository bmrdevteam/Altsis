/**
 * manage_course 「time」: 내 수업의 수업 시간(요일·교시)을 바꾸는 카드 계획.
 *
 * 저장은 수업 수정 화면과 같은 controllers/syllabuses.updateV2라서 규칙도 화면과 같다:
 * 수강생이 있는 수업은 시간을 바꿀 수 없고, 같은 강의실을 같은 칸에 쓰는 수업이 있으면 저장하지 않는다.
 * 카드 전에 이 둘을 코드가 먼저 세어 말한다(모델이 카드부터 내고 저장에서 실패하지 않게).
 * 칸은 학기 시간표 양식에서 읽는다(lib/timetableSlots.js).
 */
import { createHash } from "crypto";
import { particle, quoteWith } from "../../core/particle.js";
import { choiceInfoSelect, peersNote, sameChoicePeers, syllabusSaveFields } from "./syllabusWrite.js";
import { matchSlots, roomClashes, slotText, timetableSlots } from "./timetableSlots.js";

const idText = (value) => String(value?._id ?? value ?? "");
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
  const matched = matchSlots(timetableSlots(formData), periods);
  if (matched.error) return { error: matched.error };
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
  const note = [syllabus.classroom ? `강의실 「${syllabus.classroom}」 그대로.` : "", peers].filter(Boolean).join(" ");
  return {
    summary: `「${syllabus.classTitle}」의 수업 시간을 ${before} → ${after}${particle(after, "으로/로")} 바꿉니다(수강생 0명). 강의실·정원 등 다른 수업 정보는 그대로입니다.${peers ? ` ${peers}` : ""}`,
    input: { course: idText(syllabus), action: "time", periods: matched.blocks.map((block) => block.label) },
    pin: timePin(syllabus),
    card: { fields: [{ label: "수업 시간", value: after, before }], note: note || undefined },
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
