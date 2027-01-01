/**
 * `--all-features` 데모 데이터. 기본 시드(학교·학기·김교사·이학생·교무보드·출석 점검·문학 탐구) 위에 얹는다.
 * Alter 도구마다 읽을 것이 있도록 사람·수업·평가·학생 기록·제출·결재·일정·규정을 넣는다.
 * 이름은 모두 지어낸 것이고 비밀번호는 문서에 공개된 데모 값이다.
 */

import {
  Academy,
  AiLibraryItem,
  AlterCustomSkill,
  AlterMemory,
  AltForm,
  AltSheet,
  AltSheetRow,
  Archive,
  Board,
  CalendarEvent,
  Enrollment,
  Registration,
  School,
  Season,
  Syllabus,
  User,
} from "../../src/models/index.js";
import { wallDateTime, wallParts } from "../../src/alter/tools/lib/wallTime.js";
import { buildApprovalOnSubmit } from "../../src/utils/approvalLine.js";
import { ALL_FEATURE_FLAGS } from "./demoSeedPlan.js";

export const OWNER = { userId: "owner1", userName: "소유자", password: "Owner123!" };

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 소유자 화면(학원 AI 설정·감사 로그)에 들어갈 계정. 이미 소유자가 있으면 건드리지 않는다.
 * 호출하는 쪽이 이 DB가 이 컴퓨터의 것임을 먼저 확인한다.
 * @returns {Promise<{ created: boolean, userId: string }>}
 */
export const ensureLocalOwner = async () => {
  const rootAcademy = await Academy.findOne({ academyId: "root" }).lean();
  if (!rootAcademy) {
    // root는 dbName이 "root"로 정해져 있어, academyId로 dbName을 만드는 저장 훅을 거치지 않는다.
    await Academy.collection.insertOne({
      academyId: "root",
      academyName: "root",
      dbName: "root",
      isActivated: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  const existing = await User("root").findOne({ auth: "owner" }).select("userId").lean();
  if (existing) return { created: false, userId: existing.userId };
  await User("root").create({
    academyId: "root",
    academyName: "root",
    auth: "owner",
    userId: OWNER.userId,
    userName: OWNER.userName,
    password: OWNER.password,
  });
  return { created: true, userId: OWNER.userId };
};

const schoolEntry = (school) => ({
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  schoolAuth: "member",
});

const createUser = (academyId, school, row) =>
  User(academyId).create({
    userId: row.userId,
    userName: row.userName,
    password: row.password,
    auth: row.auth || "member",
    email: `${row.userId}@example.com`,
    tel: row.tel,
    academyId,
    academyName: "데모학원",
    schools: [schoolEntry(school)],
  });

const registrationBase = (school, season, user) => ({
  season: season._id,
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  year: season.year,
  term: season.term,
  period: season.period,
  user: user._id,
  userId: user.userId,
  userName: user.userName,
  isActivated: true,
});

const homeroomOf = (teacher) => ({
  teacher: teacher._id,
  teacherId: teacher.userId,
  teacherName: teacher.userName,
});

/** 교사 한 명·관리자 한 명·학생 세 명을 더하고, 담임 반을 나눈다. */
const seedPeople = async ({ academyId, school, season, teacher, student, passwords }) => {
  const teacher2 = await createUser(academyId, school, {
    userId: "teacher2",
    userName: "박교사",
    password: passwords.staff,
    tel: "010-1111-2222",
  });
  const admin = await createUser(academyId, school, {
    userId: "admin1",
    userName: "최관리",
    password: passwords.staff,
    auth: "admin",
    tel: "010-1111-3333",
  });
  const extra = [
    { userId: "student2", userName: "박학생", tel: "010-2222-3333" },
    { userId: "student3", userName: "최학생", tel: "010-2222-4444" },
    { userId: "student4", userName: "정학생", tel: "010-2222-5555" },
  ];
  const added = [];
  for (const row of extra) {
    added.push(await createUser(academyId, school, { ...row, password: passwords.student }));
  }
  const [student2, student3, student4] = added;

  await Registration(academyId).create({
    ...registrationBase(school, season, teacher2),
    role: "teacher",
    permissionSyllabusV2: true,
  });
  // 김교사 반: 이학생·박학생·최학생(2학년 1반). 박교사 반: 정학생(1학년 2반).
  await Registration(academyId).updateOne(
    { season: season._id, user: student._id },
    { $set: { grade: "2학년", group: "1반", ...homeroomOf(teacher) } }
  );
  for (const kid of [student2, student3]) {
    await Registration(academyId).create({
      ...registrationBase(school, season, kid),
      role: "student",
      grade: "2학년",
      group: "1반",
      ...homeroomOf(teacher),
    });
  }
  await Registration(academyId).create({
    ...registrationBase(school, season, student4),
    role: "student",
    grade: "1학년",
    group: "2반",
    ...homeroomOf(teacher2),
  });
  return { teacher2, admin, students: [student, student2, student3, student4] };
};

const EVALUATION_FORM = [
  {
    label: "성취도",
    type: "select",
    options: ["A", "B", "C"],
    combineBy: "term",
    authOption: "editByTeacherAndStudentCanView",
    auth: { edit: { teacher: true, student: false }, view: { teacher: true, student: true } },
  },
  {
    label: "종합 의견",
    type: "input",
    options: [],
    combineBy: "term",
    authOption: "editByTeacher",
    auth: { edit: { teacher: true, student: false }, view: { teacher: true, student: false } },
  },
];

const createCourse = (academyId, { school, season, owner, title, confirmed }) =>
  Syllabus(academyId).create({
    season: season._id,
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    year: season.year,
    term: season.term,
    user: owner._id,
    userId: owner.userId,
    userName: owner.userName,
    classTitle: title,
    point: 2,
    teachers: [{ _id: owner._id, userId: owner.userId, userName: owner.userName, confirmed }],
  });

/** 평가는 저장할 때 암호화되므로 문서를 만들어 save 한다. */
const enroll = (academyId, { school, season, syllabus, kid, grade, evaluation }) =>
  new (Enrollment(academyId))({
    syllabus: syllabus._id,
    season: season._id,
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    year: season.year,
    term: season.term,
    user: syllabus.user,
    userId: syllabus.userId,
    userName: syllabus.userName,
    classTitle: syllabus.classTitle,
    point: syllabus.point,
    teachers: syllabus.teachers,
    student: kid._id,
    studentId: kid.userId,
    studentName: kid.userName,
    studentGrade: grade,
    evaluation,
  }).save();

/** 김교사의 수업 「생활 수학」(수강생 3명, 평가 일부 비어 있음)과 박교사의 수업 「과학 실험」. */
const seedCourses = async ({ academyId, school, season, teacher, teacher2, students }) => {
  await Season(academyId).updateOne({ _id: season._id }, { $set: { formEvaluation: EVALUATION_FORM } });
  const math = await createCourse(academyId, { school, season, owner: teacher, title: "생활 수학", confirmed: true });
  const science = await createCourse(academyId, { school, season, owner: teacher2, title: "과학 실험", confirmed: true });
  const [student1, student2, student3, student4] = students;
  const mathRows = [
    { kid: student1, evaluation: { 성취도: "A", "종합 의견": "풀이 과정을 꼼꼼히 적고 발표에 적극적으로 참여함." } },
    { kid: student2, evaluation: {} },
    { kid: student3, evaluation: { 성취도: "B" } },
  ];
  for (const row of mathRows) {
    await enroll(academyId, { school, season, syllabus: math, grade: "2학년", ...row });
  }
  await enroll(academyId, {
    school,
    season,
    syllabus: science,
    kid: student4,
    grade: "1학년",
    evaluation: { 성취도: "A", "종합 의견": "실험 기록이 정확함." },
  });
  return { math, science };
};

const ARCHIVE_FORM = [
  {
    label: "상담기록",
    dataType: "array",
    fields: [{ label: "날짜" }, { label: "내용" }],
    authTeacher: "viewAndEditMyStudents",
    authStudent: "undefined",
    authManager: "viewAndEdit",
  },
  {
    label: "독서기록",
    dataType: "array",
    fields: [{ label: "책 제목" }, { label: "느낀 점" }],
    authTeacher: "viewAndEditStudents",
    authStudent: "viewAndEdit",
    authManager: "viewAndEdit",
  },
];

ARCHIVE_FORM.push(
  { label: "성적", dataType: "array", fields: ["학년도", "과목", "점수", "반평균", "등급"].map((label) => ({ label })), authTeacher: "viewAndEditStudents", authStudent: "view", authManager: "viewAndEdit" },
  { label: "건강", dataType: "object", fields: [{ label: "키" }, { label: "시력" }], authTeacher: "viewAndEditStudents", authStudent: "view", authManager: "viewAndEdit" }
);
const SCORES = [["2024", "국어", "80", "70", "B"], ["2024", "수학", "95점", "60", "A"], ["2025", "국어", "88.5", "72", "B"], ["2025", "수학", "", "65", ""], ["2025", "영어", "1,000", "75", "A"], ["2026", "국어", "0", "71", "F"], ["2026", "체육", "P", "", "P"], ["2026", "아주아주긴이름의융합과학탐구실험", "77", "80", "C"]].map(([학년도, 과목, 점수, 반평균, 등급]) => ({ 학년도, 과목, 점수, 반평균, 등급 }));
const ARCHIVE_DATA = [
  {
    성적: SCORES, 건강: { 키: "170", 시력: "1.0" },
    상담기록: [{ 날짜: "2026-11-03", 내용: "진로 상담. 문예 창작 동아리에 관심이 많음." }],
    독서기록: [{ "책 제목": "어린 왕자", "느낀 점": "길들인다는 말이 오래 남았다." }],
  },
  {
    상담기록: [{ 날짜: "2026-11-10", 내용: "과제 제출이 늦어 일정 관리 방법을 함께 정함." }],
    독서기록: [],
  },
  {
    상담기록: [],
    독서기록: [{ "책 제목": "수학 귀신", "느낀 점": "분수가 덜 무서워졌다." }],
  },
  {
    상담기록: [{ 날짜: "2026-11-12", 내용: "전학 후 적응 상담." }],
    독서기록: [],
  },
];

/** 학생 기록 양식 두 가지와 학생별 기록. 기록은 저장할 때 암호화된다. */
const seedRecords = async ({ academyId, school, students }) => {
  await School(academyId).updateOne({ _id: school._id }, { $set: { formArchive: ARCHIVE_FORM } });
  for (const [index, kid] of students.entries()) {
    await new (Archive(academyId))({
      user: kid._id,
      userId: kid.userId,
      userName: kid.userName,
      school: school._id,
      schoolId: school.schoolId,
      schoolName: school.schoolName,
      data: ARCHIVE_DATA[index],
    }).save();
  }
};

const memberRow = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

/** 화면에서 수업 보드를 만들 때(syllabuses.createAltBoard)와 같은 모양이다. */
const createClassBoard = async (academyId, { school, syllabus, teacher, classmates }) => {
  const altBoardRole = new Map([[String(teacher._id), "admin"]]);
  for (const kid of classmates) altBoardRole.set(String(kid._id), "respondent");
  const board = await Board(academyId).create({
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    name: syllabus.classTitle,
    slug: "life-math",
    description: `${syllabus.classTitle} Alt Board`,
    creator: teacher._id,
    creatorId: teacher.userId,
    creatorName: teacher.userName,
    boardMode: "alt",
    boardType: "official",
    syllabus: syllabus._id,
    season: syllabus.season,
    seasonYear: syllabus.year,
    seasonTerm: syllabus.term,
    altBoardRole,
    members: {
      groups: { manager: false, teacher: false, student: false },
      users: [teacher, ...classmates].map(memberRow),
    },
    writers: {
      groups: { manager: false, teacher: false, student: false },
      users: [memberRow(teacher)],
    },
  });
  await Syllabus(academyId).updateOne({ _id: syllabus._id }, { $set: { altBoard: board._id } });
  return board;
};

/** 양식을 만들고 시트를 붙인다. 시트가 없으면 제출이 저장되지 않는다. */
const createForm = async (academyId, { board, school, teacher, title, description, fields, settings }) => {
  const form = await AltForm(academyId).create({
    board: board._id,
    school: school._id,
    creator: teacher._id,
    creatorId: teacher.userId,
    creatorName: teacher.userName,
    title,
    description,
    isActive: true,
    isDraft: false,
    fields,
    settings,
  });
  const sheet = await AltSheet(academyId).create({
    form: form._id,
    board: board._id,
    school: school._id,
    name: title,
  });
  form.sheet = sheet._id;
  await form.save();
  return form;
};

const submitRow = (academyId, { form, kid, data, daysAgo }) =>
  AltSheetRow(academyId).create({
    sheet: form.sheet,
    form: form._id,
    board: form.board,
    _respondent: kid._id,
    _respondentId: kid.userId,
    _respondentName: kid.userName,
    _submittedAt: new Date(Date.now() - daysAgo * DAY_MS),
    isDraft: false,
    isActive: true,
    data,
  });

/**
 * 수업 보드 「생활 수학」에 양식 두 개.
 * - 주간 성찰: 세 명 중 두 명이 냈다(제출 현황). 닷새 뒤 18시(한국 시간) 마감.
 * - 체험학습 신청: 이학생이 냈고 김교사 승인을 기다린다(결재 대기).
 */
const seedBoardWork = async ({ academyId, school, teacher, math, students }) => {
  const [student1, student2, student3] = students;
  const board = await createClassBoard(academyId, {
    school,
    syllabus: math,
    teacher,
    classmates: [student1, student2, student3],
  });
  const reflection = await createForm(academyId, {
    board,
    school,
    teacher,
    title: "주간 성찰",
    description: "이번 주 수업에서 배운 것을 한 줄로 남겨 주세요.",
    fields: [{ _id: "note", label: "배운 점", type: "text", required: true, order: 0 }],
    // 마감이 있어야 할 일의 「마감」이 한국 시간으로 나오는지 볼 수 있다.
    settings: { requiredMode: true, allowResubmit: false, directInputMode: false, closeAt: atHour(5, 18) },
  });
  await submitRow(academyId, { form: reflection, kid: student1, data: { note: "비례식으로 할인율을 구했다." }, daysAgo: 2 });
  await submitRow(academyId, { form: reflection, kid: student2, data: { note: "표를 그래프로 바꾸는 법을 배웠다." }, daysAgo: 1 });

  const approvalField = {
    _id: "approve",
    label: "담임 승인",
    type: "approval",
    required: true,
    order: 1,
    approvalLine: {
      steps: [{ order: 0, label: "담임 승인", mode: "fixed", approver: { ...memberRow(teacher), user: String(teacher._id) } }],
    },
  };
  const trip = await createForm(academyId, {
    board,
    school,
    teacher,
    title: "체험학습 신청",
    description: "체험학습을 가려면 사유를 적고 담임 승인을 받으세요.",
    fields: [{ _id: "reason", label: "사유", type: "text", required: true, order: 0 }, approvalField],
    settings: { requiredMode: false, allowResubmit: true, directInputMode: false },
  });
  await submitRow(academyId, {
    form: trip,
    kid: student1,
    data: { reason: "가족 행사 참석", approve: buildApprovalOnSubmit(approvalField, undefined) },
    daysAgo: 1,
  });
  return { board };
};

/** 한국 시간으로 오늘에서 n일 뒤 h시. 시드를 돌리는 컴퓨터의 시간대와 무관하다. */
const atHour = (daysFromNow, hour) => {
  const { date } = wallParts(new Date(Date.now() + daysFromNow * DAY_MS));
  return wallDateTime(date, `${String(hour).padStart(2, "0")}:00`);
};

/** 학교 일정 둘, 김교사 개인 일정 둘. 날짜는 시드한 날 기준이라 「이번 주 일정」에 걸린다. */
const seedCalendar = async ({ academyId, school, teacher }) => {
  const rows = [
    { title: "학부모 상담일", scope: "school", start: atHour(2, 14), end: atHour(2, 17) },
    { title: "기말 평가 주간", scope: "school", start: atHour(6, 9), end: atHour(6, 16) },
    { title: "교무 회의", scope: "personal", start: atHour(1, 15), end: atHour(1, 16) },
    { title: "수업 자료 준비", scope: "personal", start: atHour(3, 10), end: atHour(3, 11) },
  ];
  await CalendarEvent(academyId).insertMany(
    rows.map((row) => ({ ...row, school: school._id, user: teacher._id, sourceType: "manual" }))
  );
};

/** 학점 규정(라이브러리), 저장된 기억 하나, 내 스킬 하나. 설정 탭이 비어 보이지 않게 한다. */
const seedAlterExtras = async ({ academyId, school, teacher }) => {
  await AiLibraryItem(academyId).create({
    school: school._id,
    kind: "learning",
    visibility: "school",
    owner: teacher._id,
    ownerId: teacher.userId,
    ownerName: teacher.userName,
    title: "학점 이수 규정",
    content:
      "졸업하려면 3년 동안 180학점을 이수해야 합니다. 한 학기에 최대 34학점까지 수강할 수 있습니다. 출석이 3분의 2에 못 미치면 그 과목의 학점은 인정하지 않습니다.",
  });
  await AlterMemory(academyId).create({
    user: teacher._id,
    school: school._id,
    kind: "preference",
    content: "답은 짧은 목록으로 정리해 주세요.",
    source: "user",
    expiresAt: new Date(Date.now() + 180 * DAY_MS),
  });
  await AlterCustomSkill(academyId).create({
    school: school._id,
    visibility: "personal",
    owner: teacher._id,
    ownerName: teacher.userName,
    name: "주간 브리핑",
    when: "한 주를 시작할 때",
    prompt: "이번 주 내 할 일과 학교 일정을 조회해서 요일별로 짧게 정리해 줘.",
    tools: ["get_my_todos", "get_calendar"],
  });
};

/** 학원 스위치를 모두 켜고, 학생도 Alter를 쓰게 학교·학기 권한을 연다. */
const openAllFeatures = async ({ academyId, school, season }) => {
  await Academy.updateOne(
    { academyId },
    { $set: Object.fromEntries(ALL_FEATURE_FLAGS.map((flag) => [flag, true])) }
  );
  await School(academyId).updateOne(
    { _id: school._id },
    { $set: { chatEnabled: true, "aiConfig.permission.student": true } }
  );
  await Season(academyId).updateOne(
    { _id: season._id },
    { $set: { "aiSettings.permission.student": true } }
  );
};

/**
 * @param {{ academyId: string, school: object, season: object, teacher: object, student: object, passwords: { staff: string, student: string } }} base
 *   기본 시드가 만든 문서와, 기본 계정과 같이 쓸 데모 비밀번호
 * @returns {Promise<object>} 화면에 찍을 요약(계정·확인할 것)
 */
export const seedFullDemo = async (base) => {
  const people = await seedPeople(base);
  const courses = await seedCourses({ ...base, ...people });
  await seedRecords({ ...base, students: people.students });
  await seedBoardWork({ ...base, math: courses.math, students: people.students });
  await seedCalendar(base);
  await seedAlterExtras(base);
  await openAllFeatures(base);
  await Academy.updateOne({ academyId: base.academyId }, { $set: { i18nEnabled: true } });
  for (const [userId, auth, locale] of [["adminen", "admin", "en"], ["teacheren", "member", "en"], ["studenten", "member", "en"], ["parent1", "member", "ko"]]) {
    const u = await createUser(base.academyId, base.school, { userId, userName: userId, password: base.passwords.staff, auth, tel: "010-3333-" + (1000 + userId.length) });
    await User(base.academyId).updateOne({ _id: u._id }, { $set: { locale, ...(userId === "parent1" ? { isParent: true } : {}) } });
    if (userId === "adminen") continue;
    await Registration(base.academyId).create({ ...registrationBase(base.school, base.season, u), role: { parent1: "parent", teacheren: "teacher", studenten: "student" }[userId], ...(userId === "studenten" ? { grade: "2" } : {}) });
    if (userId === "parent1") await Registration(base.academyId).updateOne({ season: base.season._id, user: base.student._id }, { $set: { parents: [{ user: u._id, userId, userName: userId }] } });
  }
  return {
    accounts: {
      teacher2: { userId: "teacher2", password: base.passwords.staff },
      admin: { userId: "admin1", password: base.passwords.staff },
      students: ["student2", "student3", "student4"].map((userId) => ({ userId, password: base.passwords.student })),
    },
    switchesOn: ALL_FEATURE_FLAGS,
    data: [
      "담임 반: 김교사 2학년 1반(이학생·박학생·최학생), 박교사 1학년 2반(정학생)",
      "수업: 생활 수학(김교사, 평가 일부 비어 있음), 과학 실험(박교사)",
      "학생 기록: 상담기록(내 반만), 독서기록(모든 학생)",
      "수업 보드 생활 수학: 주간 성찰(2/3 제출, 닷새 뒤 18시 마감), 체험학습 신청(결재 대기 1건)",
      "일정: 학교 2건, 김교사 개인 2건",
      "라이브러리: 학점 이수 규정 / 기억 1건 / 내 스킬 주간 브리핑",
    ],
  };
};
