/**
 * 이번 학기에 새 수업을 개설한다(#1159 P1-11). 확인 카드를 누른 뒤에만 저장한다.
 *
 * 그동안 「새 수업 개설해 줘」에는 수업 > 「수업 개설」 화면으로 가라는 말뿐이었다(manage_course notFor, #797 #798).
 * 저장은 그 화면과 같은 controllers/syllabuses.create를 같은 사용자로 부른다. 그래서 강의계획서 권한, 강의실 겹침(409),
 * 교사 칸 규칙(새 수업의 담당 교사는 모두 승인 전으로 시작)이 화면과 같다.
 * 화면이 하는 일을 코드가 먼저 정한다. 모델은 사용자가 말한 이름·교시를 넘기기만 한다.
 *  - 교과목: 학기 교과목 목록의 한 줄(lib/seasonLists.js subjectOnList). 목록에 없으면 지어내지 않는다.
 *  - 수업 시간: 학기 시간표 양식의 칸(lib/timetableSlots.js). 학점은 화면처럼 고른 칸 수.
 *  - 강의실: 학기 강의실 목록(roomOnList), 같은 칸에 같은 강의실을 쓰는 수업이 있으면 카드 전에 막는다.
 *  - 담당 교사: 말하지 않으면 나(화면도 교사면 나를 넣는다). 말하면 이번 학기 교사 등록에서 한 명씩.
 *  - 강의계획서 양식의 필수 칸: 비어 있으면 카드를 만들지 않고 칸 이름을 돌려준다(화면도 필수 칸이 비면 저장하지 않는다).
 */

import { coursePath } from "../lib/screenPaths.js";
import { openTitle, say, sayField, sayJoin, sayWord } from "../../core/say.js";
import { peopleValue } from "../lib/courseCard.js";
import { createHash } from "crypto";
import { z } from "zod";
import { decidesForMe } from "../../core/decideForMe.js";
import { AlterError } from "../../core/errors.js";
import { asksOnly } from "../../routing/rules/intent.js";
import { particle, quoteWith } from "../../core/particle.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { chatOnly } from "../lib/chatOnly.js";
import { callController } from "../lib/controllerCall.js";
import { listText, roomOnList, subjectOnList } from "../lib/seasonLists.js";
import {
  SYLLABUS_VALUE_MAX,
  choiceInfoSelect,
  nextSyllabusInfo,
  peersNote,
  planSyllabusSave,
  sameChoicePeers,
  statedChoices,
  syllabusFieldList,
  syllabusSaveFields,
} from "../lib/syllabusWrite.js";
import { matchSlots, roomClashes, slotText, timetableSlots } from "../lib/timetableSlots.js";

const MAX_TEACHERS = 8;
const ENTRY_MAX = 40;

const input = z
  .object({
    classTitle: z.string().trim().min(1).max(80).describe("새 수업 이름"),
    subject: z.string().trim().min(1).max(80).describe("교과목(학기 교과목 목록의 「교과 / 과목」 또는 과목 이름)"),
    periods: z.array(z.string().trim().min(1).max(20)).min(1).max(20).describe("수업 시간 전체(예: [\"월 3교시\", \"수 4교시\"]). 학점은 칸 수로 정해짐"),
    classroom: z.string().trim().max(40).optional().describe("강의실 이름(학기 강의실 목록, 비우면 강의실 없음)"),
    limit: z.number().int().min(0).max(999).optional().describe("수강정원(0은 제한 없음). 사용자가 말하지 않았으면 비움"),
    teachers: z.array(z.string().trim().min(1).max(40)).max(MAX_TEACHERS).optional().describe("담당 교사 이름. 비우면 나"),
    entries: z
      .array(
        z
          .object({
            field: z.string().trim().min(1).max(60).describe("강의계획서 양식의 칸 이름"),
            value: z.string().max(SYLLABUS_VALUE_MAX).describe("그 칸에 넣을 글. 고르는 칸은 선택지 이름"),
          })
          .strict()
      )
      .max(ENTRY_MAX)
      .optional()
      .describe("강의계획서 칸 값(필수 칸은 채워야 개설됨)"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const limitText = (limit) => (Number(limit) > 0 ? `${limit}명` : "제한 없음");
const pinOf = (parts) => createHash("sha1").update(JSON.stringify(parts)).digest("hex").slice(0, 12);

/**
 * 이번 학기 양식·목록, 내 등록, 학기 교사 등록, 학기 수업(강의실·시간·담당 교사). 시험에서는 ctx.deps.loadCreateCourse.
 */
const loadContext = async (ctx) => {
  if (ctx.deps?.loadCreateCourse) return ctx.deps.loadCreateCourse();
  const { Registration, Season, Syllabus } = await import("../../../models/index.js");
  const academyId = ctx.academyId;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = ctx.user?._id;
  if (!academyId || !seasonId || !userId) return { error: "이번 학기를 찾지 못해 수업을 개설할 수 없습니다." };
  const [season, mine, teachers] = await Promise.all([
    Season(academyId).findById(seasonId).select("formTimetable formSyllabus subjects classrooms isActivated").lean(),
    Registration(academyId).findOne({ season: seasonId, user: userId }).select("user userId userName role permissionSyllabusV2").lean(),
    Registration(academyId).find({ season: seasonId, role: "teacher" }).select("user userId userName").limit(1000).lean(),
  ]);
  if (!season) return { error: "이번 학기를 찾지 못해 수업을 개설할 수 없습니다." };
  // 고르는 칸 값만 함께 읽는다(같은 교시·같은 수강대상 알림, #1703).
  const choiceSelect = choiceInfoSelect(syllabusSaveFields(season.formSyllabus));
  const courses = await Syllabus(academyId).find({ season: seasonId }).select(`classTitle classroom time teachers user ${choiceSelect}`.trim()).limit(3000).lean();
  return { season: { ...season, _id: seasonId }, mine, teachers: teachers || [], courses: courses || [] };
};

const teacherOf = (row) => ({ _id: idText(row.user), userId: String(row.userId || ""), userName: String(row.userName || "") });

/** 담당 교사. 말하지 않으면 나(교사로 등록된 경우), 말하면 이름이나 아이디마다 학기 교사 등록 하나. */
const pickTeachers = (ctx, mine, rows, said) => {
  if (!said?.length) {
    if (mine?.role === "teacher") return { teachers: [teacherOf(mine)] };
    return { error: "이번 학기에 교사로 등록돼 있지 않아 담당 교사를 정할 수 없습니다. 담당 교사 이름(teachers)을 사용자에게 물으세요." };
  }
  const out = [];
  for (const name of said) {
    const text = String(name).trim();
    const exact = rows.filter((row) => row.userName === text || row.userId === text);
    const hits = exact.length ? exact : rows.filter((row) => squash(row.userName).includes(squash(text)));
    if (!hits.length) return { error: `${quoteWith(text, "은/는")} 이번 학기 교사 명단에 없습니다. 이름을 다시 확인해 달라고 사용자에게 물으세요.` };
    if (hits.length > 1) return { error: `「${text}」에 맞는 교사가 여럿입니다: ${hits.slice(0, 8).map((row) => `${row.userName}(${row.userId})`).join(", ")}. 어느 선생님인지 사용자에게 물으세요.` };
    if (!out.some((one) => one._id === idText(hits[0].user))) out.push(teacherOf(hits[0]));
  }
  return { teachers: out };
};

/** 같은 칸에 이미 맡은 수업(담당 교사 기준). 막지 않고 카드에 적는다(화면도 막지 않음). */
const teacherClashes = (courses, teachers, blocks) => {
  const ids = new Set(teachers.map((one) => one._id));
  const labels = new Set(blocks.map((block) => block.label));
  return courses
    .filter((course) => (course.teachers || []).some((one) => ids.has(idText(one))))
    .filter((course) => (course.time || []).some((block) => labels.has(block.label)))
    .map((course) => `「${course.classTitle || "제목 없는 수업"}」`);
};

/** 필수 칸 가운데 이번에 채우지 않은 칸. */
const missingRequired = (fields, changes) => {
  const filled = new Set(changes.map((one) => one.id));
  return fields.filter((field) => field.required && !filled.has(field.id));
};

/**
 * 필수 칸이 빌 때의 다음 길. 강의계획서 글은 Alter가 지을 수 있는 초안이고 카드에 칸마다 보이므로,
 * 사용자가 내용을 주지 않았으면 묻는 대신 짓게 한다(13칸 되묻기는 화면보다 느리고 「못 한다」로 끝나기 쉬움).
 */
const missingNote = (missing) =>
  `강의계획서 양식의 필수 칸 ${missing.length}개가 비어 있습니다(화면과 같은 규칙): ${syllabusFieldList(missing, 20)}. ` +
  "사용자가 강의계획서 내용을 따로 주지 않았으면 묻지 말고, 수업 이름·교과목·시간에 맞는 짧은 초안을 칸마다 지어 이 칸들을 모두 한 번에 entries에 넣어(field는 「」 안 이름 그대로) create_course를 바로 다시 부르세요(앞서 넣은 칸도 다시 넣음). " +
  "고르는 칸은 괄호 안 선택지 가운데 하나만. 지은 값은 카드에 칸마다 보이고 개설 뒤에도 고칠 수 있습니다. 사용자가 직접 쓰겠다고 했을 때만 물으세요.";

/** 「알아서 정해 주세요」인데 정원을 넘기지 않았을 때의 값. 카드에 보이고 누르기 전에 바꿀 수 있다. */
const LIMIT_FOR_ME = 20;

/** 맡긴 말일 때의 사실: 되묻지 않고 고를 수 있게 교과목과 내 빈 교시를 준다. 예시만 적고 「이대로 개설할까요?」로 끝났다(2026-12-30 신고). */
const decideNeeds = async (ctx, subjects) => {
  const { season, courses = [], mine } = await loadContext(ctx);
  if (!season) return "";
  const me = idText(mine?.user);
  const busy = new Set(courses.filter((course) => (course.teachers || []).some((one) => idText(one) === me)).flatMap((course) => (course.time || []).map((block) => block.label)));
  const free = timetableSlots(season.formTimetable?.data || []).filter((slot) => !busy.has(slot.label));
  return (
    `[새 수업 개설: 사용자가 값을 맡김] 묻거나 예시만 적지 말고, 앞 말에 나온 값은 지키고 나머지는 골라 이번 턴에 create_course를 부릅니다. 교과목은 이 목록에서: ${listText(subjects, 12)}. ` +
    `수업 시간은 사용자의 빈 교시에서(말이 없으면 서로 다른 요일 두 칸): ${slotText(free.slice(0, 40))}. 정원은 말이 없으면 ${LIMIT_FOR_ME}. 값은 확인 카드에서 보고 바꿉니다.`
  );
};

/**
 * 턴 앞 사실: 이번 학기 강의계획서 양식의 필수 칸(defineTool preread, agent/toolPrereads.js).
 * 필수 칸을 첫 호출 결과로만 알리면 거절 뒤 한 번 더 부른다(측정 nc-full 5.01 Alt, 단계 2). 묻기만 하는 말이면 읽지 않는다.
 */
const prereadSyllabus = async (ctx, message) => {
  if (ctx.pageContext?.pageType === "syllabus-edit" || asksOnly(message)) return "";
  let season = null;
  if (ctx.deps?.loadCreateCourse) season = (await ctx.deps.loadCreateCourse())?.season;
  else if (ctx.academyId && (ctx.seasonId || ctx.season?._id)) {
    const { Season } = await import("../../../models/index.js");
    season = await Season(ctx.academyId).findById(String(ctx.seasonId || ctx.season._id)).select("formSyllabus subjects").lean();
  }
  if (!season) return "";
  const subjects = (Array.isArray(season.subjects?.data) ? season.subjects.data : []).map((row) => (Array.isArray(row) ? row.filter(Boolean).join(" / ") : String(row || ""))).filter(Boolean);
  // newtools r12 nc-bare(「새 수업 하나 개설해 줘」): 교과목을 지어 부름 → 거절 → 검색 → 정원 거절 → 묻기, 4단계 6.95 Alt.
  const needs = (decidesForMe(message) && subjects.length && (await decideNeeds(ctx, subjects))) ||
    `[새 수업 개설에 꼭 필요한 값] 수업 이름, 교과목(이번 학기 목록: ${subjects.length ? listText(subjects, 12) : "비어 있음"}), 수업 시간, 수강정원(limit, 0은 제한 없음). ` +
    "새 수업을 개설하라는 말에 이 중 빠진 값이 있으면 지어내거나 찾아보지 말고 create_course를 부르기 전에 빠진 값을 한 번에 묻습니다.";
  const required = syllabusSaveFields(season.formSyllabus).filter((field) => field.required);
  if (!required.length) return needs;
  return (
    `${needs}\n[새 수업 개설: 이번 학기 강의계획서 필수 칸 ${required.length}개] ${syllabusFieldList(required, 20)}. ` +
    "새 수업을 개설하라는 말이면 사용자가 강의계획서 내용을 주지 않았어도 묻지 말고, 수업 이름·교과목에 맞는 짧은 초안을 칸마다 지어 첫 create_course 호출의 entries에 모두 넣으세요(field는 「」 안 이름 그대로, 고르는 칸은 선택지 하나). 개설이 아니면 이 사실은 쓰지 않습니다."
  );
};

const CARD_ENTRY_MAX = 12;

/** 카드 둘째 덩이: 넣을 강의계획서 칸(누르기 전에 지은 초안을 보게). */
const syllabusCard = (changes) =>
  changes.length
    ? {
        title: "강의계획서",
        fields: changes.slice(0, CARD_ENTRY_MAX).map((one) => ({ label: one.name, value: one.choice ? one.shown : one.value })),
        note: sayJoin([changes.length > CARD_ENTRY_MAX ? say("say.note.moreCells", { n: changes.length - CARD_ENTRY_MAX }).text : "", say("say.note.editableAfterOpen").text].filter(Boolean), " "),
      }
    : null;

const plan = async (ctx, given) => {
  const data = given.limit === undefined && ctx.decideForMe ? { ...given, limit: LIMIT_FOR_ME } : given;
  const loaded = await loadContext(ctx);
  if (loaded.error) return { error: loaded.error };
  const { season, mine, courses } = loaded;
  if (!mine) return { error: "이번 학기에 등록돼 있지 않아 수업을 개설할 수 없습니다. 학기 등록은 학교 관리자가 합니다." };
  if (!mine.permissionSyllabusV2) {
    return { error: "이번 학기 수업 개설(강의계획서) 권한이 없습니다. 권한은 학교 관리자가 학기 설정의 강의계획서 권한에서 엽니다. 이 권한 없이 개설하는 다른 길은 없습니다." };
  }
  const subject = subjectOnList(season, data.subject);
  if (subject.error) return { error: subject.error };
  const matched = matchSlots(timetableSlots(season.formTimetable?.data || []), data.periods || []);
  if (matched.error) return { error: matched.error };
  const room = roomOnList(season.classrooms, data.classroom || "");
  if (room.error) return { error: room.error };
  const clash = roomClashes(courses, { classroom: room.name, blocks: matched.blocks });
  if (clash.length) {
    return { error: `같은 시간에 강의실 ${quoteWith(room.name, "을/를")} 쓰는 수업이 있어 개설할 수 없습니다: ${clash.slice(0, 5).join(", ")}. 다른 교시나 강의실을 사용자에게 물으세요.` };
  }
  if (data.limit === undefined) return { error: "수강정원(limit, 0은 제한 없음)을 사용자에게 물으세요. 화면에서도 정해야 개설됩니다." };
  const picked = pickTeachers(ctx, mine, loaded.teachers, data.teachers);
  if (picked.error) return { error: picked.error };
  const fields = syllabusSaveFields(season.formSyllabus);
  // 요청 글에 적힌 선택지(「2학년 국어로 개설」의 2학년)는 모델이 entries에 넣지 않아도 코드가 고르고 카드에 출처를 적는다(#1703).
  // 정원을 되물은 뒤 「20명」으로 이어진 턴이면 처음 요청까지 합친 taskRequest를 읽는다.
  const stated = statedChoices(fields, ctx.taskRequest || ctx.userMessage, { skip: [data.classTitle, data.subject], given: data.entries || [] });
  const statedIds = new Set(stated.map((one) => one.field));
  const saved = planSyllabusSave({ fields, info: {}, entries: [...(data.entries || []), ...stated] });
  const missing = missingRequired(fields, saved.changes);
  // 칸 이름이 틀린 것과 빈 필수 칸을 한 번에 알린다. 따로 알리면 고칠 때마다 한 번 더 부른다(측정 nc-full 3단계).
  if (saved.problems.length || missing.length) {
    const wrong = saved.problems.length ? `강의계획서 칸을 맞추지 못했습니다: ${saved.problems.join("; ")}. 양식의 칸: ${syllabusFieldList(fields, 30)}.` : "";
    return { error: [wrong, missing.length ? missingNote(missing) : "맞추지 못한 칸만 고쳐 다시 부르세요."].filter(Boolean).join(" ") };
  }
  const title = data.classTitle.trim();
  const teachers = picked.teachers;
  const time = slotText(matched.blocks);
  const point = matched.blocks.length;
  const info = nextSyllabusInfo({}, saved.changes);
  const subjectText = subject.row.join(" / ");
  const teacherText = teachers.map((one) => one.userName).join(", ");
  const sameName = courses.filter((course) => squash(course.classTitle) === squash(title) && (course.teachers || []).some((one) => teachers.some((t) => t._id === idText(one))));
  const busy = teacherClashes(courses, teachers, matched.blocks);
  const fromRequest = saved.changes.filter((one) => statedIds.has(one.id));
  const notes = [
    sameName.length ? say("say.note.sameNameCourses", { n: sameName.length }).text : "",
    busy.length ? say("say.note.teacherBusy", { list: busy.slice(0, 3).join(", ") }).text : "",
    fromRequest.length ? say("say.note.syllabusFromRequest", { list: fromRequest.map((one) => `${one.name} ${one.shown}`).join(", ") }).text : "",
    peersNote(sameChoicePeers(courses, fields, info, matched.blocks)),
  ].filter(Boolean);
  const entries = saved.changes.map((one) => ({ field: one.id, value: one.choice ? one.shown : one.value }));
  const normalized = {
    classTitle: title,
    subject: subjectText,
    periods: matched.blocks.map((block) => block.label),
    classroom: room.name,
    limit: data.limit,
    teachers: teachers.map((one) => one.userId),
    ...(entries.length ? { entries } : {}),
  };
  const body = { season: idText(season), subject: subject.row, classTitle: title, teachers, time: matched.blocks, classroom: room.name, point, limit: data.limit, info };
  return {
    body,
    summary:
      `새 수업 「${title}」${particle(title, "을/를")} 개설합니다: ${subjectText}, ${time}(${point}학점), 강의실 ${room.name || "없음"}, 정원 ${limitText(data.limit)}, 담당 교사 ${teacherText}` +
      `${saved.changes.length ? `, 강의계획서 ${saved.changes.length}칸` : ""}. ` +
      "새 수업은 담당 교사가 모두 승인하기 전까지 승인 전이라 수강신청·초대가 열리지 않습니다." +
      (notes.length ? ` ${notes.join(" ")}` : ""),
    input: normalized,
    pin: pinOf([body.season, body.subject, normalized.periods, body.classroom, body.limit, teachers.map((one) => one._id), info, title]),
    card: [
      {
        fields: [
          { label: "수업", value: title },
          { label: "교과목", value: subjectText },
          { label: "수업 시간", value: `${time} (${point}학점)` },
          sayField("강의실", room.name || sayWord("say.word.none")),
          sayField("수강정원", Number(data.limit) > 0 && limitText(data.limit) === `${data.limit}명` ? peopleValue(data.limit) : limitText(data.limit) === sayWord("say.word.noLimit").text ? sayWord("say.word.noLimit") : limitText(data.limit)),
          { label: "담당 교사", value: teacherText },
        ],
        note: sayJoin([say("say.note.opensUnconfirmed").text, ...notes], " "),
      },
      syllabusCard(saved.changes),
    ].filter(Boolean),
  };
};

const syllabusApi = async (ctx) => ctx.deps?.syllabusControllers || (await import("../../../controllers/syllabuses.js"));

export default defineTool({
  name: "create_course", mcp: "off",
  label: "수업 개설",
  activity: "새 수업을 준비하는 중",
  description:
    "이번 학기에 새 수업을 개설합니다(수업 > 「수업 개설」 화면과 같음). 수업 이름·교과목·수업 시간(교시)·수강정원이 필요하고(빠지면 묻고, 맡겼으면 골라 부르세요), 강의실·담당 교사(비우면 나)는 선택입니다. 교과목·교시·강의실·같은 이름 수업은 도구가 맞춰 봅니다(먼저 찾지 말고 바로 부르세요). 강의계획서 필수 칸(턴 앞 사실의 「」 이름)은 내용을 안 주었으면 초안을 지어 첫 호출 entries에 넣습니다. 새 수업은 승인 전으로 시작합니다. 이미 있는 수업을 고치는 일은 manage_course입니다.",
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
  promptHints: ["새 수업 개설(「새로 열어」 포함): 먼저 찾지 말고 create_course."],
  include: (deps = {}) => chatOnly(deps) && wantsBoardWork(deps, "course"),
  preread: prereadSyllabus,
  async propose(ctx, data) {
    // 수업 개설·수정 화면은 칸 값을 들고 있다가 저장 버튼으로 통째로 저장한다. 여기서 따로 개설하면 같은 수업이 둘 생긴다.
    if (ctx.pageContext?.pageType === "syllabus-edit") {
      return {
        error: "INVALID_INPUT",
        summary: "수업 개설·수정 화면이 열려 있어 따로 개설하지 않습니다(화면 저장과 겹쳐 수업이 둘 생깁니다). use_skill로 syllabus-draft를 불러 이 화면 칸을 채우고, 사용자가 화면의 저장 버튼으로 개설합니다.",
      };
    }
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error };
    // 카드 요약은 사용자에게 보이니 도구 이름을 싣지 않는다. 승인 도구는 confirm_course 설명이 알린다
    // (모델에게 따로 주면 카드 답 끝에 「다음 할 일: 승인」을 덧붙였다, newtools nc-full 12-17).
    return { summary: result.summary, title: "새 수업 개설", input: result.input, pin: result.pin, card: result.card, target: `new-course:${squash(result.input.classTitle)}` };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("CHANGED_SINCE_CARD", 409, `카드를 만든 뒤 바뀐 것이 있습니다: ${result.error}`);
    if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학기 양식·목록이나 수업이 바뀌었습니다. 다시 요청해 주세요.");
    const out = await callController((await syllabusApi(ctx)).create, {
      user: ctx.user,
      body: result.body,
      label: "수업 개설",
      forbidden: "이번 학기 수업 개설(강의계획서) 권한이 없습니다. 권한은 학교 관리자가 정합니다.",
    });
    const id = idText(out?.syllabus);
    return {
      summary: `새 수업 「${result.body.classTitle}」${particle(result.body.classTitle, "을/를")} 개설했습니다(승인 전).`,
      links: id ? [{ kind: "page", title: openTitle(result.body.classTitle), path: coursePath("created", id) }] : [],
      refresh: "syllabus",
      expect: { syllabus: id },
    };
  },
});
