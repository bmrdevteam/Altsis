/**
 * 계약 시험의 학생 명부와 평가(넓히기 2). fixtureSchool.js의 학교 위에 학생과 수강·평가를 더한다.
 * - 김교사가 담임(최학생)·부담임(정학생)인 학생, 이교사 반 학생(박학생), 담임이 없는 학생(한학생)
 * - 이 학기 등록이 없는 수강생(강학생): 이름·학년을 수강 기록에서 읽는다
 * - 다른 학교 학생(윤학생): 김교사가 그 학교 학기에서 담임이고 그 학교 수업을 듣지만, 어느 쪽에도 나오면 안 된다
 * - 지난 학기 수업의 수강(최학생 지난학기): 어느 쪽에도 나오면 안 된다
 * - teachers가 빈 옛수업의 수강생(한학생): 도구만 김교사의 학생으로 본다(knownGaps.js)
 * - 평가 값: 공백만 있는 글, 빈 배열, 숫자 0, 교사에게 숨긴 항목(관리자메모)
 * 평가는 암호화 필드라 모델로 저장한다(env.js의 ENCKEY). 메모리 DB에서만 쓴다.
 */
import mongoose from "mongoose";
import { Enrollment, Registration, Season, User } from "../../../../models/index.js";
import { EVAL_ACADEMY } from "../../../eval/mongo.js";
import { OTHER_SCHOOL, OTHER_SEASON_ID, PEOPLE, SCHOOL, SEASON_ID, seedContractSchool } from "./fixtureSchool.js";

const oid = () => new mongoose.Types.ObjectId();

const auth = (teacherEdit, studentEdit, teacherView, studentView) => ({
  edit: { teacher: teacherEdit, student: studentEdit },
  view: { teacher: teacherView, student: studentView },
});

/** 이 학기 평가 양식. 관리자메모는 교사에게 보이지 않는다. */
export const FORM_EVALUATION = [
  { label: "수행평가", type: "input", authOption: "editByTeacher", auth: auth(true, false, true, true) },
  { label: "점수", type: "input-number", authOption: "editByTeacher", auth: auth(true, false, true, false) },
  { label: "자기평가", type: "input", authOption: "editByStudent", auth: auth(false, true, true, true) },
  { label: "관리자메모", type: "input", authOption: "editByTeacher", auth: auth(false, false, false, false) },
];

const member = (school) => ({ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, schoolAuth: "member" });

/** 학생 계정. 페르소나(PEOPLE)가 아니라 명부에만 나온다. */
export const STUDENTS = {
  choi: { _id: oid(), userId: "ctchoi", userName: "최학생", auth: "member", schools: [member(SCHOOL)] },
  jung: { _id: oid(), userId: "ctjung", userName: "정학생", auth: "member", schools: [member(SCHOOL)] },
  han: { _id: oid(), userId: "cthan", userName: "한학생", auth: "member", schools: [member(SCHOOL)] },
  kang: { _id: oid(), userId: "ctkang", userName: "강학생", auth: "member", schools: [member(SCHOOL)] },
  yoon: { _id: oid(), userId: "ctyoon", userName: "윤학생", auth: "member", schools: [member(OTHER_SCHOOL)] },
};

const homeroom = (field, p) => (p ? { [field]: p._id, [`${field}Id`]: p.userId, [`${field}Name`]: p.userName } : {});

const registration = (student, { school = SCHOOL, season = SEASON_ID, grade, group, teacher, subTeacher } = {}) => ({
  season,
  school: school._id,
  schoolId: school.schoolId,
  user: student._id,
  userId: student.userId,
  userName: student.userName,
  role: "student",
  grade,
  group,
  ...homeroom("teacher", teacher),
  ...homeroom("subTeacher", subTeacher),
  isActivated: true,
});

/**
 * 학교·수업(seedContractSchool)에 명부와 평가를 더한다.
 * @returns {Promise<{ courses: Record<string, object> }>}
 */
export const seedContractRoster = async () => {
  const { courses } = await seedContractSchool();
  const { teacher, otherTeacher, student } = PEOPLE;
  const { choi, jung, han, kang, yoon } = STUDENTS;
  await User(EVAL_ACADEMY).create(Object.values(STUDENTS));
  await Season(EVAL_ACADEMY).updateOne({ _id: SEASON_ID }, { $set: { formEvaluation: FORM_EVALUATION } });
  // 박학생(페르소나)의 등록은 fixtureSchool이 만들었다. 학년·반과 담임(이교사)만 채운다.
  await Registration(EVAL_ACADEMY).updateOne(
    { season: SEASON_ID, user: student._id },
    { $set: { grade: "1", group: "1반", ...homeroom("teacher", otherTeacher) } }
  );
  await Registration(EVAL_ACADEMY).create([
    registration(choi, { grade: "1", group: "1반", teacher }),
    registration(jung, { grade: "2", group: "2반", teacher: otherTeacher, subTeacher: teacher }),
    registration(han, { grade: "2", group: "3반" }),
    // 강학생은 이 학기 등록이 없다.
    registration(yoon, { school: OTHER_SCHOOL, season: OTHER_SEASON_ID, grade: "1", group: "1반", teacher }),
  ]);

  const enroll = (title, person, evaluation, grade) => {
    const syllabus = courses[title];
    return {
      syllabus: syllabus._id,
      season: syllabus.season,
      school: syllabus.school,
      schoolId: syllabus.schoolId,
      classTitle: syllabus.classTitle,
      student: person._id,
      studentId: person.userId,
      studentName: person.userName,
      ...(grade ? { studentGrade: grade } : {}),
      ...(evaluation ? { evaluation } : {}),
    };
  };
  // 박학생의 문학탐구 수강은 fixtureSchool이 평가 없이 넣었다.
  await Enrollment(EVAL_ACADEMY).create([
    enroll("문학탐구", choi, { 수행평가: "토론을 이끌었다", 점수: 90, 자기평가: "   " }, "1"),
    enroll("관리자개설", choi, { 수행평가: "", 관리자메모: "비공개" }, "1"),
    enroll("지난학기", choi, { 수행평가: "지난 학기 기록" }, "1"),
    enroll("공동수업", jung, { 자기평가: "열심히 했다", 관리자메모: "비공개" }, "2"),
    enroll("과학실험", jung, { 수행평가: ["실험 보고서"], 점수: 0 }, "2"),
    enroll("공동수업", han, { 점수: 0 }, "2"),
    enroll("옛수업", han, { 수행평가: "옛 기록" }, "2"),
    enroll("과학실험", kang, { 수행평가: [] }, "3"),
    enroll("옆학교수업", yoon, { 수행평가: "옆학교 기록" }, "1"),
  ]);
  return { courses };
};
