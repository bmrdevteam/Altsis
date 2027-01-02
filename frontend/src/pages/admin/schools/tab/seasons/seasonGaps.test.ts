import { activateQuestion, openPermissions, seasonGaps } from "./seasonGaps";

const closed = { teacher: false, student: false, exceptions: [] };
const season = (over: object = {}): any => ({
  year: "2027학년도",
  term: "1학기",
  period: { start: "2027-03-01", end: "2027-08-20" },
  classrooms: ["101"],
  subjects: { label: ["교과"], data: [["국어"]] },
  formTimetable: { title: "시간표", data: [] },
  formSyllabus: { title: "계획서" },
  formEvaluation: [{ label: "성취도" }],
  permissionSyllabusV2: closed,
  permissionEnrollmentV2: closed,
  permissionEvaluationV2: closed,
  isActivatedFirst: false,
  registrations: [
    { role: "teacher", user: "t1" },
    { role: "student", user: "s1", grade: "10", teacher: "t1" },
  ],
  ...over,
});

describe("활성화하기 전에 볼 것", () => {
  test("다 채웠으면 비어 있다고 하지 않는다", () => {
    expect(seasonGaps(season())).toEqual([]);
    expect(activateQuestion(season())).not.toContain("비어 있는 것");
  });

  test("빈 탭과 학년·담임이 없는 학생을 함께 알린다", () => {
    const text = activateQuestion(
      season({
        period: undefined,
        classrooms: [""],
        subjects: { label: [], data: [] },
        formSyllabus: undefined,
        registrations: [
          { role: "teacher", user: "t1" },
          { role: "student", user: "s1", grade: " " },
          { role: "student", user: "s2", grade: "10", teacher: "t1" },
        ],
      })
    );
    expect(text).toContain("비어 있는 것: 학기 기간, 교과목, 강의실, 강의계획서, 학년 없는 학생 1명, 담임 없는 학생 1명");
  });

  test("지난 학기에서 따라온 열린 권한을 알린다", () => {
    const copied = season({ permissionEvaluationV2: { ...closed, teacher: true } });
    expect(openPermissions(copied)).toEqual(["평가 권한"]);
    expect(activateQuestion(copied)).toContain("이미 열려 있음: 평가 권한");
  });

  test("한 번 열었던 학기는 짧게 묻는다", () => {
    expect(activateQuestion(season({ isActivatedFirst: true, classrooms: [] }))).toBe("정말 활성화하시겠습니까?");
  });
});
