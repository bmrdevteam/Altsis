/**
 * Alter 검색 — 권한 필터된 가상 테이블 카탈로그
 * LLM SQL의 WHERE가 아니라 적재 단계에서 행을 제한한다.
 */

import {
  Registration,
  Syllabus,
  Enrollment,
  Season,
  Archive,
  AltForm,
  AltSheetRow,
  Board,
  CalendarEvent,
} from "../models/index.js";
import { canViewAllRows, getVisibleFields } from "./altForms.js";
import { academyTableSpecs } from "./alterSearchAcademyTables.js";
import { listBoardsOnScreen } from "./boardList.js";
import { isBoardAppForm, isOnBoardActivityList } from "./boardActivityList.js";
import { boardAccessJudge } from "./boardAccess.js";
import { loadBoards, loadPosts } from "./alterSearchBoards.js";
import { evaluationText } from "../utils/evaluationText.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import {
  mergeQueryAnd,
  normalizeSearchGrade,
  normalizeSeasonScope,
  pickResolvedSeasonIds,
} from "./alterSearchPushdown.js";
import {
  evalColumnsFromItems,
  pickEvalColumnValues,
} from "./alterSearchPeek.js";
import { SEARCH_TABLE_ROW_CAP, searchEventTimeText, searchTimeColumns, searchTimeText } from "./alterSearchSql.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";
import { withAccountGrade } from "./alterSearchAccountGrade.js";
import { archiveTeacherAccess, managerCanUseArchive, studentCanViewArchive } from "../utils/archiveAccessLevels.js";
import { isKeptFromAi } from "../utils/archiveKeptFromAi.js";
import {
  BOARDS_TABLE,
  CALENDAR_TABLE,
  ENROLLMENTS_TABLE,
  EVALUATIONS_TABLE,
  FORM_ROWS_TABLE,
  FORM_TABLE_CAP,
  FORMS_TABLE,
  POSTS_TABLE,
  REGISTRATIONS_TABLE,
  SYLLABI_TABLE, syllabusTimeText,
  archiveTableColumns,
  archiveTableDescription,
  archiveTableName,
  evaluationTableColumns,
  formAnswerColumns,
  formTableColumns,
  formTableDescription,
  formTableName,
  isPiiArchiveLabel,
  isSubmissionSearchTable,
  searchTableSpec,
  enrollmentScope,
} from "./alterSearchTables.js";
import { countFormQuestions } from "../utils/formQuestions.js";

export {
  FORM_RESERVED_COLUMNS,
  FORM_TABLE_CAP,
  archiveTableName,
  formAnswerColumns,
  formTableName,
  formatCatalogDdl,
  isPiiArchiveLabel,
  isSubmissionSearchTable,
} from "./alterSearchTables.js";

const CLIP = 400;

export const pickFormColumnValues = (data, fieldColumns) => {
  const src = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const values = {};
  for (const col of fieldColumns || []) {
    const raw = src[col.fieldId];
    values[col.name] = raw == null || raw === "" ? "" : raw;
  }
  return { values, residual: {} };
};

/**
 * @param {{ allowed?: boolean, role?: string|null }} viewer 보드 판정(services/boardAccess.js) 결과
 */
export const visibleFormSearchFields = (form, board, user, viewer) => {
  const fields = Array.isArray(form?.fields) ? form.fields : [];
  const viewRole =
    isSchoolManager(user, board?.school || board?.schoolId) ||
    canViewAllRows(form, board, user, viewer)
      ? "admin"
      : "respondent";
  return getVisibleFields(fields, viewRole);
};

const idStr = (v) => (v == null ? "" : String(v));

const clip = (v, max = CLIP) => {
  const s = v == null ? "" : String(v);
  return s.length <= max ? s : `${s.slice(0, max)}…`;
};

const cellText = (v) => {
  if (v == null) return "";
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "string") return clip(v, 800);
  if (Array.isArray(v) || typeof v === "object") {
    try {
      return clip(JSON.stringify(v), 800);
    } catch {
      return "";
    }
  }
  return clip(v);
};

const schoolRefOf = (school) =>
  school?._id || school?.school || school || undefined;

const isStaff = (user, school) => isSchoolManager(user, schoolRefOf(school));

const capRows = (rows) =>
  Array.isArray(rows) ? rows.slice(0, SEARCH_TABLE_ROW_CAP) : [];

const spec = searchTableSpec;

export const resolveSeasonIds = async ({
  academyId,
  school,
  season,
  seasonScope,
  seasonId,
}) => {
  const scope = normalizeSeasonScope(seasonScope);
  const currentId = season?._id || null;
  let activatedIds = [];
  if ((scope === "activated" || scope === "season") && school?._id) {
    const seasons = await Season(academyId)
      .find({ school: school._id, isActivated: true })
      .select("_id")
      .lean();
    activatedIds = seasons.map((s) => s._id);
  }
  return pickResolvedSeasonIds({
    scope,
    currentId,
    activatedIds,
    requestedId: seasonId,
  });
};

const registrationQuery = ({
  user,
  registration,
  seasonIds,
  grade,
  mongoFilter,
  school,
}) => {
  let query = { season: { $in: seasonIds } };
  if (!isStaff(user, school) && registration?.role === "student") {
    query.$or = [{ user: user._id }, { role: "teacher" }];
  }
  const g = normalizeSearchGrade(grade);
  if (g) query = mergeQueryAnd(query, { grade: g });
  return mergeQueryAnd(query, mongoFilter);
};

const loadRegistrations = async ({
  academyId,
  user,
  registration,
  seasonIds,
  grade,
  mongoFilter,
}) => {
  const query = registrationQuery({ user, registration, seasonIds, grade, mongoFilter });
  const rows = await Registration(academyId)
    .find(query)
    .select(
      "user userId userName role grade group teacher teacherName subTeacherName season year term schoolName"
    )
    .limit(SEARCH_TABLE_ROW_CAP)
    .lean();
  return capRows(rows).map((r) => ({
    id: idStr(r._id),
    user_id: idStr(r.user),
    user_id_login: r.userId || "",
    user_name: r.userName || "",
    role: r.role || "",
    grade: r.grade || "",
    group_name: r.group || "",
    homeroom_teacher: r.teacherName || "",
    sub_teacher: r.subTeacherName || "",
    season_id: idStr(r.season),
    year: r.year || "",
    term: r.term || "",
    school_name: r.schoolName || "",
  }));
};

/** 로그인 사용자가 개설했거나 멘토로 들어간 수업이면 1. "내가 담당하는" 질문을 SQL 조건으로 바꿀 때 쓴다. */
export const isMineFlag = (userId, creatorId, teachers) => {
  const me = idStr(userId);
  if (!me) return 0;
  if (idStr(creatorId) === me) return 1;
  return (teachers || []).some((t) => idStr(t?._id) === me) ? 1 : 0;
};

const loadSyllabi = async ({ academyId, user, seasonIds, mongoFilter }) => {
  const query = mergeQueryAnd({ season: { $in: seasonIds } }, mongoFilter);
  const rows = await Syllabus(academyId)
    .find(query)
    .select(
      "classTitle subject classroom time point limit count user userName teachers season year term schoolName confirmed"
    )
    .limit(SEARCH_TABLE_ROW_CAP)
    .lean();
  return capRows(rows).map((s) => ({
    id: idStr(s._id),
    class_title: String(s.classTitle || "").trim(),
    subject: Array.isArray(s.subject) ? s.subject.filter(Boolean).join(" / ") : "",
    classroom: s.classroom || "",
    time: syllabusTimeText(s.time),
    point: s.point ?? 0,
    student_limit: s.limit ?? 0,
    student_count: s.count ?? 0,
    creator_name: s.userName || "",
    teachers: (s.teachers || [])
      .map((t) => t.userName)
      .filter(Boolean)
      .join(", "),
    is_mine: isMineFlag(user?._id, s.user, s.teachers),
    season_id: idStr(s.season),
    year: s.year || "", term: s.term || "", school_name: s.schoolName || "",
  }));
};

const teacherSyllabusIds = async ({ academyId, user, seasonIds }) => {
  const mine = await Syllabus(academyId)
    .find({
      season: { $in: seasonIds },
      $or: [{ "teachers._id": user._id }, { user: user._id }],
    })
    .select("_id")
    .lean();
  return mine.map((s) => s._id);
};

export const buildEnrollmentQuery = ({
  user,
  registration,
  seasonIds,
  teacherSyllabusIds,
  grade,
  mongoFilter,
  school,
}) => {
  let query = { season: { $in: seasonIds } };
  if (isStaff(user, school)) {
    /* season-wide */
  } else if (registration?.role === "teacher") {
    query.syllabus = { $in: teacherSyllabusIds || [] };
  } else {
    query.student = user._id;
  }
  const g = normalizeSearchGrade(grade);
  if (g) query = mergeQueryAnd(query, { studentGrade: g });
  return mergeQueryAnd(query, mongoFilter);
};

const loadEnrollments = async ({
  academyId,
  user,
  registration,
  seasonIds,
  grade,
  mongoFilter,
  school,
}) => {
  const staff = isStaff(user, school);
  const ids =
    staff || registration?.role === "teacher"
      ? await teacherSyllabusIds({ academyId, user, seasonIds })
      : [];
  const mineIds = new Set(ids.map(idStr));
  const query = buildEnrollmentQuery({
    user,
    registration,
    seasonIds,
    teacherSyllabusIds: staff ? [] : ids,
    grade,
    mongoFilter,
    school,
  });
  const rows = await Enrollment(academyId)
    .find(query)
    .select(
      "student studentId studentName studentGrade syllabus classTitle subject point classroom teachers season year term schoolName hasEvaluation"
    )
    .limit(SEARCH_TABLE_ROW_CAP)
    .lean();
  return capRows(rows).map((e) => ({
    id: idStr(e._id),
    syllabus_id: idStr(e.syllabus),
    class_title: String(e.classTitle || "").trim(),
    subject: Array.isArray(e.subject) ? e.subject.filter(Boolean).join(" / ") : "",
    student_id: idStr(e.student),
    student_login: e.studentId || "",
    student_name: e.studentName || "",
    student_grade: e.studentGrade || "",
    point: e.point ?? 0,
    classroom: e.classroom || "",
    teachers: (e.teachers || [])
      .map((t) => t.userName)
      .filter(Boolean)
      .join(", "),
    is_mine: mineIds.has(idStr(e.syllabus)) ? 1 : isMineFlag(user?._id, null, e.teachers),
    has_evaluation: e.hasEvaluation ? 1 : 0,
    season_id: idStr(e.season),
    year: e.year || "",
    term: e.term || "",
  }));
};

export const collectEvalColumns = (seasonForms, user, registration, school) => {
  const items = [];
  const allowed = new Set();
  let anyFilter = false;
  for (const form of seasonForms || []) {
    const formItems = Array.isArray(form)
      ? form
      : Array.isArray(form?.formEvaluation)
        ? form.formEvaluation
        : [];
    items.push(...formItems);
    const labels = visibleEvalLabels(formItems, user, registration, school);
    if (labels) {
      anyFilter = true;
      for (const label of labels) allowed.add(label);
    }
  }
  return evalColumnsFromItems(items, anyFilter ? allowed : null);
};

const loadSeasonEvalForms = async (academyId, seasonIds) => {
  if (!seasonIds?.length) return [];
  const seasons = await Season(academyId)
    .find({ _id: { $in: seasonIds } })
    .select("formEvaluation")
    .lean();
  return seasons.map((s) => ({
    seasonId: idStr(s._id),
    formEvaluation: s.formEvaluation,
  }));
};

export const visibleEvalLabels = (
  formEvaluation,
  user,
  registration,
  school
) => {
  const items = Array.isArray(formEvaluation) ? formEvaluation : [];
  if (!items.length) return null;
  const staff = isStaff(user, school);
  const teacher = staff || registration?.role === "teacher";
  const labels = [];
  for (const item of items) {
    const label = item?.label;
    if (!label) continue;
    const view = item?.auth?.view || {};
    if (staff || teacher) {
      if (view.teacher !== false) labels.push(label);
    } else if (view.student) {
      labels.push(label);
    }
  }
  return labels;
};

export const filterEvaluationForSearch = ({
  evaluation,
  formEvaluation,
  user,
  registration,
  evalColumns = [],
  school,
}) => {
  const source =
    evaluation && typeof evaluation === "object" ? evaluation : {};
  const evalKeys = Object.keys(source);
  const labels = visibleEvalLabels(formEvaluation, user, registration, school);
  const staffOrTeacher =
    isStaff(user, school) || registration?.role === "teacher";
  const allowed =
    labels == null
      ? staffOrTeacher
        ? evalKeys
        : []
      : labels.filter((key) => evalKeys.includes(key));
  const allowedSet = new Set(allowed);
  const rowEvalColumns = staffOrTeacher
    ? evalColumns
    : evalColumns.filter((column) => allowedSet.has(column.name));
  const evaluationJson = {};
  for (const key of allowed) {
    if (source[key] != null && source[key] !== "") {
      evaluationJson[key] = cellText(evaluationText(source[key]));
    }
  }
  const flat = pickEvalColumnValues(source, rowEvalColumns);
  for (const [key, value] of Object.entries(flat)) {
    flat[key] = value === "" ? "" : cellText(evaluationText(value));
  }
  return { flat, evaluationJson };
};

const loadEnrollmentEvaluations = async ({
  academyId,
  user,
  registration,
  seasonIds,
  grade,
  mongoFilter,
  evalColumns = [],
  seasonEvalForms = [],
  school,
}) => {
  const staff = isStaff(user, school);
  const ids =
    staff || registration?.role === "teacher"
      ? await teacherSyllabusIds({ academyId, user, seasonIds })
      : [];
  const mineIds = new Set(ids.map(idStr));
  const query = buildEnrollmentQuery({
    user,
    registration,
    seasonIds,
    teacherSyllabusIds: ids,
    grade,
    mongoFilter,
    school,
  });
  const docs = await Enrollment(academyId)
    .find(query)
    .select("+evaluation")
    .limit(SEARCH_TABLE_ROW_CAP);
  const rows = docs.map((d) => (typeof d.toObject === "function" ? d.toObject() : d));
  const evalFormBySeason = new Map(
    seasonEvalForms.map((entry) => [
      String(entry?.seasonId || ""),
      Array.isArray(entry?.formEvaluation) ? entry.formEvaluation : [],
    ])
  );
  return capRows(rows).map((e) => {
    const { flat, evaluationJson } = filterEvaluationForSearch({
      evaluation: e.evaluation,
      formEvaluation: evalFormBySeason.get(idStr(e.season)),
      user,
      registration,
      evalColumns,
    });
    return {
      id: idStr(e._id),
      syllabus_id: idStr(e.syllabus),
      class_title: String(e.classTitle || "").trim(),
      student_id: idStr(e.student),
      student_login: e.studentId || "",
      student_name: e.studentName || "",
      student_grade: e.studentGrade || "",
      ...flat,
      evaluation_json: JSON.stringify(evaluationJson),
      season_id: idStr(e.season),
      year: e.year || "",
      term: e.term || "",
    };
  });
};

/** Alter가 이 사람 대신 이 학생의 항목을 읽어도 되는지. AI에 보내지 않는 항목은 누구에게도 읽지 않는다. */
export const canReadArchiveItem = (item, user, registration, studentReg, school) => {
  if (!item || isKeptFromAi(item)) return false;
  if (isStaff(user, school) && managerCanUseArchive(item)) return true;
  if (registration?.role === "teacher") {
    // 교사 권한은 「보기만」 값까지 범위로 본다(utils/archiveAccessLevels.js).
    const scope = archiveTeacherAccess(item).scope;
    if (scope === "all") return true;
    if (scope === "mine") {
      // 화면(archives.findByRegistration)처럼 부담임만 있어도 허락한다.
      const me = idStr(user?._id);
      return Boolean(
        me &&
          (idStr(studentReg?.teacher) === me ||
            idStr(studentReg?.subTeacher) === me)
      );
    }
  }
  if (registration?.role === "student" && studentCanViewArchive(item)) {
    return idStr(studentReg?.user) === idStr(user._id);
  }
  return false;
};

const archiveFieldNames = (item) =>
  (item.fields || [])
    .filter((f) => f?.label && !isPiiArchiveLabel(f.label))
    .map((f) => f.label);

const objectToFieldRow = (item, obj) => {
  const row = {};
  for (const name of archiveFieldNames(item)) {
    const value =
      obj && typeof obj === "object" && !Array.isArray(obj)
        ? cellText(obj[name])
        : "";
    row[name] = GENDER_LABEL.test(name) ? normalizeGenderValue(value) : value;
  }
  return row;
};

const GENDER_LABEL = /성별/;
const MALE = new Set(["남", "남자", "남성", "m", "male"]);
const FEMALE = new Set(["여", "여자", "여성", "f", "female"]);

/**
 * 성별 칸의 표기를 "남"/"여"로 맞춘다. 저장값은 바꾸지 않고 검색에서만 읽을 때 맞춘다.
 * 100건 테스트 Q13에서 남/남자/여/여자/"여 "가 섞여 학년별 남녀 수가 갈라졌다.
 */
export const normalizeGenderValue = (value) => {
  const text = String(value ?? "").trim();
  const key = text.toLowerCase();
  if (MALE.has(key)) return "남";
  if (FEMALE.has(key)) return "여";
  return text;
};

const uniqueRegsByUser = (regs) => {
  const seen = new Set();
  const out = [];
  for (const sr of regs || []) {
    const uid = idStr(sr.user);
    if (!uid || seen.has(uid)) continue;
    seen.add(uid);
    out.push(sr);
  }
  return out;
};

/** 배열 기록은 항목당 한 행, 객체 기록은 학생당 한 행 */
export const expandArchiveRows = (item, studentReg, raw) => {
  const base = {
    user_id: idStr(studentReg?.user),
    user_login: studentReg?.userId || "",
    user_name: studentReg?.userName || "",
    grade: studentReg?.grade || "",
  };
  const fieldNames = archiveFieldNames(item);
  const fill = (fields) => {
    const out = { ...base, ...fields };
    for (const name of fieldNames) {
      if (!(name in out)) out[name] = "";
    }
    return out;
  };
  // 한 행은 값이 든 기록 1건이다. 빈 칸 학생도 한 행씩 내 COUNT(*)가 학생 수(40)가 됐다(#1488).
  // 기록이 없는 학생은 행이 없다(학생 명단은 학생 표에서 본다).
  const hasValue = (row) => fieldNames.some((name) => String(row[name] ?? "").trim() !== "");
  if (item.dataType === "array") {
    return (Array.isArray(raw) ? raw : []).flatMap((entry, i) => {
      const safeEntry = objectToFieldRow(item, entry);
      if (!hasValue(safeEntry)) return [];
      return [fill({ ...safeEntry, entries_json: cellText(safeEntry), entry_index: i + 1 })];
    });
  }
  const one = objectToFieldRow(item, raw);
  return hasValue(one) ? [fill(one)] : [];
};

const loadArchiveTable = async ({
  academyId,
  user,
  school,
  registration,
  item,
  studentRegs,
  mongoFilter,
}) => {
  const nameEq = mongoFilter?.userName;
  const gradeEq = mongoFilter?.grade;
  const allowedRegs = studentRegs.filter((sr) => {
    if (!canReadArchiveItem(item, user, registration, sr, school)) return false;
    if (nameEq) {
      const names = nameEq.$in || [nameEq];
      if (!names.includes(sr.userName)) return false;
    }
    if (gradeEq) {
      const grades = gradeEq.$in || [gradeEq];
      if (!grades.includes(sr.grade)) return false;
    }
    return true;
  });
  if (!allowedRegs.length) return [];
  const uniqueRegs = uniqueRegsByUser(allowedRegs);
  const userIds = uniqueRegs.map((r) => r.user);
  const docs = await Archive(academyId)
    .find({ school: school._id, user: { $in: userIds } })
    .limit(SEARCH_TABLE_ROW_CAP);
  const byUser = new Map(
    docs.map((d) => {
      const obj = typeof d.toObject === "function" ? d.toObject() : d;
      return [idStr(obj.user), obj];
    })
  );
  const out = [];
  for (const sr of uniqueRegs) {
    const doc = byUser.get(idStr(sr.user));
    const raw = doc?.data ? doc.data[item.label] : null;
    for (const row of expandArchiveRows(item, sr, raw)) {
      out.push(row);
      if (out.length >= SEARCH_TABLE_ROW_CAP) {
        return capRows(out);
      }
    }
  }
  return capRows(out);
};

/**
 * 양식 표가 보는 보드와 보드마다의 판정(viewers: 보드 id → 보드 판정 결과).
 * 보드·양식·응답 모두 보드 판정(services/boardAccess.js) 하나로 본다. 전에는 지금 학기 역할로 모든 보드를 보아,
 * 그 학기에 등록이 없는 사람에게 지난 학기 보드 활동과 응답이 검색됐다(2026-12-18).
 */
const memberBoards = async ({ academyId, user, school, judge }) => {
  if (!school?._id) return { boards: [], viewers: new Map() };
  const all = await Board(academyId)
    .find({ school: school._id, isActive: { $ne: false } })
    .limit(400)
    .lean();
  const boards = [];
  const viewers = new Map();
  for (const board of all || []) {
    const viewer = await judge(board).catch(() => null);
    if (!viewer?.canRead) continue;
    boards.push(board);
    viewers.set(idStr(board._id), viewer);
  }
  return { boards, viewers };
};

const viewerFor = (viewers, board) => viewers?.get(idStr(board?._id)) || null;

const loadForms = async ({
  academyId,
  user,
  boards,
  viewers,
  mongoFilter,
}) => {
  if (!boards.length) return [];
  const boardIds = boards.map((b) => b._id);
  const boardById = new Map(boards.map((board) => [idStr(board._id), board]));
  const titleFilter = mongoFilter?.title ? { title: mongoFilter.title } : {};
  const forms = await AltForm(academyId)
    .find(
      mergeQueryAnd(
        { board: { $in: boardIds }, isActive: true },
        titleFilter
      )
    )
    .limit(SEARCH_TABLE_ROW_CAP)
    .lean();
  // 활동 탭과 같은 규칙(남의 비공개 초안·웹앱은 없음, #1701).
  return forms.filter((form) => {
    const board = boardById.get(idStr(form.board));
    return Boolean(board) && !isBoardAppForm(form) && isOnBoardActivityList(form, board, user, viewerFor(viewers, board));
  });
};

const mapFormRows = (forms, boards, zone) => {
  const boardName = new Map(boards.map((b) => [idStr(b._id), b.name || ""]));
  return capRows(forms).map((f) => ({
    id: idStr(f._id),
    board_id: idStr(f.board),
    board_name: boardName.get(idStr(f.board)) || "",
    title: f.title || "",
    description: clip(f.description || "", 200), // 「설명에 … 든 양식」·「최신순」을 표에서 답하게(#1873)
    created_at: searchTimeText(f.createdAt, zone),
    question_count: countFormQuestions(f), // 안내 글은 질문이 아니다(#1242)
    is_draft: f.isDraft ? 1 : 0,
    quiz_mode: f.settings?.quizMode ? 1 : 0,
    assessment_mode: f.settings?.assessmentMode ? 1 : 0,
    close_at: searchTimeText(f.settings?.closeAt, zone),
  }));
};

const loadFormRows = async ({
  academyId,
  user,
  boards,
  viewers,
  forms,
  mongoFilter, zone,
}) => {
  if (!forms.length) return [];
  const boardById = new Map(boards.map((b) => [idStr(b._id), b]));
  const accessByForm = new Map();
  const allFormIds = [];
  const ownFormIds = [];
  for (const form of forms) {
    const board = boardById.get(idStr(form.board));
    if (!board) continue;
    const viewer = viewerFor(viewers, board);
    const allRows = canViewAllRows(form, board, user, viewer);
    const formId = idStr(form._id);
    accessByForm.set(formId, {
      form,
      fieldColumns: formAnswerColumns(
        visibleFormSearchFields(form, board, user, viewer)
      ),
    });
    (allRows ? allFormIds : ownFormIds).push(form._id);
  }

  const loadRows = (formIds, ownOnly) => {
    if (!formIds.length) return Promise.resolve([]);
    const query = {
      form: { $in: formIds },
      isActive: { $ne: false },
      isDraft: { $ne: true },
      ...(ownOnly ? { _respondent: user._id } : {}),
    };
    return AltSheetRow(academyId)
      .find(mergeQueryAnd(query, mongoFilter))
      .select("_respondent _respondentId _respondentName _submittedAt data form")
      .limit(SEARCH_TABLE_ROW_CAP)
      .lean();
  };

  const [allRows, ownRows] = await Promise.all([
    loadRows(allFormIds, false),
    loadRows(ownFormIds, true),
  ]);
  return capRows([...allRows, ...ownRows]).flatMap((row) => {
    const access = accessByForm.get(idStr(row.form));
    if (!access) return [];
    const { values } = pickFormColumnValues(
      row.data || {},
      access.fieldColumns
    );
    return [
      {
        id: idStr(row._id),
        form_id: idStr(access.form._id),
        form_title: access.form.title || "",
        respondent_id: idStr(row._respondent),
        respondent_login: row._respondentId || "",
        respondent_name: row._respondentName || "",
        submitted_at: searchTimeText(row._submittedAt, zone),
        answers_json: cellText(values),
      },
    ];
  });
};

export const mapOneFormSearchRow = (form, row, fieldColumns, zone) => {
  const data = row?.data && typeof row.data === "object" ? row.data : {};
  const { values, residual } = pickFormColumnValues(data, fieldColumns);
  const flat = {};
  for (const [key, val] of Object.entries(values)) {
    flat[key] = val === "" ? "" : cellText(val);
  }
  return {
    id: idStr(row._id),
    form_id: idStr(form._id),
    form_title: form.title || "",
    respondent_id: idStr(row._respondent),
    respondent_login: row._respondentId || "",
    respondent_name: row._respondentName || "",
    submitted_at: searchTimeText(row._submittedAt, zone),
    ...flat,
    answers_json: cellText(residual),
  };
};

const loadOneFormTable = async ({
  academyId,
  user,
  viewer,
  board,
  form,
  fieldColumns,
  mongoFilter, zone,
}) => {
  if (!form || !board) return [];
  const allRows = canViewAllRows(form, board, user, viewer);
  const q = {
    form: form._id,
    isActive: { $ne: false },
    isDraft: { $ne: true },
  };
  if (!allRows) q._respondent = user._id;
  const rows = await AltSheetRow(academyId)
    .find(mergeQueryAnd(q, mongoFilter))
    .select("_respondent _respondentId _respondentName _submittedAt data form")
    .limit(SEARCH_TABLE_ROW_CAP)
    .lean();
  return capRows(rows).map((row) => mapOneFormSearchRow(form, row, fieldColumns, zone));
};

const countOneFormTable = async ({
  academyId,
  user,
  viewer,
  board,
  form,
  mongoFilter,
}) => {
  if (!form || !board) return 0;
  const allRows = canViewAllRows(form, board, user, viewer);
  const q = {
    form: form._id,
    isActive: { $ne: false },
    isDraft: { $ne: true },
  };
  if (!allRows) q._respondent = user._id;
  return AltSheetRow(academyId).countDocuments(mergeQueryAnd(q, mongoFilter));
};

const loadCalendar = async ({ academyId, user, school, mongoFilter, zone }) => {
  if (!school?._id) return [];
  const query = mergeQueryAnd(
    {
      $or: [
        { scope: "school", school: school._id },
        { scope: "personal", user: user._id },
      ],
    },
    mongoFilter
  );
  const rows = await CalendarEvent(academyId)
    .find(query)
    .select("title description start end isAllDay scope sourceType user")
    .limit(SEARCH_TABLE_ROW_CAP)
    .lean();
  return capRows(rows).map((e) => ({
    id: idStr(e._id),
    title: e.title || "",
    description: clip(e.description || "", 200),
    start: searchEventTimeText(e.start, e.isAllDay, zone),
    end: searchEventTimeText(e.end, e.isAllDay, zone),
    is_all_day: e.isAllDay ? 1 : 0,
    scope: e.scope || "",
    source_type: e.sourceType || "",
  }));
};

/**
 * @returns {Promise<{ seasonIds: unknown[], specs: object[] }>}
 */
const loadCtx = (ctx = {}) => ({
  grade: ctx.grade,
  mongoFilter: ctx.mongoFilter,
});

export const buildSearchCatalog = async ({
  academyId,
  user,
  school,
  season,
  registration,
  seasonScope = "current",
  seasonId,
  grade = "",
  omitSubmissionTables = false,
  timeZone,
}) => {
  const zone = timeZone || (await loadSchoolTimeZone(academyId)); // 표의 시각 칸은 학교 시각으로 적는다(부르는 쪽이 주지 않으면 한 번 읽는다)
  const seasonIds = await resolveSeasonIds({
    academyId,
    school,
    season,
    seasonScope,
    seasonId,
  });
  const gradeFilter = normalizeSearchGrade(grade);
  const archiveItems = Array.isArray(school?.formArchive)
    ? school.formArchive.filter((item) => item?.label && !isKeptFromAi(item))
    : [];
  const studentRegs = archiveItems.length > 0 && seasonIds.length
    ? await Registration(academyId)
        .find({
          season: { $in: seasonIds },
          role: "student",
          ...(gradeFilter ? { grade: gradeFilter } : {}),
        })
        .select("user userId userName grade teacher subTeacher")
        .limit(SEARCH_TABLE_ROW_CAP)
        .lean()
    : [];

  // 보드·양식·응답·글 모두 같은 보드 판정. 학교마다 등록을 한 번만 읽는다.
  const judge = boardAccessJudge(academyId, user);
  const boardsPromise = memberBoards({
    academyId,
    user,
    school,
    judge,
  });
  // 보드·글 표는 보드 목록 화면과 같은 보드만(#1189). 양식 표는 관리자가 주소로 여는 보드의 활동도 본다(memberBoards).
  const listedPromise = listBoardsOnScreen({ academyId, school, user, seasonId: season?._id || null, lean: true });
  const seasonEvalForms = await loadSeasonEvalForms(academyId, seasonIds);
  const evalColumns = collectEvalColumns(seasonEvalForms, user, registration, school);

  // 관리자가 아니면 수강·수강 평가 표는 일부만 보인다. 결과마다 그 범위를 알린다(#900).
  const enrollScope = enrollmentScope({ staff: isStaff(user, school), role: registration?.role });
  const specs = [
    spec(
      REGISTRATIONS_TABLE.name,
      REGISTRATIONS_TABLE.description,
      REGISTRATIONS_TABLE.columns,
      // 관리자에게는 계정 등급(관리자·매니저·멤버)도 붙인다(#967).
      (ctx) =>
        withAccountGrade(academyId, loadRegistrations({ academyId, user, registration, seasonIds, school, ...loadCtx(ctx) }), {
          staff: isStaff(user, school),
        }),
      (ctx) =>
        Registration(academyId).countDocuments(
          registrationQuery({
            user,
            registration,
            seasonIds,
            school,
          ...loadCtx(ctx),
          })
        )
    ),
    spec(
      SYLLABI_TABLE.name,
      SYLLABI_TABLE.description,
      SYLLABI_TABLE.columns,
      (ctx) => loadSyllabi({ academyId, user, seasonIds, ...loadCtx(ctx) }),
      (ctx) =>
        Syllabus(academyId).countDocuments(
          mergeQueryAnd(
            { season: { $in: seasonIds } },
            loadCtx(ctx).mongoFilter
          )
        )
    ),
    spec(
      ENROLLMENTS_TABLE.name,
      ENROLLMENTS_TABLE.description,
      ENROLLMENTS_TABLE.columns,
      (ctx) =>
        loadEnrollments({
          academyId,
          user,
          registration,
          seasonIds,
          school,
          school,
          ...loadCtx(ctx),
        }),
      async (ctx) => {
        const ids =
          !isStaff(user, school) && registration?.role === "teacher"
            ? await teacherSyllabusIds({ academyId, user, seasonIds })
            : [];
        return Enrollment(academyId).countDocuments(
          buildEnrollmentQuery({
            user,
            registration,
            seasonIds,
            teacherSyllabusIds: ids,
            school,
          ...loadCtx(ctx),
          })
        );
      },
      { scope: enrollScope }
    ),
    spec(
      EVALUATIONS_TABLE.name,
      EVALUATIONS_TABLE.description,
      evaluationTableColumns(evalColumns),
      (ctx) =>
        loadEnrollmentEvaluations({
          academyId,
          user,
          registration,
          seasonIds,
          evalColumns,
          seasonEvalForms,
          school,
          ...loadCtx(ctx),
        }),
      async (ctx) => {
        const ids =
          !isStaff(user, school) && registration?.role === "teacher"
            ? await teacherSyllabusIds({ academyId, user, seasonIds })
            : [];
        return Enrollment(academyId).countDocuments(
          buildEnrollmentQuery({
            user,
            registration,
            seasonIds,
            teacherSyllabusIds: ids,
            school,
          ...loadCtx(ctx),
          })
        );
      },
      { scope: enrollScope }
    ),
  ];

  const usedNames = new Set(specs.map((s) => s.name));
  for (const item of archiveItems) {
    let name = archiveTableName(item.label);
    if (usedNames.has(name)) name = `${name}_${usedNames.size}`;
    usedNames.add(name);
    specs.push(
      spec(
        name,
        archiveTableDescription(item.label),
        archiveTableColumns(item),
        (ctx) =>
          loadArchiveTable({
            academyId,
            user,
            school,
            registration,
            item,
            studentRegs,
            school,
          ...loadCtx(ctx),
          })
      )
    );
  }

  const { boards, viewers } = await boardsPromise;
  const listed = await listedPromise;
  const memberForms = await loadForms({
    academyId,
    user,
    boards,
    viewers,
  });
  const boardById = new Map(boards.map((b) => [idStr(b._id), b]));
  const formTables = [];
  const overflowFormTitles = [];
  memberForms.forEach((form, index) => {
    const title = form.title || "활동";
    if (index >= FORM_TABLE_CAP) {
      overflowFormTitles.push(title);
      return;
    }
    const board = boardById.get(idStr(form.board));
    const viewer = viewerFor(viewers, board);
    const fieldColumns = formAnswerColumns(
      visibleFormSearchFields(form, board, user, viewer)
    );
    let name = formTableName(title);
    if (usedNames.has(name)) name = `${name}_${usedNames.size}`;
    usedNames.add(name);
    formTables.push({
      name,
      title,
      columns: fieldColumns.map((c) => ({
        name: c.name,
        options: c.options || [],
      })),
    });
    specs.push(
      spec(
        name,
        formTableDescription(title),
        formTableColumns(fieldColumns),
        (ctx) =>
          loadOneFormTable({
            academyId,
            user,
            viewer,
            board,
            form,
            fieldColumns,
            school, zone,
          ...loadCtx(ctx),
          }),
        (ctx) =>
          countOneFormTable({
            academyId,
            user,
            viewer,
            board,
            form,
            school,
          ...loadCtx(ctx),
          })
      )
    );
  });

  specs.push(
    spec(FORMS_TABLE.name, FORMS_TABLE.description, searchTimeColumns(FORMS_TABLE.columns, zone),
      async (ctx) => {
        const forms = await loadForms({
          academyId,
          user,
          boards,
          viewers,
          ...loadCtx(ctx),
        });
        return mapFormRows(forms, boards, zone);
      }
    ),
    ...academyTableSpecs(spec, { academyId, user, school, zone }), // 관리자 양식·학원의 학교 표(#1242 #1220)
    spec(
      FORM_ROWS_TABLE.name,
      FORM_ROWS_TABLE.description,
      FORM_ROWS_TABLE.columns,
      async (ctx) => {
        const forms = await loadForms({
          academyId,
          user,
          boards,
          viewers,
        });
        return loadFormRows({
          academyId,
          user,
          boards,
          viewers,
          forms, zone,
          ...loadCtx(ctx),
        });
      }
    ),
    spec(
      CALENDAR_TABLE.name,
      CALENDAR_TABLE.description,
      searchTimeColumns(CALENDAR_TABLE.columns, zone),
      (ctx) => loadCalendar({ academyId, user, school, zone, ...loadCtx(ctx) })
    ),
    spec(
      BOARDS_TABLE.name,
      BOARDS_TABLE.description,
      BOARDS_TABLE.columns,
      (ctx) => loadBoards({ boards: listed, ...loadCtx(ctx) })
    ),
    spec(
      POSTS_TABLE.name,
      POSTS_TABLE.description,
      POSTS_TABLE.columns,
      (ctx) => loadPosts({ academyId, boards: listed, user, judge, zone, ...loadCtx(ctx) })
    )
  );

  const exposed = omitSubmissionTables
    ? specs.filter((row) => !isSubmissionSearchTable(row.name))
    : specs;
  return {
    seasonIds,
    specs: exposed,
    evalColumns,
    formTables: omitSubmissionTables ? [] : formTables,
    overflowFormTitles: omitSubmissionTables ? [] : overflowFormTitles,
  };
};

const uniqDistinct = (values) =>
  [...new Set((values || []).map((v) => String(v ?? "").trim()).filter(Boolean))].slice(
    0,
    32
  );

/** SQL 작성용: 권한 뷰에 실제로 있는 grade/year/term (행 데이터 아님) */
export const peekRegistrationDims = async ({
  academyId,
  user,
  registration,
  seasonIds,
  grade,
  school,
}) => {
  const query = registrationQuery({
    user,
    registration,
    seasonIds,
    grade,
    school,
  });
  const Model = Registration(academyId);
  const [count, grades, years, terms, roles] = await Promise.all([
    Model.countDocuments(query),
    Model.distinct("grade", query),
    Model.distinct("year", query),
    Model.distinct("term", query),
    Model.distinct("role", query),
  ]);
  return {
    count,
    grades: uniqDistinct(grades),
    years: uniqDistinct(years),
    terms: uniqDistinct(terms),
    roles: uniqDistinct(roles),
  };
};

export const peekSearchSchema = async ({
  academyId,
  user,
  registration,
  seasonIds,
  grade,
  evalColumns = [],
  formTables = [],
  overflowFormTitles = [],
  school,
}) => {
  const dims = await peekRegistrationDims({
    academyId,
    user,
    registration,
    seasonIds,
    grade,
    school,
  });
  const ids =
    !isStaff(user, school) && registration?.role === "teacher"
      ? await teacherSyllabusIds({ academyId, user, seasonIds })
      : [];
  const enrQuery = buildEnrollmentQuery({
    user,
    registration,
    seasonIds,
    teacherSyllabusIds: ids,
    grade,
    school,
  });
  const studentGrades = seasonIds?.length
    ? uniqDistinct(await Enrollment(academyId).distinct("studentGrade", enrQuery))
    : [];
  return {
    ...dims,
    studentGrades,
    evalColumns: evalColumns || [],
    formTables: formTables || [],
    overflowFormTitles: overflowFormTitles || [],
  };
};

export {
  formatRegistrationValueHint,
  formatSearchSchemaHint,
} from "./alterSearchPeek.js";

export const buildSearchScopeOptions = async ({ academyId, school }) => {
  if (!school?._id) return { seasons: [] };
  const seasons = await Season(academyId)
    .find({ school: school._id, isActivated: true })
    .select("_id year term")
    .sort({ year: -1 })
    .lean();
  const ids = seasons.map((s) => s._id);
  const regs = ids.length
    ? await Registration(academyId)
        .find({ season: { $in: ids }, role: "student" })
        .select("season grade")
        .lean()
    : [];
  const bySeason = new Map();
  for (const r of regs) {
    const sid = idStr(r.season);
    if (!bySeason.has(sid)) bySeason.set(sid, new Set());
    const g = String(r.grade || "").trim();
    if (g) bySeason.get(sid).add(g);
  }
  return {
    seasons: seasons.map((s) => ({
      id: idStr(s._id),
      year: s.year || "",
      term: s.term || "",
      grades: [...(bySeason.get(idStr(s._id)) || [])].sort(),
    })),
  };
};

export const loadCatalogTables = async (specs, names, ctx = {}) => {
  const want = new Set(names);
  const loaded = [];
  for (const s of specs) {
    if (!want.has(s.name)) continue;
    const tableCtx = {
      grade: ctx.grade,
      mongoFilter: ctx.filtersByTable?.[s.name] || {},
    };
    const rows = await s.load(tableCtx);
    const columns = s.columns.map((c) => c.name);
    const list = rows || [];
    loaded.push({
      name: s.name,
      columns,
      truncated: list.length >= SEARCH_TABLE_ROW_CAP,
      rows: list.map((row) => {
        const out = {};
        for (const col of columns) {
          out[col] = row[col] ?? "";
        }
        return out;
      }),
    });
  }
  return loaded;
};

export const countCatalogTable = async (spec, ctx = {}) => {
  const tableCtx = {
    grade: ctx.grade,
    mongoFilter: ctx.mongoFilter || {},
  };
  if (typeof spec.count === "function") {
    return spec.count(tableCtx);
  }
  const rows = await spec.load(tableCtx);
  return (rows || []).length;
};
