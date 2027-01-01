/**
 * Local-only seed for the Alter agent demo.
 *
 * Requires MongoDB at DB_URL (default mongodb://127.0.0.1:27017) and the
 * backend env file. Does not start Redis. Re-running replaces the demo academy.
 *
 *   cd backend && node scripts/seedLocalAgentDemo.js
 *   cd backend && node scripts/seedLocalAgentDemo.js --all-features
 *
 * `--all-features` 는 학원 스위치를 모두 켜고, 소유자 계정과 도구별 데이터를 더한다.
 * 모델 키는 ALTER_DEMO_AI_KEY(+ _PROVIDER, _MODEL)나 ALTER_DEMO_AI_FROM=<다른 학원 id>로 넣는다.
 * 한 번 넣은 실제 키는 다시 시드해도 남는다. `--scripted` 는 스크립트 응답으로 되돌린다.
 * 키는 어디에도 찍지 않는다. documentation/getting-started/local-dev.md 참고.
 */
process.env.NODE_ENV = process.env.NODE_ENV || "development";

const { default: mongoose } = await import("mongoose");

await import("../src/env.js");

if (!process.env.DB_URL) {
  process.env.DB_URL = "mongodb://127.0.0.1:27017";
}

const { describeDemoAi, hasEnvKey, isLocalMongoUrl, parseSeedOptions, pickDemoAi } = await import(
  "./lib/demoSeedPlan.js"
);
const options = parseSeedOptions(process.argv.slice(2), process.env);
if (options.scripted && (options.aiFrom || hasEnvKey(process.env))) {
  console.error(
    "seedLocalAgentDemo: --scripted 는 ALTER_DEMO_AI_KEY, ALTER_DEMO_AI_FROM 과 함께 쓸 수 없습니다. 하나만 고르세요."
  );
  process.exit(1);
}

// This script drops the `demo` academy database and recreates it with
// published passwords. backend/.env may point at a shared or production
// cluster, so it only runs against a database on this machine.
const localOnly = isLocalMongoUrl(process.env.DB_URL);
if (process.env.NODE_ENV.trim() === "production") {
  console.error("seedLocalAgentDemo: refusing to run with NODE_ENV=production.");
  process.exit(1);
}
if (!localOnly && process.env.ALTER_DEMO_SEED_ALLOW_REMOTE !== "1") {
  console.error(
    "seedLocalAgentDemo: DB_URL is not a local MongoDB. This script deletes the `demo` academy database.\n" +
      "Point DB_URL at 127.0.0.1, or set ALTER_DEMO_SEED_ALLOW_REMOTE=1 if this database is yours to wipe."
  );
  process.exit(1);
}

if (!process.env.saltRounds) process.env.saltRounds = "10";
if (!process.env.ENCKEY_A) {
  process.env.ENCKEY_A = "RN03obPgAsUqaeCuz2dkpF37smKvADf/MWhyDhELhtQ=";
}
if (!process.env.SIGKEY_A) {
  process.env.SIGKEY_A =
    "DgLeAel1//lEAMtabB2FiVII0N+d48VJ7ZFC3n2msvJ8w4TO48mTy0//gF0AX5msnzt+x1L2UJCNB2IyUFnWaw==";
}
if (!process.env.ENCKEY_E) process.env.ENCKEY_E = process.env.ENCKEY_A;
if (!process.env.SIGKEY_E) process.env.SIGKEY_E = process.env.SIGKEY_A;

const { Academy } = await import("../src/models/Academy.js");
const { addConnection } = await import("../src/_database/mongodb/index.js");
const { User } = await import("../src/models/User.js");
const { School } = await import("../src/models/School.js");
const { Season } = await import("../src/models/Season.js");
const { Registration } = await import("../src/models/Registration.js");
const { Board } = await import("../src/models/Board.js");
const { AltForm } = await import("../src/models/AltForm.js");
const { AltSheet } = await import("../src/models/AltSheet.js");
const { Syllabus } = await import("../src/models/Syllabus.js");
const { Enrollment } = await import("../src/models/Enrollment.js");
const { wallParts } = await import("../src/alter/tools/lib/wallTime.js");

const ACADEMY_ID = "demo";
const PASSWORD = "Teacher1!";
const STUDENT_PASSWORD = "Student1!";

const waitFor = async (conn, label) => {
  if (conn.readyState === 1) return;
  await conn.asPromise();
  if (conn.readyState !== 1) {
    throw new Error(`${label} connection not ready`);
  }
};

await waitFor(Academy.db, "root");

const AI_FIELDS = "+aiApiKey aiProvider aiModel";
const existing = await Academy.findOne({ academyId: ACADEMY_ID }).select(`+dbName ${AI_FIELDS}`);
// 다른 학원의 키를 옮기는 일은 이 컴퓨터의 DB에서만 한다.
const aiSource =
  options.aiFrom && localOnly
    ? await Academy.findOne({ academyId: options.aiFrom }).select(AI_FIELDS).lean()
    : null;
if (options.aiFrom && !aiSource) {
  console.error(
    `seedLocalAgentDemo: ALTER_DEMO_AI_FROM=${options.aiFrom} 학원을 쓸 수 없습니다(없는 학원이거나 이 컴퓨터의 DB가 아님).`
  );
  process.exit(1);
}
const demoAi = pickDemoAi({
  env: process.env,
  source: aiSource,
  previous: existing,
  forceScripted: options.scripted,
});
if (options.aiFrom && !["env", "academy"].includes(demoAi.origin)) {
  console.error(
    `seedLocalAgentDemo: ALTER_DEMO_AI_FROM=${options.aiFrom} 학원에 쓸 수 있는 AI 키가 없습니다(키가 비었거나 ENCKEY_S가 달라 풀지 못함).`
  );
  process.exit(1);
}
if (existing) {
  const dbName = existing.dbName || `${ACADEMY_ID}-db`;
  const dropConn = mongoose.createConnection(
    `${process.env.DB_URL.trim()}/${dbName}`
  );
  await dropConn.asPromise();
  await dropConn.dropDatabase();
  await dropConn.close();
  await Academy.deleteOne({ _id: existing._id });
}

const academy = await Academy.create({
  academyId: ACADEMY_ID,
  academyName: "데모학원",
  email: "demo@example.com",
  tel: "010-0000-0000",
  adminId: "admin",
  adminName: "관리자",
  isActivated: true,
  boardEnabled: true,
  aiEnabled: true,
  aiProvider: demoAi.provider,
  aiModel: demoAi.model,
  aiApiKey: demoAi.apiKey,
  plans: {
    alt: { enabled: true },
    shift: { enabled: true },
    ctrl: { enabled: true, tokenLimit: null, usedTokens: 0 },
  },
});

addConnection(academy);

const school = await School(ACADEMY_ID).create({
  schoolId: "demo",
  schoolName: "데모학교",
  aiEnabled: true,
  aiBySchool: true,
  boardEnabled: true,
  aiConfig: {
    permission: { teacher: true, student: false, exceptions: [] },
    skills: {},
  },
});

const teacher = await User(ACADEMY_ID).create({
  userId: "teacher1",
  userName: "김교사",
  password: PASSWORD,
  auth: "member",
  email: "teacher1@example.com",
  tel: "010-1111-1111",
  academyId: ACADEMY_ID,
  academyName: "데모학원",
  schools: [
    {
      school: school._id,
      schoolId: school.schoolId,
      schoolName: school.schoolName,
      schoolAuth: "member",
    },
  ],
});

const student = await User(ACADEMY_ID).create({
  userId: "student1",
  userName: "이학생",
  password: STUDENT_PASSWORD,
  auth: "member",
  email: "student1@example.com",
  tel: "010-2222-2222",
  academyId: ACADEMY_ID,
  academyName: "데모학원",
  schools: [
    {
      school: school._id,
      schoolId: school.schoolId,
      schoolName: school.schoolName,
      schoolAuth: "member",
    },
  ],
});

// 학기 기간이 없으면 홈 달력의 수업 일정 동기화가 404로 끝난다. 오늘을 낀 기간을 넣는다.
const DAY_MS = 24 * 60 * 60 * 1000;
const seasonPeriod = {
  start: wallParts(new Date(Date.now() - 90 * DAY_MS)).date,
  end: wallParts(new Date(Date.now() + 180 * DAY_MS)).date,
};

const season = await Season(ACADEMY_ID).create({
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  year: "2026",
  term: "1",
  period: seasonPeriod,
  isActivated: true,
  subjects: { label: ["교과", "과목"], data: [["창의융합", "창의융합 프로젝트"]] },
  formEvaluation: [
    { label: "수행평가", type: "input", combineBy: "term", authOption: "editByTeacher", auth: { edit: { teacher: true, student: false }, view: { teacher: true, student: false } } },
    { label: "세부 능력 및 특기 사항", type: "input", combineBy: "term", authOption: "editByTeacher", auth: { edit: { teacher: true, student: false }, view: { teacher: true, student: false } } },
    { label: "점수", type: "input-number", combineBy: "term", authOption: "editByTeacher", auth: { edit: { teacher: true, student: false }, view: { teacher: true, student: false } } },
  ],
  aiSettings: {
    permission: { teacher: true, student: false },
    guidelines: "",
    references: [],
    examples: {},
    exampleSyllabusIds: [],
  },
});

await Registration(ACADEMY_ID).create({
  season: season._id,
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  year: "2026",
  term: "1",
  user: teacher._id,
  userId: teacher.userId,
  userName: teacher.userName,
  role: "teacher",
  period: seasonPeriod,
  isActivated: true,
  permissionSyllabusV2: true,
  permissionEvaluationV2: true,
});

await Registration(ACADEMY_ID).create({
  season: season._id,
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  year: "2026",
  term: "1",
  user: student._id,
  userId: student.userId,
  userName: student.userName,
  role: "student",
  period: seasonPeriod,
  isActivated: true,
});

const board = await Board(ACADEMY_ID).create({
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  scope: "school",
  name: "교무보드",
  slug: "faculty",
  creator: teacher._id,
  creatorId: teacher.userId,
  creatorName: teacher.userName,
  isActive: true,
  boardMode: "alt",
  members: {
    groups: { manager: true, teacher: true, student: false },
    users: [],
  },
});

const form = await AltForm(ACADEMY_ID).create({
  board: board._id,
  school: school._id,
  creator: teacher._id,
  creatorId: teacher.userId,
  creatorName: teacher.userName,
  title: "출석 점검",
  description: "오늘 출석을 남겨 주세요.",
  isActive: true,
  isDraft: false,
  fields: [
    {
      _id: "memo",
      label: "메모",
      type: "text",
      required: false,
      order: 0,
    },
  ],
  settings: {
    requiredMode: true,
    allowResubmit: false,
    directInputMode: false,
  },
});

// 화면에서 양식을 만들 때처럼 시트를 붙인다. 시트가 없으면 제출이 저장되지 않는다.
const sheet = await AltSheet(ACADEMY_ID).create({
  form: form._id,
  board: board._id,
  school: school._id,
  name: form.title,
});
form.sheet = sheet._id;
await form.save();

const syllabus = await Syllabus(ACADEMY_ID).create({
  season: season._id,
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  year: "2026",
  term: "1",
  user: teacher._id,
  userId: teacher.userId,
  userName: teacher.userName,
  classTitle: "1학기 문학 탐구와 창의융합 글쓰기",
  subject: ["창의융합", "창의융합 프로젝트"],
  point: 1,
  teachers: [
    {
      _id: teacher._id,
      userId: teacher.userId,
      userName: teacher.userName,
      confirmed: false,
    },
  ],
});

for (const [index, name] of ["이학생", "홍길동", "김하늘", "박바다", "최노을"].entries()) {
  await Enrollment(ACADEMY_ID).create({
    syllabus: syllabus._id,
    season: season._id,
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    year: "2026",
    term: "1",
    user: teacher._id,
    userId: teacher.userId,
    userName: teacher.userName,
    classTitle: syllabus.classTitle,
    subject: syllabus.subject,
    point: 1,
    teachers: syllabus.teachers,
    student: index === 0 ? student._id : new mongoose.Types.ObjectId(),
    studentId: `student${index + 1}`,
    studentName: name,
    studentGrade: "1학년",
    evaluation: {},
  });
}

const summary = {
  academyId: ACADEMY_ID,
  seasonId: String(season._id),
  schoolId: String(school._id),
  teacher: { userId: "teacher1", password: PASSWORD },
  student: { userId: "student1", password: STUDENT_PASSWORD },
  todos: ["출석 점검", "문학 탐구"],
  ai: describeDemoAi(demoAi),
};

if (options.allFeatures) {
  const { ensureLocalOwner, seedFullDemo, OWNER } = await import("./lib/demoFullData.js");
  summary.allFeatures = await seedFullDemo({
    academyId: ACADEMY_ID,
    school,
    season,
    teacher,
    student,
    passwords: { staff: PASSWORD, student: STUDENT_PASSWORD },
  });
  // 소유자 계정은 이 컴퓨터의 DB에만 만든다(ALTER_DEMO_SEED_ALLOW_REMOTE로도 넘지 않는다).
  if (localOnly) {
    const owner = await ensureLocalOwner();
    summary.owner = owner.created
      ? { academyId: "root", userId: OWNER.userId, password: OWNER.password }
      : { academyId: "root", userId: owner.userId, note: "이미 있는 소유자 계정을 그대로 둡니다." };
  }
}

console.log(JSON.stringify(summary, null, 2));
await mongoose.disconnect();
process.exit(0);
