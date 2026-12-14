/**
 * 학기 준비 쓰기(관리자): 새 학기 만들기(앞 학기 복사 가능), 강의실·교과목 더하기, 학기 기간, 학기 시간표·강의계획서 양식 지정. 확인 카드를 누르면 저장한다.
 *
 * 전에는 "강의실 301호·302호 넣어 줘"에 쓸 도구가 없어 학교 관리 화면을 안내만 했다.
 * 저장은 화면과 같은 컨트롤러(controllers/seasons.js create·updateClassrooms·updateSubjects·updatePeriod·updateFormTimetable·updateFormSyllabus)를
 * 같은 사용자로 부르고, 라우트 미들웨어(학기 학교 관리자)는 policy/seasonAccess.js로 카드 전과 저장 전에 다시 본다.
 * 저장 뒤에는 다시 계획해 "이미 그 값"인지 본다(#879, 새 학기 만들기는 빼고). 더하기만 한다: 이미 있는 강의실·교과목은 건너뛰고, 지우기는 하지 않는다(쓰는 수업이 있을 수 있어 화면에서 한다).
 * 새 학기는 늘 비활성으로 만든다(교사·학생에게 보이지 않음). 반복 일정·학교 일정 복사는 학교 사람 모두에게 보이므로 하지 않는다.
 */

import { z } from "zod";
import { AlterError } from "../../core/errors.js";
import { quoteWith } from "../../core/particle.js";
import { canManageAdminForm } from "../../policy/formAdminAccess.js";
import { canManageSeason, canManageSeasons } from "../../policy/seasonAccess.js";
import { isSchoolManager } from "../../../utils/schoolManager.js";
import { defineTool } from "../defineTool.js";
import { wantsBoardWork } from "../lib/boardWork.js";
import { callController } from "../lib/controllerCall.js";
import { replanCheck } from "../lib/verifySaved.js";
import {
  EVALUATION_EDIT_BY,
  EVALUATION_EDIT_LABEL,
  EVALUATION_KIND,
  EVALUATION_KIND_LABEL,
  evaluationItem,
  loadSchoolSeasons,
  loadSeasonForms,
  loadSeasonRoster,
  nextSeasonName,
  pickSeason,
  plainEvaluationItem,
  seasonAdminPath,
  seasonHasEvaluationData,
  seasonLabel,
  seasonYearText,
} from "../lib/seasonSetup.js";
import { pickTarget, targetError } from "../lib/targets.js";

const ITEM_MAX = 60;
const LIST_MAX = 100;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const evaluationFields = {
  kind: z.enum(["text", "number", "select"]).optional().describe("입력 유형: text 글, number 숫자, select 고르기"),
  options: z.array(z.string().trim().min(1).max(40)).max(20).optional().describe("select일 때 고를 수 있는 값(예: A, B, C)"),
  combineBy: z.enum(["term", "year"]).optional().describe("term 학기마다 따로(기본), year 학년도 안에서 같이"),
  editBy: z.enum(["teacher", "student", "teacher_student_view"]).optional().describe("teacher 교사 입력(기본), student 학생 자기 평가, teacher_student_view 교사 입력·학생 열람"),
};

const input = z
  .object({
    action: z
      .enum(["create", "add_classrooms", "add_subjects", "set_period", "set_form", "set_evaluation"])
      .describe("create 새 학기 만들기(copyFrom이면 그 학기 설정·등록 복사), add_classrooms 강의실 더하기, add_subjects 교과목 더하기, set_period 학기 시작·끝 날짜, set_form 학기 시간표·강의계획서 양식 지정, set_evaluation 학기 평가 양식(평가 항목) 더하기·고치기·빼기"),
    semester: z.string().trim().max(60).optional().describe("학기 이름, 「다음 학기」, 또는 id. 비우면 지금 학기"),
    classrooms: z.array(z.string().trim().min(1).max(ITEM_MAX)).max(LIST_MAX).optional().describe("add_classrooms: 더할 강의실 이름"),
    subjects: z
      .array(z.string().trim().min(1).max(ITEM_MAX * 2))
      .max(LIST_MAX)
      .optional()
      .describe("add_subjects: 더할 교과목 한 줄씩. 학기 교과목 열이 둘 이상이면 「교과 / 과목」처럼 / 로 나눔"),
    start: z.string().trim().regex(DATE_RE).optional().describe("set_period·create: 시작 날짜 YYYY-MM-DD"),
    end: z.string().trim().regex(DATE_RE).optional().describe("set_period·create: 끝 날짜 YYYY-MM-DD"),
    year: z.string().trim().max(20).optional().describe("create: 학년도 숫자(예: 2027). 「다음 학기」처럼 이름을 말하지 않았으면 year·term을 비우세요: 마지막 학기 다음 이름을 코드가 정해 카드에 보입니다"),
    term: z.string().trim().max(30).optional().describe("create: 학기 이름(예: 1학기)"),
    copyFrom: z.string().trim().max(60).optional().describe("create: 설정·등록을 복사할 학기(이름·「지난 학기」·id). 비우면 빈 학기"),
    formType: z.enum(["timetable", "syllabus"]).optional().describe("set_form: timetable 시간표, syllabus 강의계획서"),
    form: z.string().trim().max(80).optional().describe("set_form: 관리자 양식 이름(일부) 또는 id"),
    evaluationAdd: z
      .array(z.object({ label: z.string().trim().min(1).max(40), ...evaluationFields }).strict())
      .max(20)
      .optional()
      .describe("set_evaluation: 더할 평가 항목"),
    evaluationChange: z
      .array(z.object({ label: z.string().trim().min(1).max(40), newLabel: z.string().trim().min(1).max(40).optional(), ...evaluationFields }).strict())
      .max(20)
      .optional()
      .describe("set_evaluation: 고칠 평가 항목(label은 지금 이름, 바꿀 것만 넣음)"),
    evaluationRemove: z.array(z.string().trim().min(1).max(40)).max(20).optional().describe("set_evaluation: 뺄 평가 항목 이름"),
  })
  .strict();

const idText = (value) => String(value?._id ?? value ?? "");
const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const stamp = (season) => {
  const time = season?.updatedAt ? new Date(season.updatedAt).getTime() : 0;
  return `${idText(season)}:${Number.isFinite(time) ? time : 0}`;
};
const seasonsApi = async (ctx) => ctx.deps?.seasonControllers || (await import("../../../controllers/seasons.js"));
const listText = (items, max = 8) => (items.length > max ? `${items.slice(0, max).join(", ")} 외 ${items.length - max}개` : items.join(", "));

/** 이미 있는 것과 이번 말 안의 겹침을 빼고 새로 더할 것만. */
const newOnly = (existing, wanted, keyOf = squash) => {
  const seen = new Set(existing.map(keyOf));
  const out = [];
  for (const item of wanted) {
    const key = keyOf(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
};

const subjectRows = (season, lines) => {
  const labels = (Array.isArray(season.subjects?.label) ? season.subjects.label : []).filter((one) => String(one || "").trim());
  if (!labels.length) {
    return { error: "이 학기에는 교과목 열(예: 교과 / 과목)이 아직 정해지지 않았습니다. 학교 관리 「학기」 탭의 교과목에서 열을 먼저 정해야 합니다. 열은 학교마다 달라 Alter가 정하지 않습니다." };
  }
  const columns = labels.length;
  const rows = [];
  for (const line of lines) {
    const parts = String(line).split(/\s*[/>|]\s*/).map((part) => part.trim()).filter(Boolean);
    if (parts.length !== columns) {
      const shape = labels.join(" / ");
      return { error: `「${line}」의 칸 수가 학기 교과목 열(${shape})과 맞지 않습니다. 「${shape}」 모양으로 나눠 다시 부르세요.` };
    }
    rows.push(parts);
  }
  return { rows, labels };
};

const FORM_LABEL = { timetable: "시간표", syllabus: "강의계획서" };
const FORM_FIELD = { timetable: "formTimetable", syllabus: "formSyllabus" };

/** 새 학기 만들기. 같은 학년도·학기 이름이 있으면 만들지 않는다. */
const planCreate = async (ctx, data, seasons) => {
  const schoolId = idText(ctx.school?._id || ctx.season?.school || seasons[0]?.school);
  if (!schoolId || !isSchoolManager(ctx.user, schoolId)) return { error: "이 학교의 학기를 만들 권한이 없습니다." };
  const guessed = !data.year && !data.term ? nextSeasonName(seasons) : null;
  const term = String(data.term || guessed?.term || "").trim();
  const year = seasonYearText(seasons, data.year || guessed?.year);
  const nameNote = guessed ? ` 학년도·학기 이름은 마지막 학기(${seasonLabel(guessed.after)}) 다음으로 정했습니다.` : "";
  if (!/^\d{4}/.test(year.replace(/학년도/, "")) || !term) {
    return { error: "새 학기의 학년도(예: 2027)와 학기 이름(예: 1학기)을 year·term에 넣어 다시 부르세요. 모르면 사용자에게 물으세요." };
  }
  const label = `${year} ${term}`;
  if (seasons.some((season) => squash(seasonLabel(season)).replace(/학년도/g, "") === squash(label).replace(/학년도/g, ""))) {
    return { same: true, summary: `${quoteWith(label, "은/는")} 이미 있습니다. 카드를 만들지 않았습니다. 설정을 바꾸려면 그 학기를 고르세요.` };
  }
  if (data.start && data.end && data.start > data.end) return { error: `시작 날짜가 끝 날짜보다 늦습니다(시작 ${data.start}, 끝 ${data.end}).` };
  const period = data.start || data.end ? { ...(data.start ? { start: data.start } : {}), ...(data.end ? { end: data.end } : {}) } : undefined;
  const body = { school: schoolId, year, term, ...(period ? { period } : {}) };
  const periodLine = period ? ` 기간 ${period.start || "비어 있음"} ~ ${period.end || "비어 있음"}.` : " 기간은 비워 둡니다.";
  const pin = `new:${schoolId}:${seasons.length}`;
  if (!data.copyFrom) {
    return { create: true, body, pin, summary: `${quoteWith(label, "을/를")} 빈 학기로 새로 만듭니다(비활성이라 교사·학생에게는 아직 보이지 않음).${nameNote}${periodLine} 교과목·강의실·학기 양식·등록은 비어 있습니다.` };
  }
  const source = pickSeason(seasons, data.copyFrom, idText(ctx.season?._id || ctx.seasonId || ""));
  if (source.error) return targetError(ctx, source);
  const from = source.row;
  const { registrations = [] } = await loadSeasonRoster(ctx, from._id);
  const teachers = registrations.filter((row) => row.role === "teacher").length;
  const students = registrations.filter((row) => row.role === "student").length;
  const subjects = Array.isArray(from.subjects?.data) ? from.subjects.data.length : 0;
  const rooms = Array.isArray(from.classrooms) ? from.classrooms.length : 0;
  return {
    create: true,
    body: { ...body, copyFrom: idText(from) },
    pin: `${pin}:${stamp(from)}`,
    summary: `${quoteWith(label, "을/를")} 새로 만들고 ${seasonLabel(from)}에서 복사합니다(비활성이라 교사·학생에게는 아직 보이지 않음).${nameNote}${periodLine} 복사하는 것: 교과목 ${subjects}개, 강의실 ${rooms}개, 학기 양식·평가 항목·권한, 등록 ${registrations.length}명(교사 ${teachers}명, 학생 ${students}명, 학년·반 그대로). 수업·반복 일정은 복사하지 않습니다.`,
  };
};

/** 학기 시간표·강의계획서 양식 지정. */
const planForm = async (ctx, data, season) => {
  const type = data.formType;
  if (!type) return { error: "formType(timetable 또는 syllabus)을 넣어 다시 부르세요. 평가 항목은 action set_evaluation으로 정합니다." };
  if (!data.form) return { error: `지정할 ${FORM_LABEL[type]} 양식 이름을 form에 넣어 다시 부르세요.` };
  const forms = (await loadSeasonForms(ctx, type)).filter((form) => form.type === type && canManageAdminForm(ctx.user, form));
  const picked = pickTarget(forms, data.form, {
    what: `${FORM_LABEL[type]} 양식`,
    nameOf: (form) => form.title,
    idOf: idText,
    lineOf: (form) => form.title,
    again: "form에 그 양식 id를 넣어",
  });
  if (picked.error) return targetError(ctx, picked);
  const form = picked.row;
  const now = season[FORM_FIELD[type]];
  const label = seasonLabel(season);
  if (now && idText(now) === idText(form)) {
    return { same: true, summary: `${label} ${FORM_LABEL[type]} 양식은 이미 「${form.title}」입니다. 카드를 만들지 않았습니다.` };
  }
  const nowTitle = now?.title ? `「${now.title}」` : "없음";
  return {
    season,
    body: { form: idText(form) },
    formPin: idText(form),
    summary: `${label} ${FORM_LABEL[type]} 양식을 ${quoteWith(form.title, "으로/로")} 지정합니다(지금 ${nowTitle}). 이 학기에 이미 입력된 내용이 있으면 서버가 바꾸지 않습니다.`,
  };
};

const itemText = (item) =>
  `${item.label}(${EVALUATION_KIND_LABEL[item.type] || "텍스트"}${item.type === "select" && item.options.length ? ` ${item.options.join("/")}` : ""}, ${EVALUATION_EDIT_LABEL[item.authOption]}${item.combineBy === "year" ? ", 학년도 단위" : ""})`;

/**
 * 학기 평가 양식(평가 항목 목록) 더하기·고치기·빼기. 서버는 목록을 통째로 받으므로 있던 항목을 그대로 실어 보낸다.
 * 입력된 평가가 있는 학기는 서버가 막으므로 카드 전에 알린다.
 */
const planEvaluation = async (ctx, data, season, seasons = [season]) => {
  const adds = data.evaluationAdd || [];
  const changes = data.evaluationChange || [];
  const removes = data.evaluationRemove || [];
  if (!adds.length && !changes.length && !removes.length) {
    return { error: "evaluationAdd·evaluationChange·evaluationRemove 중 하나에 평가 항목을 넣어 다시 부르세요." };
  }
  const label = seasonLabel(season);
  if (await seasonHasEvaluationData(ctx, season._id)) {
    const next = pickSeason(seasons, "다음 학기", idText(season));
    const after = next.row
      ? `다음 학기(${seasonLabel(next.row)})라면 semester에 넣어 다시 부를 수 있습니다.`
      : "다음 학기는 아직 없습니다. 다음 학기에 정하려면 먼저 새 학기를 만들어야 합니다(manage_season create). 없는 학기에 더하겠다고 제안하지 마세요.";
    return { error: `${label}에는 이미 입력된 평가가 있어 평가 항목을 바꿀 수 없습니다(서버가 막습니다). ${after}` };
  }
  const items = (Array.isArray(season.formEvaluation) ? season.formEvaluation : []).map(plainEvaluationItem);
  const indexOf = (name) => items.findIndex((item) => squash(item.label) === squash(name));
  const lines = [];
  const missing = [];
  for (const name of removes) {
    const at = indexOf(name);
    if (at < 0) {
      missing.push(name);
      continue;
    }
    lines.push(`빼기: ${items[at].label}`);
    items.splice(at, 1);
  }
  for (const change of changes) {
    const at = indexOf(change.label);
    if (at < 0) {
      missing.push(change.label);
      continue;
    }
    const before = items[at];
    const type = change.kind ? EVALUATION_KIND[change.kind] : before.type;
    if (type === "select" && !(change.options || before.options).length) {
      return { error: `${quoteWith(before.label, "을/를")} 고르기 칸으로 바꾸려면 options에 고를 값을 넣어 다시 부르세요.` };
    }
    const after = evaluationItem({
      label: change.newLabel || before.label,
      type,
      options: change.options || before.options,
      combineBy: change.combineBy || before.combineBy,
      authOption: change.editBy ? EVALUATION_EDIT_BY[change.editBy] : before.authOption,
    });
    if (JSON.stringify(after) === JSON.stringify(before)) continue;
    lines.push(`고치기: ${itemText(before)} → ${itemText(after)}`);
    items[at] = after;
  }
  for (const add of adds) {
    if (indexOf(add.label) >= 0) {
      lines.push(`건너뜀(이미 있음): ${add.label}`);
      continue;
    }
    const type = EVALUATION_KIND[add.kind || "text"];
    if (type === "select" && !(add.options || []).length) {
      return { error: `${quoteWith(add.label, "은/는")} 고르기 칸이라 options에 고를 값을 넣어 다시 부르세요.` };
    }
    const item = evaluationItem({
      label: add.label,
      type,
      options: add.options || [],
      combineBy: add.combineBy || "term",
      authOption: EVALUATION_EDIT_BY[add.editBy || "teacher"],
    });
    lines.push(`더하기: ${itemText(item)}`);
    items.push(item);
  }
  const names = items.map((item) => squash(item.label));
  const dup = names.find((name, at) => names.indexOf(name) !== at);
  if (dup) return { error: "평가 항목 이름이 겹칩니다. 다른 이름으로 다시 부르세요." };
  if (missing.length) {
    const now = (season.formEvaluation || []).map((item) => item.label).join(", ") || "없음";
    return { error: `${label} 평가 항목에 없는 이름: ${missing.join(", ")}. 지금 항목: ${now}.` };
  }
  const real = lines.filter((line) => !line.startsWith("건너뜀"));
  if (!real.length) return { same: true, summary: `${label} 평가 항목이 이미 말한 대로입니다. 카드를 만들지 않았습니다.` };
  return {
    season,
    body: { formEvaluation: items },
    summary: `${label} 평가 항목을 바꿉니다. ${lines.join("; ")}. 바꾼 뒤 항목 ${items.length}개: ${listText(items.map((item) => item.label), 12)}. 평가 입력이 시작되면 다시 바꿀 수 없습니다.`,
  };
};

const plan = async (ctx, data) => {
  if (!canManageSeasons(ctx.user)) return { error: "학기 설정은 학교 관리자만 바꿀 수 있습니다." };
  const seasons = (await loadSchoolSeasons(ctx)).filter((season) => canManageSeason(ctx.user, season));
  if (data.action === "create") return planCreate(ctx, data, seasons);
  const picked = pickSeason(seasons, data.semester || "", String(ctx.season?._id || ctx.seasonId || ""));
  if (picked.error) return targetError(ctx, picked);
  const season = picked.row;
  const label = seasonLabel(season);
  if (data.action === "set_form") return planForm(ctx, data, season);
  if (data.action === "set_evaluation") return planEvaluation(ctx, data, season, seasons);
  if (data.action === "add_classrooms") {
    const existing = (season.classrooms || []).filter(Boolean);
    const adding = newOnly(existing, data.classrooms || []);
    if (!(data.classrooms || []).length) return { error: "더할 강의실 이름을 classrooms에 넣어 다시 부르세요." };
    if (!adding.length) return { same: true, summary: `${label}에 그 강의실이 모두 이미 있습니다. 카드를 만들지 않았습니다.` };
    const skipped = (data.classrooms || []).length - adding.length;
    return {
      season,
      body: { classrooms: [...existing, ...adding] },
      summary: `${label} 강의실에 ${adding.length}개(${listText(adding)})를 더합니다.${skipped ? ` 이미 있는 ${skipped}개는 건너뜁니다.` : ""} 있던 강의실 ${existing.length}개는 그대로입니다.`,
    };
  }
  if (data.action === "add_subjects") {
    if (!(data.subjects || []).length) return { error: "더할 교과목을 subjects에 넣어 다시 부르세요." };
    const shaped = subjectRows(season, data.subjects);
    if (shaped.error) return { error: shaped.error };
    const existing = Array.isArray(season.subjects?.data) ? season.subjects.data : [];
    const keyOf = (row) => squash(Array.isArray(row) ? row.join("/") : row);
    const adding = newOnly(existing, shaped.rows, keyOf);
    if (!adding.length) return { same: true, summary: `${label}에 그 교과목이 모두 이미 있습니다. 카드를 만들지 않았습니다.` };
    const skipped = shaped.rows.length - adding.length;
    return {
      season,
      body: { label: shaped.labels, data: [...existing, ...adding] },
      summary: `${label} 교과목에 ${adding.length}개(${listText(adding.map((row) => row.join(" / ")))})를 더합니다.${skipped ? ` 이미 있는 ${skipped}개는 건너뜁니다.` : ""} 있던 교과목 ${existing.length}개는 그대로입니다.`,
    };
  }
  const start = data.start || String(season.period?.start || "");
  const end = data.end || String(season.period?.end || "");
  if (!data.start && !data.end) return { error: "start나 end 날짜(YYYY-MM-DD)를 넣어 다시 부르세요." };
  if (!start || !end) return { error: "시작과 끝 날짜가 둘 다 있어야 합니다. 비어 있는 쪽 날짜를 사용자에게 물으세요." };
  if (start > end) return { error: `시작 날짜가 끝 날짜보다 늦습니다(시작 ${start}, 끝 ${end}). 날짜를 확인하세요.` };
  if (start === season.period?.start && end === season.period?.end) {
    return { same: true, summary: `${label} 기간이 이미 ${start} ~ ${end}입니다. 카드를 만들지 않았습니다.` };
  }
  return {
    season,
    body: { start, end },
    summary: `${label} 기간을 정합니다: ${start} ~ ${end}(지금 ${season.period?.start || "비어 있음"} ~ ${season.period?.end || "비어 있음"}).`,
  };
};

export default defineTool({
  name: "manage_season",
  label: "학기 준비",
  activity: "학기 준비 카드 만드는 중",
  description:
    "학교 관리자의 학기 준비: 새 학기 만들기(앞 학기 설정·등록 복사 가능, 늘 비활성으로), 강의실·교과목 더하기, 학기 시작·끝 날짜, 학기 시간표·강의계획서 양식 지정, 학기 평가 양식(평가 항목) 더하기·고치기·빼기(평가 입력 전만). 강의실·교과목은 더하기만 합니다. 확인 카드를 누르면 저장됩니다.",
  input,
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "season",
  meta: {
    kind: "write",
    channel: "tool",
    confirmation: "both",
    studentAllowed: false,
    requiredRoles: ["owner", "admin", "manager"],
    costTier: "low",
  },
  promptHints: ["새 학기 만들기·복사, 학기 강의실·교과목 더하기, 학기 기간, 학기 시간표·강의계획서 양식, 학기 평가 항목: manage_season(강의실·교과목 지우기는 화면에서)."],
  include: (deps = {}) => wantsBoardWork(deps, "adminSetup"),
  verify: replanCheck(plan, "학기 설정이 요청대로 바뀌지 않았습니다.", (data) => data.action === "create"),
  async propose(ctx, data) {
    const result = await plan(ctx, data);
    if (result.error) return { error: "INVALID_INPUT", summary: result.error, ...(result.ask ? { ask: result.ask } : {}) };
    if (result.same) return { read: true, summary: result.summary };
    if (result.create) {
      const { copyFrom } = result.body;
      return { summary: result.summary, input: { ...data, ...(copyFrom ? { copyFrom } : {}) }, pin: result.pin };
    }
    return {
      summary: result.summary,
      input: { ...data, semester: idText(result.season) },
      pin: `${stamp(result.season)}${result.formPin ? `:${result.formPin}` : ""}`,
    };
  },
  async commit(ctx, data, { pin } = {}) {
    const result = await plan(ctx, data);
    if (result.error) throw new AlterError("INVALID_INPUT", 400, result.error);
    if (result.same) return { summary: result.summary };
    const api = await seasonsApi(ctx);
    const saveError = { label: "학기 설정 저장", forbidden: "학기 설정은 학교 관리자만 바꿀 수 있습니다." };
    if (result.create) {
      if (pin && result.pin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학기 목록이나 복사할 학기가 바뀌었습니다. 다시 요청해 주세요.");
      const out = await callController(api.create, { user: ctx.user, body: result.body, ...saveError });
      const created = out?.season || {};
      return {
        summary: result.summary.replace(/새로 만듭니다/, "새로 만들었습니다").replace(/새로 만들고 (.+?)에서 복사합니다/, "새로 만들고 $1에서 복사했습니다"),
        links: [{ kind: "page", title: "학교 관리 「학기」 탭", path: seasonAdminPath(created.school || result.body.school) }],
        refresh: "season",
      };
    }
    const season = result.season;
    if (!canManageSeason(ctx.user, season)) throw new AlterError("FORBIDDEN", 403, "이 학기를 바꿀 권한이 없어졌습니다.");
    const nowPin = `${stamp(season)}${result.formPin ? `:${result.formPin}` : ""}`;
    if (pin && nowPin !== pin) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 학기 설정이 바뀌었습니다. 다시 요청해 주세요.");
    const fn = {
      add_classrooms: api.updateClassrooms,
      add_subjects: api.updateSubjects,
      set_period: api.updatePeriod,
      set_form: data.formType === "syllabus" ? api.updateFormSyllabus : api.updateFormTimetable,
      set_evaluation: api.updateFormEvaluation,
    }[data.action];
    await callController(fn, { user: ctx.user, params: { _id: idText(season) }, body: result.body, ...saveError });
    const done = result.summary.replace(/더합니다\./, "더했습니다.").replace(/정합니다/, "정했습니다").replace(/지정합니다/, "지정했습니다").replace(/평가 항목을 바꿉니다/, "평가 항목을 바꿨습니다");
    return {
      summary: done,
      links: [{ kind: "page", title: "학교 관리 「학기」 탭", path: seasonAdminPath(season.school) }],
      refresh: "season",
    };
  },
});
