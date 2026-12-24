/**
 * 학기 준비 상태를 읽어 빠진 것을 사실로 낸다(관리자 설정: 학기 준비 스킬).
 *
 * 전에는 "다음 학기 준비 다 됐어?"에 Alter가 읽을 도구가 없어 설정 스위치 목록(find_settings)만 보여 주거나
 * 짐작으로 답했다. 학기 하나(기간·교과목·강의실·사용자 등록·학기 양식·권한·개설 수업)를 한 번에 읽고,
 * 빠진 것은 코드가 셈해 gaps로 낸다. 모델은 이 목록을 옮기기만 한다(없는 것을 있다고 하지 않게).
 */

import { schoolTabPath } from "./screenPaths.js";
import { pickTarget } from "./targets.js";
import { count, stated } from "../../core/counts.js";

const idText = (value) => String(value?._id ?? value ?? "");
export const seasonLabel = (season) => `${String(season?.year || "").trim()} ${String(season?.term || "").trim()}`.trim();
export const seasonAdminPath = (schoolId) => schoolTabPath(schoolId, "학기");

const squash = (text) => String(text || "").replace(/\s+/g, "").replace(/학년도/g, "").toLowerCase();
const NEXT_RE = /다음\s*학기|새\s*학기|next/i;
const PREV_RE = /지난\s*학기|이전\s*학기|전\s*학기/;
const THIS_RE = /(이번|지금|현재)\s*학기/;

const order = (season) => {
  const start = String(season?.period?.start || "");
  return `${start || "9999"}|${String(season?.year || "")}|${String(season?.term || "")}`;
};

/**
 * 말(이름·id·"다음 학기")로 학기 하나를 고른다. 비우면 지금 학기.
 * @returns {{ row?: object, error?: string }}
 */
export const pickSeason = (seasons = [], query = "", currentId = "") => {
  const rows = [...seasons].sort((a, b) => order(a).localeCompare(order(b)));
  const text = String(query || "").trim();
  const current = rows.find((season) => idText(season) === String(currentId)) || null;
  if (!text || THIS_RE.test(text)) {
    return current ? { row: current } : { error: "지금 학기를 알 수 없습니다. 어느 학기인지 semester에 넣어 다시 부르세요." };
  }
  if (NEXT_RE.test(text) || PREV_RE.test(text)) {
    if (!current) return { error: "지금 학기를 알 수 없어 다음·지난 학기를 고르지 못했습니다. 학기 이름을 넣어 다시 부르세요." };
    const at = rows.indexOf(current);
    const row = NEXT_RE.test(text) ? rows[at + 1] : rows[at - 1];
    if (!row) {
      return {
        error: NEXT_RE.test(text)
          ? `${seasonLabel(current)} 다음 학기가 아직 없습니다. 학기는 학교 관리 화면 「학기」 탭의 「+ 새로운 학기 추가」에서 만들 수 있습니다. manage_season create 카드로도 만들 수 있습니다.`
          : `${seasonLabel(current)} 앞 학기가 없습니다.`,
      };
    }
    return { row };
  }
  const exact = rows.filter((season) => idText(season) === text || squash(seasonLabel(season)) === squash(text));
  if (exact.length === 1) return { row: exact[0] };
  return pickTarget(rows, text.replace(/학년도/g, ""), {
    what: "학기",
    nameOf: (season) => seasonLabel(season).replace(/학년도/g, ""),
    idOf: idText,
    lineOf: (season) => `${seasonLabel(season)}${season.isActivated ? "(활성)" : ""}`,
    again: "semester에 그 학기 id를 넣어",
  });
};

const hasForm = (form) => Boolean(form && (String(form.title || "").trim() || (Array.isArray(form.data) && form.data.length)));
const permissionLine = (name, permission = {}) => {
  const who = [permission.teacher ? "교사" : "", permission.student ? "학생" : ""].filter(Boolean);
  const exceptions = Array.isArray(permission.exceptions) ? permission.exceptions.length : 0;
  return `${name}: ${who.length ? who.join("·") : "아무도 안 됨"}${exceptions ? `(예외 ${exceptions}명)` : ""}`;
};

/**
 * @param {object} season 학기 문서(lean)
 * @param {{ registrations?: object[], courses?: object[] }} data
 */
export const seasonSetupFacts = (season = {}, { registrations = [], courses = [] } = {}) => {
  const students = registrations.filter((row) => row.role === "student");
  const teachers = registrations.filter((row) => row.role === "teacher");
  const noGrade = students.filter((row) => !String(row.grade || "").trim()).length;
  const noGroup = students.filter((row) => !String(row.group || "").trim()).length;
  const subjects = Array.isArray(season.subjects?.data) ? season.subjects.data : [];
  const classrooms = Array.isArray(season.classrooms) ? season.classrooms.filter((room) => String(room || "").trim()) : [];
  const evaluation = Array.isArray(season.formEvaluation) ? season.formEvaluation : [];
  const approved = courses.filter((course) => Array.isArray(course.teachers) && course.teachers.length && course.teachers.every((one) => one?.confirmed)).length;
  const start = String(season.period?.start || "").trim();
  const end = String(season.period?.end || "").trim();

  const gaps = [];
  // 빠진 것마다 답이 지킬 사실 하나(core/counts). 수로 센 것은 count, 나머지는 문장 그대로.
  const gapFacts = [];
  const gap = (sentence, fact = stated(sentence)) => {
    gaps.push(sentence);
    gapFacts.push(fact);
  };
  if (!start || !end) gap("학기 기간(시작·끝 날짜)이 비어 있습니다.");
  if (!subjects.length) gap("교과목이 하나도 없습니다(수업 개설 때 교과를 고를 수 없음).");
  if (!classrooms.length) gap("강의실이 하나도 없습니다(수업 개설 때 강의실을 고를 수 없음).");
  if (!teachers.length) gap("이 학기에 등록된 교사가 없습니다.");
  if (!students.length) gap("이 학기에 등록된 학생이 없습니다.");
  if (noGrade) gap(`학년이 비어 있는 학생 ${noGrade}명이 있습니다.`, count({ what: "학년이 비어 있는 학생", n: noGrade }));
  if (noGroup) gap(`반이 비어 있는 학생 ${noGroup}명이 있습니다.`, count({ what: "반이 비어 있는 학생", n: noGroup }));
  if (!hasForm(season.formTimetable)) gap("시간표 양식이 지정되지 않았습니다.");
  if (!hasForm(season.formSyllabus)) gap("강의계획서 양식이 지정되지 않았습니다.");
  if (!evaluation.length) gap("평가 항목이 없습니다.");
  if (!season.isActivated) gap("학기가 활성화되지 않아 교사·학생에게 보이지 않습니다.");

  const facts = [
    `학기: ${seasonLabel(season)}${season.isActivated ? "(활성)" : "(비활성)"}, 기간 ${start || "비어 있음"} ~ ${end || "비어 있음"}`,
    `교과목 ${subjects.length}개, 강의실 ${classrooms.length}개`,
    `등록: 교사 ${teachers.length}명, 학생 ${students.length}명`,
    `학기 양식: 시간표 ${hasForm(season.formTimetable) ? `「${season.formTimetable.title || "제목 없음"}」` : "없음"}, 강의계획서 ${hasForm(season.formSyllabus) ? `「${season.formSyllabus.title || "제목 없음"}」` : "없음"}, 평가 항목 ${evaluation.length}개`,
    `권한 ${[
      permissionLine("수업 개설", season.permissionSyllabusV2),
      permissionLine("수강 신청", season.permissionEnrollmentV2),
      permissionLine("평가", season.permissionEvaluationV2),
    ].join(", ")}`,
    `개설 수업 ${courses.length}개(승인 완료 ${approved}개)`,
  ];
  return {
    season: { id: idText(season), label: seasonLabel(season), activated: Boolean(season.isActivated), start, end },
    counts: {
      subjects: subjects.length,
      classrooms: classrooms.length,
      teachers: teachers.length,
      students: students.length,
      studentsWithoutGrade: noGrade,
      studentsWithoutGroup: noGroup,
      evaluationItems: evaluation.length,
      courses: courses.length,
      approvedCourses: approved,
    },
    classrooms: classrooms.slice(0, 40),
    subjectLabels: Array.isArray(season.subjects?.label) ? season.subjects.label : [],
    subjects: subjects.slice(0, 40).map((row) => (Array.isArray(row) ? row.join(" / ") : String(row))),
    facts,
    gaps,
    gapFacts,
  };
};

const SEASON_FIELDS =
  "school year term period isActivated classrooms subjects formTimetable formSyllabus formEvaluation permissionSyllabusV2 permissionEnrollmentV2 permissionEvaluationV2 updatedAt";

/** 이 학교의 학기 목록(설정 읽기용 필드만). */
export const loadSchoolSeasons = async (ctx) => {
  if (ctx.deps?.loadSeasons) return ctx.deps.loadSeasons(ctx);
  const schoolId = ctx.school?._id || ctx.season?.school;
  if (!ctx.academyId || !schoolId) return [];
  const { Season } = await import("../../../models/index.js");
  return Season(ctx.academyId).find({ school: schoolId }).select(SEASON_FIELDS).lean();
};

/** 학기 하나의 등록·개설 수업(셈에 쓰는 필드만). */
export const loadSeasonRoster = async (ctx, seasonId) => {
  if (ctx.deps?.loadSeasonRoster) return ctx.deps.loadSeasonRoster(seasonId);
  const { Registration, Syllabus } = await import("../../../models/index.js");
  const [registrations, courses] = await Promise.all([
    Registration(ctx.academyId).find({ season: seasonId }).select("role grade group").limit(5000).lean(),
    Syllabus(ctx.academyId).find({ season: seasonId }).select("teachers.confirmed").limit(2000).lean(),
  ]);
  return { registrations, courses };
};

/** 학기 연도 표기: 이 학교 학기들이 「2026학년도」처럼 쓰면 따라 붙이고, 「2026」처럼 쓰면 숫자만. */
export const seasonYearText = (seasons = [], year = "") => {
  const digits = String(year || "").replace(/학년도/g, "").trim();
  if (!digits) return "";
  const withSuffix = seasons.filter((season) => /학년도$/.test(String(season?.year || "").trim())).length;
  return withSuffix * 2 > seasons.length ? `${digits}학년도` : digits;
};

/**
 * 학년도·학기 이름을 말하지 않은 새 학기: 마지막 학기 바로 다음 이름(예: 2026 2학기 → 2027 1학기).
 * 학교가 쓰는 학기 이름이 둘 이상이고 학년도가 숫자일 때만 정한다. 못 정하면 null(사용자에게 묻기).
 */
export const nextSeasonName = (seasons = []) => {
  const rows = [...seasons].sort((a, b) => order(a).localeCompare(order(b)));
  const last = rows[rows.length - 1];
  const year = Number.parseInt(String(last?.year || "").replace(/학년도/g, ""), 10);
  if (!last || !Number.isFinite(year)) return null;
  const numberOf = (term) => Number.parseInt((String(term).match(/\d+/) || ["999"])[0], 10);
  const used = [...new Set(rows.map((row) => String(row.term || "").trim()).filter(Boolean))];
  // 1학기·2학기만 쓰는 학교는 한쪽만 있어도 두 학기 체계로 본다.
  const terms = (used.every((term) => /^[12]학기$/.test(term)) ? ["1학기", "2학기"] : used)
    .sort((a, b) => numberOf(a) - numberOf(b));
  const at = terms.indexOf(String(last.term || "").trim());
  if (terms.length < 2 || at < 0) return null;
  return at < terms.length - 1
    ? { year: String(year), term: terms[at + 1], after: last }
    : { year: String(year + 1), term: terms[0], after: last };
};

/** 이 학교에 속한 사용자(이름·아이디만). 등록 카드에서 이름을 사람으로 바꿀 때 쓴다. */
export const loadSchoolUsers = async (ctx, schoolId) => {
  if (ctx.deps?.loadSchoolUsers) return ctx.deps.loadSchoolUsers(schoolId);
  const { User } = await import("../../../models/index.js");
  return User(ctx.academyId).find({ "schools.school": schoolId }).select("_id userId userName").limit(3000).lean();
};

/** 학기 하나의 등록(학년·반·담임까지). */
export const loadSeasonRegistrations = async (ctx, seasonId) => {
  if (ctx.deps?.loadSeasonRegistrations) return ctx.deps.loadSeasonRegistrations(seasonId);
  const { Registration } = await import("../../../models/index.js");
  return Registration(ctx.academyId)
    .find({ season: seasonId })
    .select("_id user userId userName role grade group teacher teacherName subTeacher subTeacherName school updatedAt")
    .limit(5000)
    .lean();
};

/** 학기에 지정할 수 있는 관리자 양식(시간표·강의계획서). */
export const loadSeasonForms = async (ctx, type) => {
  if (ctx.deps?.loadSeasonForms) return ctx.deps.loadSeasonForms(type);
  const { Form } = await import("../../../models/index.js");
  return Form(ctx.academyId).find({ type, archived: { $ne: true } }).select("_id title type school updatedAt").limit(300).lean();
};

/** 이 학기에 입력된 평가가 있는지(있으면 서버가 평가 항목을 바꾸지 않는다). 모르면 있다고 본다. */
export const seasonHasEvaluationData = async (ctx, seasonId) => {
  if (ctx.deps?.hasEvaluationData) return ctx.deps.hasEvaluationData(seasonId);
  const { hasEvaluationData } = await import("../../../services/seasonFormValidation.js");
  return hasEvaluationData(ctx.academyId || ctx.user?.academyId, seasonId);
};

export const EVALUATION_KIND = { text: "input", number: "input-number", select: "select" };
export const EVALUATION_KIND_LABEL = { input: "텍스트", "input-number": "숫자", select: "선택" };
export const EVALUATION_EDIT_BY = {
  teacher: "editByTeacher",
  student: "editByStudent",
  teacher_student_view: "editByTeacherAndStudentCanView",
};
export const EVALUATION_EDIT_LABEL = {
  editByTeacher: "교사 입력",
  editByStudent: "학생 입력",
  editByTeacherAndStudentCanView: "교사 입력·학생 열람",
};

/** 학교 관리 화면(EditEvaluationTable)과 같은 규칙으로 평가 항목 한 줄을 만든다(auth는 authOption에서). */
export const evaluationItem = ({ label, type = "input", options = [], combineBy = "term", authOption = "editByTeacher" }) => {
  const auth = { edit: { student: false, teacher: false }, view: { student: false, teacher: true } };
  if (authOption === "editByStudent") {
    auth.edit.student = true;
    auth.view.student = true;
  } else if (authOption === "editByTeacherAndStudentCanView") {
    auth.edit.teacher = true;
    auth.view.student = true;
  } else {
    auth.edit.teacher = true;
  }
  return { label, type, options: type === "select" ? options : [], combineBy, authOption, auth };
};

/** 저장된 평가 항목을 다시 보낼 모양으로(몽구스 값·빠진 기본값 정리). */
export const plainEvaluationItem = (item = {}) =>
  item.auth
    ? {
        label: String(item.label || ""),
        type: item.type || "input",
        options: Array.isArray(item.options) ? [...item.options] : [],
        combineBy: item.combineBy || "term",
        authOption: item.authOption || "editByTeacher",
        auth: JSON.parse(JSON.stringify(item.auth)),
      }
    : evaluationItem({
        label: String(item.label || ""),
        type: item.type || "input",
        options: Array.isArray(item.options) ? [...item.options] : [],
        combineBy: item.combineBy || "term",
        authOption: item.authOption || "editByTeacher",
      });
