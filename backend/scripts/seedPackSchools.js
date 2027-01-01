/**
 * 양식 세트를 시험하는 학교. demo 학원 안에 세트마다 학교 하나(학기는 세트가 쓰는 학기 이름, 학생 한 명, 과목 셋)를 만든다.
 *   node scripts/seedPackSchools.js make   학교·학기·수강을 만든다(세트는 아직 없다)
 *   node scripts/seedPackSchools.js fill   세트를 적용한 뒤, 기록 양식과 평가 항목의 모든 칸에 값을 넣는다
 * 이 컴퓨터의 DB에만 쓴다. 쓰는 법: e2e/template-school/README.md
 */
import { isLocalMongoUrl } from "./lib/demoSeedPlan.js";
import { PACK_SCHOOLS } from "./lib/packSchools.js";
import { sampleCourse, sampleRecord } from "./lib/packSamples.js";

if (!isLocalMongoUrl(process.env.DB_URL)) {
  console.error("seedPackSchools: 이 컴퓨터의 MongoDB에서만 돌립니다.");
  process.exit(1);
}
const { Academy, Archive, Enrollment, Registration, School, Season, Syllabus, User } = await import("../src/models/index.js");
const { addConnection } = await import("../src/_database/mongodb/index.js");
await Academy.db.asPromise();
addConnection(await Academy.findOne({ academyId: "demo" }).select("+dbName"));
const DB = "demo";
const teacher = await User(DB).findOne({ userId: "teacher1" });
const kid = await User(DB).findOne({ userId: "student1" });
const admin = await User(DB).findOne({ userId: "admin1" });
const who = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

const make = async ({ schoolId, name, terms, heads, courses, grade, years = 1, yearOf = (year) => `${year}학년도` }) => {
  const school = await School(DB).create({ schoolId, schoolName: name });
  const place = { school: school._id, schoolId, schoolName: name };
  for (const user of [teacher, kid, admin]) await User(DB).updateOne({ _id: user._id }, { $push: { schools: { ...place, schoolAuth: "member" } } });
  // 첫 학기가 가장 늦은 해다: 문서는 첫 학기의 학생으로 본다.
  const seasons = Array.from({ length: years }, (_, back) => terms.map((term) => ({ term, year: yearOf(2026 - back), studentGrade: String(Number(grade) - back) }))).flat();
  for (const [index, { term, year, studentGrade }] of seasons.entries()) {
    const span = { period: { start: `${parseInt(year)}-03-02`, end: "2027-12-20" }, isActivated: true };
    const season = await Season(DB).create({ ...place, year, term, ...span, subjects: { label: heads, data: courses } });
    const base = { ...place, season: season._id, year: season.year, term, ...span };
    for (const user of [teacher, admin]) await Registration(DB).create({ ...base, ...who(user), role: "teacher" });
    await Registration(DB).create({ ...base, ...who(kid), role: "student", grade: studentGrade, group: "1", teacher: teacher._id, teacherId: teacher.userId, teacherName: teacher.userName });
    for (const subject of courses) {
      const teachers = [{ _id: teacher._id, userId: teacher.userId, userName: teacher.userName, confirmed: true }];
      const course = await Syllabus(DB).create({ ...place, season: season._id, year: season.year, term, ...who(teacher), classTitle: subject.at(-1), subject, point: 3, teachers });
      const line = { ...place, syllabus: course._id, season: season._id, year: season.year, term, ...who(teacher), classTitle: course.classTitle, subject, point: 3, teachers };
      await new (Enrollment(DB))({ ...line, student: kid._id, studentId: kid.userId, studentName: kid.userName, studentGrade, evaluation: {} }).save();
    }
    if (index === 0) console.log(`${schoolId} ${seasons.length}학기`);
  }
};

const fill = async ({ schoolId, grade, heads }) => {
  const school = await School(DB).findOne({ schoolId }).lean();
  const data = Object.fromEntries(school.formArchive.map((form) => [form.label, sampleRecord(form, { grade })]));
  await Archive(DB).deleteOne({ school: school._id, user: kid._id });
  await new (Archive(DB))({ ...who(kid), school: school._id, schoolId, schoolName: school.schoolName, data }).save();
  for (const season of await Season(DB).find({ school: school._id }).lean())
    for (const [at, line] of (await Enrollment(DB).find({ season: season._id })).entries()) {
      line.evaluation = Object.fromEntries((season.formEvaluation || []).map((item) => [item.label, sampleCourse(item, { at: at + season.term.length, subject: line.subject, heads })]));
      line.markModified("evaluation");
      await line.save();
    }
};

for (const one of PACK_SCHOOLS) await (process.argv[2] === "fill" ? fill(one) : make(one));
process.exit(0);
