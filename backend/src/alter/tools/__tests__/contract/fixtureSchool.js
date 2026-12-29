/**
 * 계약 시험의 고정 학교(계획 1단계). 사람 다섯과 다른 학교 하나, 실제로 도구와 화면이 갈렸던 경우를 일부러 넣는다.
 * - 개설만 한 관리자: 관리자가 열고 김교사가 가르치는 수업(2026-12-11 하루 평가 2차 8번, tools/lib/courseRole.js)
 * - teachers가 빈 옛 수업: 개설자를 교사로 볼지 도구와 화면이 다르다(knownGaps.js)
 * - 다른 학교 수업과 지난 학기 수업: 어느 쪽에도 나오면 안 된다
 * - 강의실: 두 수업이 같은 강의실을 다른 요일에 쓰고, 학기 목록에 없는 강의실(임시교실)을 쓰는 수업이 있다
 * 메모리 DB에서만 쓴다(eval/mongo.js). 운영·시험 서버 DB에는 닿지 않는다.
 */
import mongoose from "mongoose";
import { Enrollment, Registration, Season, Syllabus, User } from "../../../../models/index.js";
import { EVAL_ACADEMY } from "../../../eval/mongo.js";

const oid = () => new mongoose.Types.ObjectId();

export const SCHOOL = { _id: oid(), schoolId: "CT1", schoolName: "계약학교" };
export const OTHER_SCHOOL = { _id: oid(), schoolId: "CT2", schoolName: "옆학교" };
export const SEASON_ID = oid();
export const PAST_SEASON_ID = oid();
/** 학기는 학교마다 따로다. 다른 학교 수업은 그 학교 학기에 둔다(화면 목록은 학기로만 거른다). */
export const OTHER_SEASON_ID = oid();

const membership = (school, schoolAuth = "member") => ({ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, schoolAuth });

/** 사람 다섯. 화면 라우트의 req.user와 도구 ctx.user에 같은 줄을 쓴다. userId는 영문·숫자만(utils/validate.js), 학생은 계정 등급이 아니라 등록 역할(student)로 정한다. */
export const PEOPLE = {
  academyAdmin: { _id: oid(), userId: "ctadmin", userName: "관리자", auth: "admin", schools: [membership(SCHOOL)] },
  schoolManager: { _id: oid(), userId: "ctmanager", userName: "학교관리", auth: "member", schools: [membership(SCHOOL, "manager")] },
  teacher: { _id: oid(), userId: "ctteacher", userName: "김교사", auth: "member", schools: [membership(SCHOOL)] },
  otherTeacher: { _id: oid(), userId: "ctother", userName: "이교사", auth: "member", schools: [membership(SCHOOL)] },
  student: { _id: oid(), userId: "ctstudent", userName: "박학생", auth: "member", schools: [membership(SCHOOL)] },
};

const ROLE = { academyAdmin: "teacher", schoolManager: "teacher", teacher: "teacher", otherTeacher: "teacher", student: "student" };

const ref = (p, confirmed = true) => ({ _id: p._id, userId: p.userId, userName: p.userName, confirmed });

/** 이 학기 강의실 목록(Season.classrooms). 공동수업이 쓰는 임시교실은 일부러 목록에 없다. */
export const CLASSROOMS = ["문학탐구실", "공동수업실", "관리자개설실", "옛수업실", "빈교실"];

const course = (title, { creator, teachers, school = SCHOOL, season = SEASON_ID, day = "월", start = "09:00", classroom = `${title}실` }) => ({
  season,
  school: school._id,
  schoolId: school.schoolId,
  user: creator._id,
  userId: creator.userId,
  userName: creator.userName,
  classTitle: title,
  classroom,
  time: [{ label: `${day}1`, day, start, end: "09:50" }],
  teachers,
});

/** 고정 학교를 만든다. 수업 이름이 비교 키라 이름은 모두 다르다. */
export const seedContractSchool = async () => {
  const { academyAdmin, schoolManager, teacher, otherTeacher, student } = PEOPLE;
  await User(EVAL_ACADEMY).create(Object.values(PEOPLE));
  await Season(EVAL_ACADEMY).create([
    { _id: SEASON_ID, school: SCHOOL._id, schoolId: SCHOOL.schoolId, schoolName: SCHOOL.schoolName, year: "2026학년도", term: "2", classrooms: CLASSROOMS },
    { _id: PAST_SEASON_ID, school: SCHOOL._id, schoolId: SCHOOL.schoolId, schoolName: SCHOOL.schoolName, year: "2026학년도", term: "1" },
    { _id: OTHER_SEASON_ID, school: OTHER_SCHOOL._id, schoolId: OTHER_SCHOOL.schoolId, schoolName: OTHER_SCHOOL.schoolName, year: "2026학년도", term: "2" },
  ]);
  await Registration(EVAL_ACADEMY).create(
    Object.entries(PEOPLE).map(([key, p]) => ({
      season: SEASON_ID,
      school: SCHOOL._id,
      schoolId: SCHOOL.schoolId,
      user: p._id,
      userId: p.userId,
      userName: p.userName,
      role: ROLE[key],
      isActivated: true,
    }))
  );
  const rows = await Syllabus(EVAL_ACADEMY).create([
    course("문학탐구", { creator: teacher, teachers: [ref(teacher)] }),
    course("공동수업", { creator: teacher, teachers: [ref(teacher, false), ref(otherTeacher)], day: "화", classroom: "임시교실" }),
    course("과학실험", { creator: otherTeacher, teachers: [ref(otherTeacher)], day: "수", classroom: "문학탐구실" }),
    course("관리자개설", { creator: academyAdmin, teachers: [ref(teacher)], day: "목" }),
    course("지난학기", { creator: teacher, teachers: [ref(teacher)], season: PAST_SEASON_ID }),
    course("옆학교수업", { creator: teacher, teachers: [ref(teacher)], school: OTHER_SCHOOL, season: OTHER_SEASON_ID }),
  ]);
  // 지금 스키마는 빈 teachers를 거절한다. 옛 데이터는 그대로 남아 있으므로 검증을 거치지 않고 넣는다.
  const legacy = { _id: oid(), ...course("옛수업", { creator: teacher, teachers: [], day: "금" }) };
  await Syllabus(EVAL_ACADEMY).collection.insertOne(legacy);
  // 수강은 모델로 넣는다. 평가 암호화 플러그인이 저장할 때 서명(_ac)을 붙이는데, 실제 수강 기록은 모두 이 길로 만들어진다.
  // 전에는 검증 없이 넣어 서명이 없었고, 평가를 읽는 화면·도구가 「Authentication code missing」으로 500을 냈다.
  await Enrollment(EVAL_ACADEMY).create({
    syllabus: rows[0]._id,
    season: SEASON_ID,
    school: SCHOOL._id,
    schoolId: SCHOOL.schoolId,
    classTitle: rows[0].classTitle,
    student: student._id,
    studentId: student.userId,
    studentName: student.userName,
  });
  return { courses: Object.fromEntries([...rows, legacy].map((row) => [row.classTitle, row])) };
};

/** 도구에 넘기는 ctx. 화면과 같은 사람·학교·학기. */
export const toolCtx = (key, extra = {}) => ({
  academyId: EVAL_ACADEMY,
  user: PEOPLE[key],
  academy: { aiEnabled: true },
  school: SCHOOL,
  season: { _id: SEASON_ID },
  seasonId: String(SEASON_ID),
  registration: { role: ROLE[key] },
  ...extra,
});
