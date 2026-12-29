import { readFileSync } from "fs";
import { join } from "path";
import { seasonFileOf } from "./seasonFile";

const person = { user: "u1", userId: "student01", userName: "김하늘" };
const season = {
  _id: "s1",
  schoolName: "달빛고등학교",
  year: "2027",
  term: "1학기",
  period: { start: "2027-03-02", end: "2027-07-16" },
  minCredit: 10,
  maxCredit: 20,
  classrooms: ["101호"],
  subjects: { label: ["교과"], data: [["국어"]] },
  registrations: [{ ...person, parents: [person] }],
  permissionSyllabusV2: { teacher: true, student: false, exceptions: [{ ...person, isAllowed: true }] },
  permissionEnrollmentV2: { teacher: true, student: true, exceptions: [] },
  permissionEvaluationV2: { teacher: true, student: false, exceptions: [] },
  formTimetable: { _id: "f1", type: "timetable", title: "시간표", data: [{ type: "table" }], userId: "teacher01", userName: "박교사" },
  formSyllabus: { _id: "f2", type: "syllabus", title: "계획서", data: [], userId: "teacher01", userName: "박교사" },
  formEvaluation: [{ label: "성취도" }],
  aiSettings: { enabled: true, permission: { teacher: true, student: false }, guidelines: "지침", references: [{ fileKey: "academy/secret.pdf" }] },
};

test("사람의 이름과 아이디, 학부모 연결, 파일 자리가 나가지 않는다", () => {
  const text = JSON.stringify(seasonFileOf(season));
  for (const hidden of ["김하늘", "student01", "박교사", "teacher01", "registrations", "exceptions", "parents", "fileKey"]) expect(text).not.toContain(hidden);
});

test("올릴 때 읽는 칸은 모두 담는다", () => {
  const source = readFileSync(join(__dirname, "../../../backend/src/controllers/seasons.js"), "utf8");
  const read = Array.from(source.matchAll(/sourceData\.(\w+)/g), ([, name]) => name);
  const file = seasonFileOf(season);
  expect(read.length).toBeGreaterThan(8);
  read.forEach((name) => expect(file).toHaveProperty(name));
});
