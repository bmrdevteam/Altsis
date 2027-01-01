/**
 * 하루평가용 가상 학교 시드. 학원 `dayeval`(시험용 햇살중학교)을 만들거나 새로 만든다.
 * 이름은 모두 지어낸 것이다. 무엇을 넣는지는 src/alter/eval/day/dayWorld.js와 daySeedPlan.js에 있다.
 *
 * 넣는 것: 교사 5명, 학생 40명(3개 반), 수업 7개와 평가(일부 비어 있음), 수업 보드 활동과 제출,
 * 담임 반 체험학습 신청(결재 대기 2건), 교무 물품 구입 기안(결재 대기 1건), 학교·개인 일정,
 * 체험학습 규정(라이브러리), 1:1 메시지 2건.
 *
 *   cd backend
 *   DAYEVAL_PASSWORD='...' node scripts/seedDayEvalSchool.js --dry-run   # 무엇을 넣을지만 보기
 *   DAYEVAL_PASSWORD='...' node scripts/seedDayEvalSchool.js             # 이 컴퓨터의 DB
 *   DAYEVAL_PASSWORD='...' DAYEVAL_SEED_DB_HOST=<DB 호스트> node scripts/seedDayEvalSchool.js  # 시험 서버 DB
 *
 * 환경 변수
 *   DAYEVAL_PASSWORD       시험 계정 모두의 비밀번호(필수, 찍지 않음)
 *   DAYEVAL_SEED_DB_HOST   DB_URL이 원격일 때 그 호스트 이름을 그대로(필수). 운영 DB에는 돌리지 않는다.
 *   DAYEVAL_BASE_MONDAY    기준 월요일(YYYY-MM-DD). 없으면 실행한 주의 월요일.
 *   DAYEVAL_AI_FROM        모델 설정을 빌려 올 다른 학원 id(읽기만 함). 없으면 DAYEVAL_AI_KEY
 *                          (+ DAYEVAL_AI_PROVIDER, DAYEVAL_AI_MODEL), 그것도 없으면 스크립트 응답.
 *   --scripted             실제 모델 없이 스크립트 응답으로.
 *
 * 다시 돌리면 `dayeval` 학원만 지우고 새로 만든다. 그 학원이 이 시드가 만든 것이 아니면 멈춘다.
 * 처음 만들 때는 이미 떠 있는 백엔드가 새 학원 DB 연결을 모르므로 백엔드를 한 번 다시 띄워야 한다.
 */
process.env.NODE_ENV = process.env.NODE_ENV || "development";

const { default: mongoose } = await import("mongoose");
await import("../src/env.js");
if (!process.env.DB_URL) process.env.DB_URL = "mongodb://127.0.0.1:27017";

const { canReplaceAcademy, checkPassword, checkTarget, parseDaySeedOptions } =
  await import("./lib/dayEvalSeedGuards.js");
const { describeDemoAi, pickDemoAi } = await import("./lib/demoSeedPlan.js");
const {
  buildDaySeedPlan,
  summarizePlan,
  thisMondayFrom,
  SEASON_EVALUATION_FORM,
  SEASON_SYLLABUS_FORM,
} = await import("../src/alter/eval/day/daySeedPlan.js");
const { SEASON_COURSE_LISTS } = await import("../src/alter/eval/day/seasonCourseLists.js");

const fail = (message) => {
  console.error(`seedDayEvalSchool: ${message}`);
  process.exit(1);
};

const options = parseDaySeedOptions(process.argv.slice(2), process.env);
const now = Date.now();
const baseMonday = options.baseMonday || thisMondayFrom(now);
let plan;
try {
  plan = buildDaySeedPlan({ baseMonday, now });
} catch (err) {
  fail(err.message);
}

const target = checkTarget({ dbUrl: process.env.DB_URL, env: process.env });
if (!target.ok) fail(target.reason);
const password = checkPassword(process.env.DAYEVAL_PASSWORD);
if (!password.ok) fail(password.reason);

if (options.dryRun) {
  console.log(
    JSON.stringify(
      { dryRun: true, dbHost: target.host, ...summarizePlan(plan) },
      null,
      2,
    ),
  );
  process.exit(0);
}

if (!process.env.saltRounds) process.env.saltRounds = "10";
if (target.local) {
  // 로컬 DB에서만 암호화 키 기본값을 채운다. 시험 서버는 서버의 .env 키를 그대로 써야 한다.
  if (!process.env.ENCKEY_A)
    process.env.ENCKEY_A = "RN03obPgAsUqaeCuz2dkpF37smKvADf/MWhyDhELhtQ=";
  if (!process.env.SIGKEY_A) {
    process.env.SIGKEY_A =
      "DgLeAel1//lEAMtabB2FiVII0N+d48VJ7ZFC3n2msvJ8w4TO48mTy0//gF0AX5msnzt+x1L2UJCNB2IyUFnWaw==";
  }
  if (!process.env.ENCKEY_E) process.env.ENCKEY_E = process.env.ENCKEY_A;
  if (!process.env.SIGKEY_E) process.env.SIGKEY_E = process.env.SIGKEY_A;
} else if (!process.env.ENCKEY_A || !process.env.SIGKEY_A) {
  fail(
    "시험 서버 DB에 넣을 때는 서버의 .env(ENCKEY_A, SIGKEY_A)가 있는 backend 폴더에서 돌려야 합니다.",
  );
}

const models = await import("../src/models/index.js");
// 등록의 권한은 앱(services/registrations.js)과 같이 학기 권한에서 계산한다.
const { hasPermission } = await import("../src/services/seasons.js");
const {
  Academy,
  AiLibraryItem,
  AltForm,
  AltSheet,
  AltSheetRow,
  Board,
  CalendarEvent,
  ChatMessage,
  ChatRoom,
  Enrollment,
  Registration,
  School,
  Season,
  Syllabus,
  User,
} = models;
const { addConnection } = await import("../src/_database/mongodb/index.js");
const { buildApprovalOnSubmit } = await import("../src/utils/approvalLine.js");
const { ALL_FEATURE_FLAGS } = await import("./lib/demoSeedPlan.js");

if (Academy.db.readyState !== 1) await Academy.db.asPromise();

// ── 학원 ─────────────────────────────────────────────────────────────
const ACADEMY_ID = plan.academy.academyId;
const AI_FIELDS = "+aiApiKey aiProvider aiModel";
const existing = await Academy.findOne({ academyId: ACADEMY_ID })
  .select(`+dbName email academyId ${AI_FIELDS}`)
  .lean();
const replace = canReplaceAcademy(existing, plan.academy.email);
if (!replace.ok) fail(replace.reason);

const aiSource = options.aiFrom
  ? await Academy.findOne({ academyId: options.aiFrom })
      .select(AI_FIELDS)
      .lean()
  : null;
if (options.aiFrom && !aiSource)
  fail(`DAYEVAL_AI_FROM=${options.aiFrom} 학원이 없습니다.`);
const ai = pickDemoAi({
  env: {
    ALTER_DEMO_AI_KEY: process.env.DAYEVAL_AI_KEY,
    ALTER_DEMO_AI_PROVIDER: process.env.DAYEVAL_AI_PROVIDER,
    ALTER_DEMO_AI_MODEL: process.env.DAYEVAL_AI_MODEL,
  },
  source: aiSource,
  previous: existing,
  forceScripted: options.scripted,
});
if (options.aiFrom && ai.origin !== "academy")
  fail(
    `DAYEVAL_AI_FROM=${options.aiFrom} 학원에서 쓸 수 있는 AI 키를 읽지 못했습니다.`,
  );

const createdNew = !existing;
if (replace.replace) {
  const dropConn = mongoose.createConnection(
    `${process.env.DB_URL.trim()}/${existing.dbName || `${ACADEMY_ID}-db`}`,
  );
  await dropConn.asPromise();
  await dropConn.dropDatabase();
  await dropConn.close();
  await Academy.deleteOne({ _id: existing._id });
}

const academy = await Academy.create({
  ...plan.academy,
  tel: "010-9000-0000",
  isActivated: true,
  boardEnabled: true,
  driveEnabled: true, // 시험 서버의 같은 학교처럼 「드라이브」를 켠다
  alterDmEnabled: true, // 1:1 메시지 보내기(확인 카드까지만 보고 누르지 않는다)
  alterDmReadEnabled: true, // 1:1 메시지 읽기(대화는 가상, eval/live/worlds/directMessages.js)
  aiEnabled: true,
  aiProvider: ai.provider,
  aiModel: ai.model,
  aiApiKey: ai.apiKey,
  aiImageProvider: "openai", // 그림은 확인 카드까지만 잰다(「진행」을 누르지 않는다). 진짜 키가 아니다
  aiImageApiKey: "eval-no-image-key",
  plans: {
    alt: { enabled: true },
    shift: { enabled: true },
    ctrl: { enabled: true, tokenLimit: null, usedTokens: 0 },
  },
  ...Object.fromEntries(ALL_FEATURE_FLAGS.map((flag) => [flag, true])),
});
addConnection(academy);

// ── 학교·사람·학기 ────────────────────────────────────────────────────
const school = await School(ACADEMY_ID).create({
  ...plan.school,
  aiEnabled: true,
  aiBySchool: true,
  boardEnabled: true,
  chatEnabled: true,
  aiConfig: {
    permission: { teacher: true, student: true, exceptions: [] },
    skills: {},
  },
});
const schoolEntry = {
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
};

/** key → User 문서 */
const people = new Map();
for (const row of plan.users) {
  const user = await User(ACADEMY_ID).create({
    userId: row.userId,
    userName: row.userName,
    password: process.env.DAYEVAL_PASSWORD,
    auth: "member",
    email: `${row.userId}@example.com`,
    tel: row.tel,
    academyId: ACADEMY_ID,
    academyName: plan.academy.academyName,
    schools: [{ ...schoolEntry, schoolAuth: row.schoolAuth }],
  });
  people.set(row.key, user);
}
const who = (key) => {
  const user = people.get(key);
  if (!user) throw new Error(`계획에 없는 사람: ${key}`);
  return user;
};
const memberRow = (user) => ({
  user: user._id,
  userId: user.userId,
  userName: user.userName,
});

const season = await Season(ACADEMY_ID).create({
  ...schoolEntry,
  ...plan.season,
  isActivated: true,
  formEvaluation: SEASON_EVALUATION_FORM,
  formSyllabus: SEASON_SYLLABUS_FORM,
  ...SEASON_COURSE_LISTS,
  permissionSyllabusV2: { teacher: true, student: false, exceptions: [] },
  permissionEnrollmentV2: { teacher: true, student: true, exceptions: [] },
  permissionEvaluationV2: { teacher: true, student: false, exceptions: [] },
  aiSettings: {
    permission: { teacher: true, student: true },
    guidelines: "",
    references: [],
    examples: {},
    exampleSyllabusIds: [],
  },
});
const seasonBase = {
  season: season._id,
  ...schoolEntry,
  year: season.year,
  term: season.term,
};

for (const row of plan.users) {
  const user = who(row.key);
  const homeroom = row.homeroomKey ? who(row.homeroomKey) : null;
  await Registration(ACADEMY_ID).create({
    ...seasonBase,
    period: season.period,
    ...memberRow(user),
    role: row.role,
    isActivated: true,
    // 전에는 교사에게 수업 권한만 직접 넣어, 학기가 평가 권한을 줘도 등록에는 없었다.
    // 그래서 평가 초안 요청이 "권한이 없습니다"로 끝났다(2026-12-12 하루 평가 day-artifact-evaluation).
    permissionSyllabusV2: hasPermission("syllabus", season, user.userId, row.role),
    permissionEnrollmentV2: hasPermission("enrollment", season, user.userId, row.role),
    permissionEvaluationV2: hasPermission("evaluation", season, user.userId, row.role),
    ...(row.grade ? { grade: row.grade, group: row.group } : {}),
    ...(homeroom
      ? {
          teacher: homeroom._id,
          teacherId: homeroom.userId,
          teacherName: homeroom.userName,
        }
      : {}),
  });
}

// ── 수업·수강·평가 ────────────────────────────────────────────────────
const syllabi = new Map();
for (const c of plan.courses) {
  const owner = who(c.ownerKey);
  const syllabus = await Syllabus(ACADEMY_ID).create({
    ...seasonBase,
    user: owner._id,
    userId: owner.userId,
    userName: owner.userName,
    classTitle: c.classTitle,
    classroom: c.classroom,
    subject: c.subject,
    point: c.point,
    time: c.time,
    info: c.info,
    teachers: [
      {
        _id: owner._id,
        userId: owner.userId,
        userName: owner.userName,
        confirmed: true,
      },
    ],
  });
  syllabi.set(c.key, syllabus);
  for (const kidKey of c.students) {
    const kid = who(kidKey);
    const reg = plan.users.find((u) => u.key === kidKey);
    // 평가는 저장할 때 암호화되므로 문서를 만들어 save 한다.
    await new (Enrollment(ACADEMY_ID))({
      ...seasonBase,
      syllabus: syllabus._id,
      user: syllabus.user,
      userId: syllabus.userId,
      userName: syllabus.userName,
      classTitle: syllabus.classTitle,
      point: syllabus.point,
      teachers: syllabus.teachers,
      student: kid._id,
      studentId: kid.userId,
      studentName: kid.userName,
      studentGrade: reg?.grade,
      evaluation: c.evaluations[kidKey] || {},
    }).save();
  }
}

// ── 보드·양식·제출·결재 ───────────────────────────────────────────────
const resolveField = (field) => {
  if (field.type !== "approval") return field;
  return {
    ...field,
    approvalLine: {
      steps: field.approvalLine.steps.map(({ approverKey, ...step }) => {
        const approver = who(approverKey);
        return {
          ...step,
          approver: { ...memberRow(approver), user: String(approver._id) },
        };
      }),
    },
  };
};

let formCount = 0;
let rowCount = 0;
for (const b of plan.boards) {
  const admin = who(b.adminKey);
  const respondents = b.respondentKeys.map(who);
  const altBoardRole = new Map([[String(admin._id), "admin"]]);
  for (const user of respondents) {
    if (!altBoardRole.has(String(user._id)))
      altBoardRole.set(String(user._id), "respondent");
  }
  const syllabus = b.courseKey ? syllabi.get(b.courseKey) : null;
  const members = [
    admin,
    ...respondents.filter((u) => String(u._id) !== String(admin._id)),
  ];
  const board = await Board(ACADEMY_ID).create({
    ...schoolEntry,
    name: b.name,
    slug: b.slug,
    description: `${b.name} 보드`,
    creator: admin._id,
    creatorId: admin.userId,
    creatorName: admin.userName,
    isActive: true,
    boardMode: "alt",
    boardType: b.kind === "course" ? "official" : "user",
    ...(syllabus
      ? {
          syllabus: syllabus._id,
          season: season._id,
          seasonYear: season.year,
          seasonTerm: season.term,
        }
      : {}),
    altBoardRole,
    members: {
      groups: { manager: false, teacher: false, student: false },
      users: members.map(memberRow),
    },
    writers: {
      groups: { manager: false, teacher: false, student: false },
      users: [memberRow(admin)],
    },
  });
  if (syllabus)
    await Syllabus(ACADEMY_ID).updateOne(
      { _id: syllabus._id },
      { $set: { altBoard: board._id } },
    );

  for (const f of b.forms) {
    const fields = f.fields.map(resolveField);
    const form = await AltForm(ACADEMY_ID).create({
      board: board._id,
      school: school._id,
      creator: admin._id,
      creatorId: admin.userId,
      creatorName: admin.userName,
      title: f.title,
      description: f.description,
      isActive: true,
      isDraft: false,
      fields,
      settings: f.settings,
    });
    const sheet = await AltSheet(ACADEMY_ID).create({
      form: form._id,
      board: board._id,
      school: school._id,
      name: f.title,
    });
    form.sheet = sheet._id;
    await form.save();
    formCount += 1;

    const approval = fields.find((x) => x.type === "approval");
    for (const r of f.rows) {
      const kid = who(r.respondentKey);
      const data = { ...r.data };
      if (approval)
        data[approval._id] = buildApprovalOnSubmit(approval, undefined);
      await AltSheetRow(ACADEMY_ID).create({
        sheet: sheet._id,
        form: form._id,
        board: board._id,
        _respondent: kid._id,
        _respondentId: kid.userId,
        _respondentName: kid.userName,
        _submittedAt: r.submittedAt,
        isDraft: false,
        isActive: true,
        data,
      });
      rowCount += 1;
    }
  }
}

// ── 일정·규정·메시지 ──────────────────────────────────────────────────
await CalendarEvent(ACADEMY_ID).insertMany(
  plan.calendar.map((e) => ({
    title: e.title,
    scope: e.scope,
    start: e.start,
    end: e.end,
    isAllDay: e.isAllDay,
    school: school._id,
    user: who(e.ownerKey)._id,
    sourceType: "manual",
  })),
);

for (const r of plan.library) {
  const owner = who(r.ownerKey);
  await AiLibraryItem(ACADEMY_ID).create({
    school: school._id,
    kind: "learning",
    visibility: "school",
    owner: owner._id,
    ownerId: owner.userId,
    ownerName: owner.userName,
    title: r.title,
    content: r.text || r.content,
  });
}

for (const m of plan.messages) {
  const from = who(m.fromKey);
  const to = who(m.toKey);
  let room = await ChatRoom(ACADEMY_ID).findOne({
    type: "direct",
    "participants.user": { $all: [from._id, to._id] },
  });
  if (!room) {
    room = await ChatRoom(ACADEMY_ID).create({
      type: "direct",
      creator: from._id,
      creatorId: from.userId,
      creatorName: from.userName,
      // 보낸 사람만 읽은 상태로 둔다. 받는 사람에게는 안 읽은 메시지다.
      participants: [
        { ...memberRow(from), joinedAt: m.sentAt, lastReadAt: m.sentAt },
        { ...memberRow(to), joinedAt: m.sentAt },
      ],
    });
  }
  const message = await ChatMessage(ACADEMY_ID).create({
    room: room._id,
    sender: from._id,
    senderId: from.userId,
    senderName: from.userName,
    content: m.text,
    messageType: "text",
    readBy: [{ user: from._id, readAt: m.sentAt }],
  });
  // 저장 시각이 실행 시각으로 찍히므로, 계획의 보낸 시각으로 되돌린다.
  // createdAt은 mongoose가 바꾸지 못하게 막아 updateOne이 말없이 버린다. 드라이버로 바로 쓴다.
  await ChatMessage(ACADEMY_ID).collection.updateOne(
    { _id: message._id },
    { $set: { createdAt: m.sentAt, updatedAt: m.sentAt } },
  );
  await ChatRoom(ACADEMY_ID).updateOne(
    { _id: room._id },
    {
      $set: {
        lastMessage: {
          content: m.text.slice(0, 100),
          sender: from._id,
          senderName: from.userName,
          sentAt: m.sentAt,
        },
      },
    },
  );
}

console.log(
  JSON.stringify(
    {
      ok: true,
      dbHost: target.host,
      ...summarizePlan(plan),
      seeded: { forms: formCount, rows: rowCount },
      ai: describeDemoAi(ai),
      login:
        "학원 id dayeval, 위 교사 아이디, 비밀번호는 DAYEVAL_PASSWORD로 넣은 값",
      next: createdNew
        ? "처음 만든 학원입니다. 떠 있는 백엔드를 한 번 다시 띄워야 이 학원에 로그인됩니다."
        : "기존 시드 학원을 새로 만들었습니다. 백엔드를 다시 띄울 필요는 없습니다.",
    },
    null,
    2,
  ),
);
await mongoose.disconnect();
process.exit(0);
