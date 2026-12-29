/**
 * 계약 시험의 학생 기록(계획 5묶음: 학생 기록 읽기). 명단 학교(fixtureRoster.js) 위에 학교 기록 양식과 학생 기록을 둔다.
 * 기록 양식 항목마다 볼 권한을 다르게 두어 도구와 화면이 갈릴 만한 경우를 일부러 넣는다.
 * - 상담 기록: 담임·부담임만(viewAndEditMyStudents). 최학생 담임 김교사, 정학생 담임 이교사·부담임 김교사, 박학생 담임 이교사, 한학생 담임 없음.
 * - 활동 기록: 이번 학기 교사 모두(viewAndEditStudents). 최학생은 열두 줄이라 도구가 최근 열 줄만 보여 준다(전체 수는 같아야 함).
 * - 관리 메모: 학교 관리자만(authManager).
 * - 자기소개: 학생 본인만(authStudent view, 교사 권한 없음).
 * - 보호자 연락처: 교사 모두 볼 수 있지만 항목 이름이 개인정보라 도구는 항목째 뺀다.
 * 학생 기록(Archive)은 암호화 모델이라 모델로 만든다(바로 넣으면 서명이 없어 화면이 읽지 못한다).
 * 메모리 DB에서만 쓴다(eval/mongo.js).
 */
import { Archive, School } from "../../../../models/index.js";
import { EVAL_ACADEMY } from "../../../eval/mongo.js";
import { PEOPLE, SCHOOL } from "./fixtureSchool.js";
import { STUDENTS, seedContractRoster } from "./fixtureRoster.js";

/** 비교하는 기록 항목 이름. 이름이 비교 키라 모두 다르다. */
export const ITEMS = {
  counsel: "상담 기록",
  activity: "활동 기록",
  managerMemo: "관리 메모",
  intro: "자기소개",
  guardian: "보호자 연락처",
};

const item = (label, dataType, fields, auth) => ({
  label,
  dataType,
  fields: fields.map((name) => ({ label: name, type: "input" })),
  authTeacher: "undefined",
  authStudent: "undefined",
  authManager: "undefined",
  ...auth,
});

const FORM_ARCHIVE = [
  item(ITEMS.counsel, "array", ["날짜", "내용"], { authTeacher: "viewAndEditMyStudents" }),
  item(ITEMS.activity, "array", ["활동", "소감"], { authTeacher: "viewAndEditStudents" }),
  item(ITEMS.managerMemo, "object", ["메모"], { authManager: "viewAndEdit" }),
  item(ITEMS.intro, "object", ["소개"], { authStudent: "view" }),
  item(ITEMS.guardian, "object", ["보호자 전화"], { authTeacher: "viewAndEditStudents" }),
];

const rows = (count, make) => Array.from({ length: count }, (_, index) => make(index + 1));

const archive = (person, data) => ({
  user: person._id,
  userId: person.userId,
  userName: person.userName,
  school: SCHOOL._id,
  schoolId: SCHOOL.schoolId,
  schoolName: SCHOOL.schoolName,
  data,
});

/** 명단 학교 + 학교 기록 양식 + 학생 기록. */
export const seedContractRecords = async () => {
  const roster = await seedContractRoster();
  const { student } = PEOPLE;
  const { choi, jung, han } = STUDENTS;

  await School(EVAL_ACADEMY).create({ _id: SCHOOL._id, schoolId: SCHOOL.schoolId, schoolName: SCHOOL.schoolName, formArchive: FORM_ARCHIVE });

  await Archive(EVAL_ACADEMY).create([
    archive(choi, {
      [ITEMS.counsel]: rows(2, (n) => ({ 날짜: `2026-12-0${n}`, 내용: `최학생 상담 ${n}` })),
      [ITEMS.activity]: rows(12, (n) => ({ 활동: `봉사 ${n}`, 소감: n === 12 ? "긴 소감 ".repeat(40) : `소감 ${n}` })),
      [ITEMS.managerMemo]: { 메모: "장학 대상 검토" },
      [ITEMS.intro]: { 소개: "책을 좋아합니다" },
      [ITEMS.guardian]: { "보호자 전화": "010-0000-0000" },
    }),
    archive(jung, {
      [ITEMS.counsel]: rows(1, (n) => ({ 날짜: "2026-12-05", 내용: `정학생 상담 ${n}` })),
      [ITEMS.activity]: rows(3, (n) => ({ 활동: `실험 ${n}`, 소감: `소감 ${n}` })),
    }),
    archive(han, { [ITEMS.activity]: rows(1, () => ({ 활동: "독서", 소감: "좋았다" })) }),
    archive(student, { [ITEMS.counsel]: rows(1, () => ({ 날짜: "2026-12-06", 내용: "박학생 상담" })) }),
  ]);
  return roster;
};
