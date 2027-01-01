/**
 * 템플릿을 시험하는 가상 학교. `seedLocalAgentDemo.js --all-features`가 만든 demo 학원에 학부모 두 명과 빈 보드 하나를 더한다.
 * 지어낸 사람이고, 이 컴퓨터의 DB에만 쓴다. 쓰는 법: e2e/template-school/README.md
 */
import mongoose from "mongoose";
import { isLocalMongoUrl } from "./lib/demoSeedPlan.js";

if (!isLocalMongoUrl(process.env.DB_URL)) {
  console.error("seedTemplateSchool: 이 컴퓨터의 MongoDB에서만 돌립니다.");
  process.exit(1);
}
const { Academy, Board, Registration, School, User } = await import("../src/models/index.js");
const { addConnection } = await import("../src/_database/mongodb/index.js");
await Academy.db.asPromise();
addConnection(await Academy.findOne({ academyId: "demo" }).select("+dbName"));

const school = await School("demo").findOne({ schoolId: "demo" });
const kids = await User("demo").find({ userId: { $in: ["student1", "student2"] } }).sort("userId");
for (const [index, kid] of kids.entries()) {
  const userId = `parent${index + 1}`;
  const parent =
    (await User("demo").findOne({ userId })) ||
    (await User("demo").create({
      userId,
      userName: ["이보호", "박보호"][index],
      password: "Parent1!",
      auth: "member",
      isParent: true,
      email: `${userId}@example.com`,
      academyId: "demo",
      academyName: "데모학원",
      schools: [{ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, schoolAuth: "member" }],
    }));
  const kidReg = await Registration("demo").findOne({ user: kid._id });
  const { season, year, term, period } = kidReg;
  await Registration("demo").updateOne(
    { season, user: parent._id },
    { $set: { season, year, term, period, school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, userId, userName: parent.userName, role: "parent", isActivated: true } },
    { upsert: true }
  );
  kidReg.parents = [{ user: parent._id, userId, userName: parent.userName }];
  await kidReg.save();
}
const teacher = await User("demo").findOne({ userId: "teacher1" });
const all = { manager: true, teacher: true, student: true, parent: true };
const board =
  (await Board("demo").findOne({ slug: "template-school" })) ||
  (await Board("demo").create({
    school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, scope: "school",
    name: "템플릿 시험", slug: "template-school", creator: teacher._id, creatorId: teacher.userId, creatorName: teacher.userName,
    isActive: true, boardMode: "alt", members: { groups: all, users: [] },
  }));
// 결재자는 보드의 작성 권한자 가운데에서만 고를 수 있다. 관리자(교감 자리)를 넣는다.
const admin = await User("demo").findOne({ userId: "admin1" });
await Board("demo").updateOne({ _id: board._id }, { $set: { writers: { groups: { manager: false, teacher: false, student: false, parent: false }, users: [{ user: admin._id, userId: admin.userId, userName: admin.userName }] } } });
console.log(JSON.stringify({ board: String(board._id), school: String(school._id) }));
await mongoose.disconnect();
process.exit(0);
