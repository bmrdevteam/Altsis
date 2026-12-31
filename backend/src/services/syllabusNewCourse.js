/**
 * 수업 개설 화면의 초안: 강의계획서 글뿐 아니라 개설에 꼭 필요한 칸(수업명·교과·시간·강의실·수강정원)과 고르는 칸까지 채운다.
 *
 * 전에는 따옴표로 준 수업명과 「○○처럼」의 기준 수업에서만 이 칸들이 나와, 초안을 넣고도 사람이 처음부터 골라야 개설할 수 있었다.
 * 고르는 일은 초안을 쓰는 모델이 첫 호출에서 함께 하고, 넣을 수 있는 값인지는 코드가 본다: 교과는 학기 목록의 한 줄, 시간은 학기
 * 시간표 양식의 칸, 강의실은 학기 목록이면서 그 시간에 빈 곳, 고르는 칸은 선택지 하나. 맞지 않는 값은 버린다(그 칸은 빈 채로 남는다).
 * 말에 없어 정한 값은 무엇인지 답에 적는다. 저장은 사람이 화면에서 한다.
 */

import { Syllabus } from "../models/index.js";
import { extractSyllabusChoiceFields } from "./aiPromptPolicy.js";
import { decidesForMe, matchSlots, roomClashes, roomOnList, slotText, subjectOnList, timetableSlots } from "./aiAlterPublic.js";

/** 모델에게 함께 받는 개설 칸. 학점은 시간 수로 코드가 정한다. */
export const NEW_COURSE_FIELDS = Object.freeze(["수업명", "교과", "시간", "강의실", "수강정원"]);
const LIST_MAX = 60;
const CHOICE_MAX = 12;

const idOf = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const rowText = (row) => (Array.isArray(row) ? row.filter(Boolean).join(" > ") : String(row || ""));
const isMine = (course, me) => idOf(course.user) === me || (course.teachers || []).some((one) => idOf(one) === me);

/** 주제를 말하지 않고 맡긴 말인가(「알아서 정해 주세요」). 설정 카드와 함께 오면 앞 말이 윗줄에 붙는다. */
export const leavesItToMe = (message = "") => decidesForMe(String(message || "").trim().split("\n").pop());

/**
 * @param {{ context?: object, choices?: Array<{ field: string }> }} args context.newCourse: 수업 개설 화면이 보낸 지금 칸 값(수정 화면은 보내지 않는다)
 * @returns {Promise<object|null>} 새 수업이 아니면 null
 */
export const loadNewCourse = async ({ academyId, user, season, context = {}, choices = [], loadCourses }) => {
  if (!context.newCourse || typeof context.newCourse !== "object" || context.fromServer || !season?._id) return null;
  const read = loadCourses || (() => Syllabus(academyId).find({ season: season._id }).select("classTitle subject classroom time teachers user").limit(3000).lean());
  const courses = (await read()) || [];
  const me = idOf(user?._id);
  const mine = courses.filter((course) => isMine(course, me));
  const busy = new Set(mine.flatMap((course) => (course.time || []).map((block) => block?.label)));
  const picked = new Set(choices.map((one) => one.field));
  const info = context.currentInfo || {};
  const allSlots = timetableSlots(season.formTimetable?.data || []);
  const onScreen = matchSlots(allSlots, String(context.newCourse.시간 || "").split(",").map((one) => one.trim()).filter(Boolean)).blocks || [];
  // 화면 값의 시간은 칸 이름(「월3」)이라 고른 값과 같은 글(「월 3교시」)로 맞춘다. 정원의 0은 아직 쓰지 않은 것이다.
  const now = Object.fromEntries(
    Object.entries({ ...context.newCourse, 시간: onScreen.length ? slotText(onScreen) : "" })
      .map(([name, value]) => [name, String(value ?? "").trim()])
      .filter(([, value]) => value && Number(value) !== 0)
  );
  return {
    now,
    courses,
    mine,
    season,
    slots: allSlots.filter((slot) => !busy.has(slot.label)),
    choices: extractSyllabusChoiceFields(context.formSyllabus)
      .filter((field) => field.name && field.options?.length && !picked.has(field.name) && !String(info[field.id] ?? info[field.name] ?? "").trim())
      .slice(0, CHOICE_MAX),
  };
};

/** 첫 호출에서 함께 받을 칸 이름. 양식에 같은 이름의 글 칸이 있으면 그 칸이 먼저다. */
export const newCourseFields = (course, formNames = []) =>
  course ? [...NEW_COURSE_FIELDS, ...course.choices.map((field) => field.name)].filter((name) => !formNames.includes(name)) : [];

/** 작성 대상 목록에 함께 적을 개설 칸. 강의실은 말했을 때만 쓴다. */
export const askedOpenFields = (fields = []) => fields.filter((name) => name !== "강의실");

/** 답에 꼭 있어야 하는데 빠진 개설 칸(고를 목록이 없거나 화면에 이미 적은 칸은 빼고). */
export const missedOpenFields = (course, fields = [], items = []) => {
  if (!course) return [];
  const choosable = { 수업명: true, 수강정원: true, 교과: (course.season.subjects?.data || []).length > 0, 시간: course.slots.length > 0 };
  const given = new Set(items.filter((one) => String(one?.value || "").trim()).map((one) => one.field));
  return fields.filter((name) => choosable[name] && !course.now[name] && !given.has(name));
};

/** 빠진 개설 칸만 다시 받는 지시문. 글 칸을 다 쓰고 개설 칸은 요약에서만 「골라 두었다」고 한 답이 세 번에 두 번이었다(2026-12-31 측정). */
export const newCourseRefill = (course, fields = [], items = [], message = "") => `학교 수업을 여는 화면의 칸을 고릅니다. 아래 계획서에 맞는 값을 골라 JSON 객체 하나만 출력하세요.
{ "summary": "", "items": [ { "field": "칸 이름", "value": "값" } ] }

## 선생님이 한 말
${message}

## 이 수업의 계획서
${items.filter((one) => one.value).map((one) => `- ${one.field}: ${String(one.value).slice(0, 300)}`).join("\n")}
${newCourseBlock(course, fields)}`;

/** 첫 호출 지시문에 붙일 칸과 고를 수 있는 값. */
export const newCourseBlock = (course, fields = []) => {
  if (!course || !fields.length) return "";
  const { season, now, slots, mine } = course;
  const subjects = (season.subjects?.data || []).map(rowText).filter(Boolean);
  const rooms = (season.classrooms || []).filter(Boolean);
  const filled = Object.entries(now);
  const lines = [
    "## 수업 개설 칸 (작성 대상과 같은 items에 함께 넣음)",
    "새 수업을 여는 화면입니다. 선생님이 말한 값은 그대로 쓰고, 말하지 않은 값은 묻지 말고 알맞게 골라 아래 칸도 채우세요. 고른 값은 화면이 따로 알리니 이 칸 이야기는 summary에 쓰지 마세요.",
    filled.length ? `지금 화면에 적힌 값(바꾸라는 말이 없으면 같은 값을 그대로): ${filled.map(([name, value]) => `${name} ${value}`).join(", ")}` : "",
    mine.length ? `이 선생님이 이번 학기에 이미 연 수업(같은 수업을 또 만들지 말고, 주제를 맡겼으면 이 분야에서 고름): ${mine.slice(0, 12).map((one) => `${one.classTitle}(${rowText(one.subject)})`).join(", ")}` : "",
    `- "수업명": 학생이 무엇을 배우는지 드러나는 이름`,
    `- "교과": 다음 가운데 하나를 글자 그대로. ${subjects.slice(0, LIST_MAX).join(" | ") || "(목록 없음 — 이 칸은 빼세요)"}`,
    `- "시간": 다음 칸에서만 골라 쉼표로. 몇 교시인지 말이 없으면 서로 다른 요일로 두 칸. ${slotText(slots.slice(0, LIST_MAX)) || "(고를 칸 없음 — 이 칸은 빼세요)"}`,
    `- "강의실": 선생님이 강의실을 말했을 때만. 다음 가운데 하나. ${rooms.slice(0, LIST_MAX).join(" | ") || "(목록 없음)"}`,
    `- "수강정원": 숫자만. 말이 없으면 20`,
    ...course.choices.map((field) => `- ${JSON.stringify(field.name)}: 다음 가운데 하나를 글자 그대로. ${field.options.map((one) => one.text).filter(Boolean).slice(0, 20).join(" | ")}`),
  ];
  return `\n${lines.filter(Boolean).join("\n")}\n`;
};

/**
 * 모델이 고른 개설 칸을 넣을 수 있는 값으로 맞춘다. 맞지 않으면 버린다.
 * @param {Array<{ field: string, value: string }>} items 첫 호출이 낸 칸
 * @param {string} message 이번 말(말한 값과 정해 준 값을 가른다)
 * @returns {{ values: Record<string, string>, time: object[], items: object[], assumed: string[] }}
 */
export const newCourseValues = (course, items = [], message = "") => {
  const out = { values: {}, time: [], items: [], assumed: [] };
  if (!course) return out;
  const said = squash(message);
  const given = (name) => String(items.find((one) => one.field === name)?.value || "").trim();
  const put = (name, value, wasSaid) => {
    // 이미 적은 칸은 이번 말에 나온 값으로만 바꾼다.
    if (!value || squash(course.now[name]) === squash(value) || (course.now[name] && !wasSaid)) return;
    out.values[name] = value;
    if (!wasSaid) out.assumed.push(name);
  };
  const title = given("수업명").slice(0, 80);
  put("수업명", title, said.includes(squash(title)));
  const row = given("교과") ? subjectOnList(course.season, given("교과")).row : null;
  if (row) put("교과", rowText(row), said.includes(squash(Array.isArray(row) ? row[row.length - 1] : row)));
  const limit = given("수강정원").match(/\d+/)?.[0] || "";
  put("수강정원", limit, limit && (String(message).match(/\d+/g) || []).includes(limit));

  const times = given("시간").split(/\s*[,·/]\s*/).filter(Boolean);
  const matched = times.length ? matchSlots(course.slots, times) : { error: "none" };
  const room = given("강의실") ? roomOnList(course.season.classrooms, given("강의실")) : {};
  const roomSaid = room.name && said.includes(squash(room.name));
  if (!matched.error) {
    const text = slotText(matched.blocks);
    put("시간", text, text.split(", ").every((one) => said.includes(squash(one)) || said.includes(squash(one).replace("교시", ""))));
    if (out.values.시간) {
      out.values.학점 = String(matched.blocks.length);
      if (out.assumed.includes("시간")) out.assumed.push("학점");
      out.time = matched.blocks;
    }
    if (roomSaid && !roomClashes(course.courses, { classroom: room.name, blocks: matched.blocks }).length) put("강의실", room.name, true);
  }
  for (const field of course.choices) {
    const value = given(field.name);
    const option = field.options.find((one) => one.text === value) || field.options.find((one) => one.text && squash(one.text) === squash(value));
    if (!option) continue;
    out.items.push({ field: field.name, value: option.text });
    if (!said.includes(squash(option.text))) out.assumed.push(field.name);
  }
  return out;
};

/** 말에 없어 고른 값을 알리는 한 줄(없으면 ""). */
export const assumedNote = (assumed = []) => (assumed.length ? `말씀이 없어 제가 정한 칸: ${assumed.join(", ")}. 화면에서 바꾸실 수 있습니다.` : "");
