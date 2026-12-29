import { pastedSenderLine, pastedSenderName, loadPastedSenderNote } from "../lib/pastedSender.js";
import { studentEvaluationState } from "../lib/evaluationGaps.js";

const SEVEN = `홍길동03 학생이 이렇게 보냈어. 어떻게 할까?\n"선생님 생태계 보고서 사진을 다 못 찍어서 다음 주 월요일까지 내도 될까요?"`;

describe("붙여 넣은 글을 보낸 학생", () => {
  test("첫 줄의 학생·학부모 이름을 찾는다", () => {
    expect(pastedSenderName(SEVEN)).toBe("홍길동03");
    expect(pastedSenderName(`홍길동05 학부모님이 이렇게 물어보셨어. 어떻게 답할까?\n"체험학습 가도 되나요?"`)).toBe("홍길동05");
  });

  test("붙여 넣은 글이 없거나 이름이 아니면 찾지 않는다", () => {
    expect(pastedSenderName("홍길동03 학생 평가 비어 있어?")).toBe("");
    expect(pastedSenderName(`그 학생이 이렇게 보냈어\n"내도 될까요?"`)).toBe("");
  });

  test("그 학생이 듣는 수업마다 빈칸과 반 전체가 아직 안 쓴 항목을 나눈다", () => {
    const found = {
      detail: false,
      courses: [
        { classTitle: "2학년 과학", students: [{ name: "홍길동03", missing: ["수행평가", "세특"] }] },
        { classTitle: "창의융합 프로젝트", students: [{ name: "홍길동03" }] },
      ],
    };
    const states = studentEvaluationState("홍길동03", found, new Set(["2학년 과학 세특"]));
    expect(states).toEqual([
      "2학년 과학: 수행평가 비어 있음(반 전체가 아직 안 쓴 항목: 세특)",
      "창의융합 프로젝트: 평가 다 채워짐",
    ]);
    expect(pastedSenderLine("홍길동03", states)).toMatch(/평가 상태\(코드로 찾음\): 2학년 과학: 수행평가 비어 있음/);
    expect(pastedSenderLine("홍길동03", [])).toMatch(/찾지 못했습니다/);
  });

  test("시험용 불러오기로 턴 앞 한 줄을 만든다", async () => {
    const calls = [];
    const ctx = {
      academyId: "a",
      school: { _id: "s" },
      seasonId: "season",
      user: { _id: "u" },
      loadCourseEvaluations: async (input) => {
        calls.push(input.student || "");
        if (!input.student) {
          return { courses: [{ classTitle: "2학년 과학", enrolled: 16, items: [{ label: "세특", left: 16 }, { label: "수행평가", left: 3 }] }] };
        }
        return { detail: true, courses: [{ classTitle: "2학년 과학" }], students: [{ name: "홍길동03", missing: ["수행평가", "세특"] }] };
      },
    };
    const { note, step } = await loadPastedSenderNote(ctx, SEVEN);
    expect(step).toBe("학생 평가 상태 · 홍길동03: 2학년 과학: 수행평가 비어 있음(반 전체가 아직 안 쓴 항목: 세특)");
    expect(calls.sort()).toEqual(["", "홍길동03"]);
    expect(note).toMatch(/2학년 과학: 수행평가 비어 있음\(반 전체가 아직 안 쓴 항목: 세특\)/);
  });
});
