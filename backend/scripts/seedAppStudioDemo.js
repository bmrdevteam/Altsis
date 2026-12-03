/**
 * 앱 스튜디오 데모 학교·보드·교사·학생.
 * 실행: cd backend && NODE_ENV=development node scripts/seedAppStudioDemo.js
 */
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(root, ".env") });
process.env.NODE_ENV = process.env.NODE_ENV || "development";

const ACADEMY_ID = "demo";
const PASSWORD = {
  teacher: "Teacher1!",
  student: "Student1!",
};

const { conn, addConnection } = await import("../src/_database/mongodb/index.js");
const { Academy } = await import("../src/models/Academy.js");
const { User } = await import("../src/models/User.js");
const { School } = await import("../src/models/School.js");
const { Season } = await import("../src/models/Season.js");
const { Registration } = await import("../src/models/Registration.js");
const { Board } = await import("../src/models/Board.js");

function waitRoot() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (conn.root?.readyState === 1) return resolve();
      if (Date.now() - started > 20000) return reject(new Error("MongoDB에 연결하지 못했습니다."));
      setTimeout(tick, 200);
    };
    tick();
  });
}

async function upsertUser(model, fields) {
  let user = await model.findOne({ userId: fields.userId });
  if (!user) user = new model({ userId: fields.userId });
  Object.assign(user, fields);
  user.password = fields.password;
  user.markModified("password");
  await user.save();
  return user;
}

await waitRoot();

let academy = await Academy.findOne({ academyId: ACADEMY_ID }).select("+dbName +aiApiKey");
if (!academy) {
  academy = new Academy({
    academyId: ACADEMY_ID,
    academyName: "데모학교",
    email: "demo@school.test",
    tel: "010-0000-0000",
    adminId: "teacher",
    adminName: "김선생",
    dbName: ACADEMY_ID,
  });
}
academy.academyName = "데모학교";
academy.dbName = academy.dbName || ACADEMY_ID;
academy.isActivated = true;
academy.boardEnabled = true;
academy.aiEnabled = true;
academy.plans = {
  ...(academy.plans?.toObject?.() || academy.plans || {}),
  alt: { enabled: true },
  shift: { enabled: true },
  ctrl: { enabled: true, tokenLimit: null, usedTokens: academy.plans?.ctrl?.usedTokens || 0 },
};
academy.aiUsageLimits = { enabled: true, dailyUserAlts: 20 };
academy.markModified("plans");
academy.markModified("aiUsageLimits");
await academy.save();

if (!conn[ACADEMY_ID]) addConnection(academy);
await new Promise((resolve, reject) => {
  const started = Date.now();
  const tick = () => {
    if (conn[ACADEMY_ID]?.readyState === 1) return resolve();
    if (Date.now() - started > 20000) return reject(new Error("데모 데이터베이스에 연결하지 못했습니다."));
    setTimeout(tick, 200);
  };
  tick();
});

const users = User(ACADEMY_ID);
const teacher = await upsertUser(users, {
  userId: "teacher",
  userName: "김선생",
  password: PASSWORD.teacher,
  auth: "manager",
  email: "teacher@school.test",
  tel: "010-1111-2222",
  academyId: ACADEMY_ID,
  academyName: "데모학교",
});
const student = await upsertUser(users, {
  userId: "student",
  userName: "이학생",
  password: PASSWORD.student,
  auth: "member",
  email: "student@school.test",
  tel: "010-3333-4444",
  academyId: ACADEMY_ID,
  academyName: "데모학교",
});

let school = await School(ACADEMY_ID).findOne({ schoolId: "demo" });
if (!school) {
  school = new (School(ACADEMY_ID))({ schoolId: "demo", schoolName: "데모학교" });
}
school.schoolName = "데모학교";
school.aiEnabled = true;
school.boardEnabled = true;
school.aiConfig = {
  permission: { teacher: true, student: false, exceptions: [] },
  skills: school.aiConfig?.skills || {},
};
school.markModified("aiConfig");
await school.save();

teacher.schools = [{ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, schoolAuth: "manager" }];
student.schools = [{ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, schoolAuth: "member" }];
await teacher.save();
await student.save();

let season = await Season(ACADEMY_ID).findOne({ school: school._id, year: "2026", term: "1" });
if (!season) {
  season = new (Season(ACADEMY_ID))({
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    year: "2026",
    term: "1",
  });
}
season.isActivated = true;
season.aiSettings = {
  enabled: true,
  permission: { teacher: true, student: false },
  guidelines: "",
  references: [],
  examples: {},
  exampleSyllabusIds: [],
};
season.markModified("aiSettings");
await season.save();

for (const [person, role] of [[teacher, "teacher"], [student, "student"]]) {
  await Registration(ACADEMY_ID).findOneAndUpdate(
    { season: season._id, user: person._id },
    {
      season: season._id,
      school: school._id,
      schoolId: school.schoolId,
      schoolName: school.schoolName,
      year: season.year,
      term: season.term,
      user: person._id,
      userId: person.userId,
      userName: person.userName,
      role,
      isActivated: true,
    },
    { upsert: true, new: true }
  );
}

let board = await Board(ACADEMY_ID).findOne({ school: school._id, slug: "demo-class" });
if (!board) {
  board = new (Board(ACADEMY_ID))({
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    name: "데모 학급",
    slug: "demo-class",
  });
}
board.name = "데모 학급";
board.scope = "school";
board.boardMode = "alt";
board.isActive = true;
board.creator = teacher._id;
board.creatorId = teacher.userId;
board.creatorName = teacher.userName;
board.members = {
  groups: { manager: true, teacher: true, student: true },
  users: [{ user: student._id, userId: student.userId, userName: student.userName }],
};
board.writers = {
  groups: { manager: true, teacher: true, student: false },
  users: [{ user: teacher._id, userId: teacher.userId, userName: teacher.userName }],
};
board.markModified("members");
board.markModified("writers");
await board.save();

console.log(JSON.stringify({
  academyId: ACADEMY_ID,
  schoolId: String(school._id),
  seasonId: String(season._id),
  boardId: String(board._id),
  loginPath: `/${ACADEMY_ID}/login`,
  boardPath: `/${ACADEMY_ID}/${school.schoolId}/boards/${board._id}#활동`,
  teacher: { userId: "teacher", password: PASSWORD.teacher },
  student: { userId: "student", password: PASSWORD.student },
}, null, 2));

process.exit(0);
