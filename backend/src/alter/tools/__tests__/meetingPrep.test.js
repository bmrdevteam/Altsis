import { meetingStudentNote } from "../lib/meetingPrep.js";

const scope = { academyId: "a1", schoolId: "s1", seasonId: "season1", user: { _id: "u1" } };
const noEvals = async () => ({ detail: false, courses: [] });

describe("상담 전 준비: 하루 정리가 찾아 본 사실만 말한다", () => {
  test("내 수업 학생이면 평가 빈칸을 말하고 학교 기록은 읽지 않는다", async () => {
    let recordsRead = false;
    const note = await meetingStudentNote(scope, {
      name: "홍길동03",
      loadEvals: async () => ({ courses: [{ classTitle: "2학년 과학", students: [{ name: "홍길동03", missing: ["수행평가"] }] }] }),
      loadRecords: async () => { recordsRead = true; return {}; },
    });
    expect(note).toBe("홍길동03 학생 평가 빈칸: 2학년 과학 수행평가");
    expect(recordsRead).toBe(false);
  });

  test("학기 명부에 없으면 미리 볼 기록이 없다고 말한다(기록을 볼 수 있다고 약속하지 않음)", async () => {
    const note = await meetingStudentNote(scope, { name: "시험학생API", loadEvals: noEvals, loadRecords: async () => ({ matches: [] }) });
    expect(note).toBe("시험학생API 학생은 이번 학기 이 학교 명부에 없음(미리 볼 학생 기록 없음)");
  });

  test("내 수업 학생은 아니지만 학교에 있으면 볼 수 있는 기록 항목 수를 말한다", async () => {
    const note = await meetingStudentNote(scope, {
      name: "김민수",
      loadEvals: noEvals,
      loadRecords: async () => ({ student: { name: "김민수" }, readableItems: 3, items: [] }),
    });
    expect(note).toBe("김민수 학생은 내 수업 학생이 아님(학교 기록 볼 수 있는 항목 3개)");
  });

  test("이름이 같은 학생이 여럿이면 누구인지 정해야 한다고 말한다", async () => {
    const note = await meetingStudentNote(scope, {
      name: "김민",
      loadEvals: noEvals,
      loadRecords: async () => ({ matches: [{ name: "김민수" }, { name: "김민지" }] }),
    });
    expect(note).toMatch(/^김민\(으\)로 찾은 학생 2명/);
  });

  test("이름이 없거나 학기가 없거나 읽기가 실패하면 빈 줄", async () => {
    expect(await meetingStudentNote(scope, { name: "", loadEvals: noEvals })).toBe("");
    expect(await meetingStudentNote({ ...scope, seasonId: "" }, { name: "홍길동", loadEvals: noEvals })).toBe("");
    const failed = async () => { throw new Error("db"); };
    expect(await meetingStudentNote(scope, { name: "홍길동", loadEvals: failed, loadRecords: failed })).toBe("");
  });
});
