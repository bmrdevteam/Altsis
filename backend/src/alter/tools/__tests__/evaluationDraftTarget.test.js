/**
 * 평가 화면 밖에서 수업 평가 초안의 수업·항목 고르기(2026-12-11 하루 평가: 세특 초안이 화면 없다며 거절됨).
 */
import {
  matchCourse,
  namedEarlier,
  fullyWritten,
  pickTargetLabels,
  resolveEvaluationDraftContext,
  wantsRewrite, pickCourseInReach } from "../lib/evaluationDraftTarget.js";
import { isCourseEvaluationDraft } from "../../routing/rules/intent.js";

const courses = [
  { _id: "a", classTitle: "과학" },
  { _id: "b", classTitle: "2학년 과학" },
  { _id: "c", classTitle: "1학년 과학" },
  { _id: "d", classTitle: "국어" },
];

describe("수업 고르기", () => {
  test("더 구체적인 이름을 고름", () => {
    expect(matchCourse(courses, "2학년 과학 세특 비어 있는 학생 초안 만들어 줘").course._id).toBe("b");
  });
  test("낱말 순서가 달라도", () => {
    expect(matchCourse([{ _id: "x", classTitle: "과학(2학년)" }, { _id: "y", classTitle: "국어" }], "2학년 과학 세특").course._id).toBe("x");
  });
  test("모호하면 후보를 돌려줌", () => {
    expect(matchCourse([{ _id: "1", classTitle: "과학 A" }, { _id: "2", classTitle: "과학 B" }], "과학 세특 초안").ambiguous).toHaveLength(2);
  });
  test("수업이 하나뿐이면 그 수업", () => {
    expect(matchCourse([{ _id: "only", classTitle: "음악" }], "세특 초안 만들어 줘").course._id).toBe("only");
  });
  test("모델이 넘긴 이름이 우선", () => {
    expect(matchCourse(courses, "세특 초안", "1학년 과학").course._id).toBe("c");
    expect(matchCourse(courses, "세특 초안", "체육").none).toBe(true);
  });
});

describe("항목 고르기", () => {
  const labels = ["수행평가", "세부 능력 및 특기 사항", "멘토평가", "평가의견"];
  test("세특 줄임말", () => {
    expect(pickTargetLabels(labels, "2학년 과학 세특 비어 있는 학생 초안 만들어 줘")).toEqual(["세부 능력 및 특기 사항"]);
  });
  test("항목 이름 그대로·앞부분", () => {
    expect(pickTargetLabels(labels, "수행평가가 빈 학생 초안")).toEqual(["수행평가"]);
    expect(pickTargetLabels(labels, "멘토 평가 초안 써 줘")).toEqual(["멘토평가"]);
  });
  test("평가 초안이라고만 하면 비워 둠(교사 항목 전체)", () => {
    expect(pickTargetLabels(labels, "과학 평가 초안 만들어 줘")).toEqual([]);
  });
  test("다시 쓰기", () => {
    expect(wantsRewrite("세특 다시 써 줘")).toBe(true);
    expect(wantsRewrite("세특 초안 만들어 줘")).toBe(false);
  });
});

describe("수업 평가 초안 요청", () => {
  test("세특·평가 초안", () => {
    expect(isCourseEvaluationDraft("2학년 과학 세특 비어 있는 학생 초안 만들어 줘")).toBe(true);
    expect(isCourseEvaluationDraft("멘토평가 써 줘")).toBe(true);
    expect(isCourseEvaluationDraft("홍길동 채점 초안")).toBe(false);
    expect(isCourseEvaluationDraft("세특 몇 명 비었어?")).toBe(false);
  });
});

describe("평가 초안 문맥 단계", () => {
  const base = {
    academyId: "eval",
    seasonId: "season-1",
    school: { _id: "school-1" },
    user: { _id: "teacher-1" },
    userMessage: "2학년 과학 세부 능력 및 특기 사항 비어 있는 학생 초안 만들어 줘",
  };

  test("평가 탭이 열려 있으면 화면 문맥을 그대로 쓴다", async () => {
    let called = 0;
    const out = await resolveEvaluationDraftContext(
      { ctx: { ...base, pageContext: { pageType: "evaluation", csv: "a" } }, request: "세특 초안" },
      async () => {
        called += 1;
        return {};
      }
    );
    expect(out).toBeNull();
    expect(called).toBe(0);
  });

  test("사용자 말과 모델 요청을 합쳐 수업을 찾고, 수업 이름 힌트를 넘긴다", async () => {
    let args = null;
    const out = await resolveEvaluationDraftContext(
      { ctx: base, request: "세특 초안", hints: { course: "2학년 과학" } },
      async (given) => {
        args = given;
        return { pageContext: { pageType: "evaluation", syllabusId: "s1", classTitle: "2학년 과학", csv: "x" } };
      }
    );
    expect(args.text).toBe(`${base.userMessage} 세특 초안`);
    expect(args.course).toBe("2학년 과학");
    expect(args.seasonId).toBe("season-1");
    expect(out.ctx.pageContext.syllabusId).toBe("s1");
    expect(out.note).toBe(" 수업은 「2학년 과학」으로 골랐습니다.");
  });

  test("규칙 분기처럼 요청이 사용자 말과 같으면 한 번만 넘긴다", async () => {
    let text = "";
    await resolveEvaluationDraftContext({ ctx: base, request: base.userMessage }, async (given) => {
      text = given.text;
      return { pageContext: { classTitle: "과학" } };
    });
    expect(text).toBe(base.userMessage);
  });

  test("수업을 못 찾으면 멈추고 그 이유를 돌려준다", async () => {
    const out = await resolveEvaluationDraftContext({ ctx: base, request: "" }, async () => ({
      summary: "이름이 맞는 수업이 여럿입니다: 과학 A, 과학 B. 어느 수업인지 물어보세요.",
    }));
    expect(out.stop).toContain("여럿");
  });
});

describe("학교 관리자가 쓸 수업(#708)", () => {
  const mine = [{ _id: "a", classTitle: "환경과 생태" }];
  const school = [...mine, { _id: "b", classTitle: "1학년 과학" }, { _id: "c", classTitle: "2학년 과학" }];
  const loadSchool = async () => school;
  const text = "2학년 과학 세특 비어 있는 학생 초안 만들어 줘";

  test("내 수업에 없는 이름은 학교 전체에서 찾고, 내 수업 하나로 넘겨짚지 않는다", async () => {
    expect((await pickCourseInReach({ own: [], loadSchool, text })).course._id).toBe("c");
    expect((await pickCourseInReach({ own: mine, loadSchool, text })).course._id).toBe("c");
    expect((await pickCourseInReach({ own: mine, loadSchool, explicit: "2학년 과학" })).course._id).toBe("c");
  });
  test("내 수업 이름을 말했거나 수업을 말하지 않았으면 내 수업이다", async () => {
    expect((await pickCourseInReach({ own: mine, loadSchool, text: "환경과 생태 세특 초안" })).course._id).toBe("a");
    expect((await pickCourseInReach({ own: mine, loadSchool, text: "세특 초안 만들어 줘" })).course._id).toBe("a");
    expect((await pickCourseInReach({ own: [], loadSchool, text: "과학 세특 초안" })).ambiguous).toHaveLength(2);
  });
  test("관리자가 아니면 학교 전체를 보지 않는다", async () => {
    expect(await pickCourseInReach({ own: [], text })).toEqual({ none: true });
  });
});

test("양식에 없는 항목 이름이면 빈 칸이 있는데 다 썼다고 하지 않는다", () => {
  const labels = ["수행평가", "세부 능력 및 특기 사항"];
  const rows = [{ evaluation: { 수행평가: "90", "세부 능력 및 특기 사항": "" } }, { evaluation: { 수행평가: "80", "세부 능력 및 특기 사항": "탐구함" } }];
  expect(fullyWritten(rows, [], labels)).toEqual([]);
  expect(fullyWritten(rows, ["수행평가"], labels)).toEqual(["수행평가"]);
  expect(fullyWritten([rows[1]], [], labels)).toEqual(labels);
});

describe("앞에서 말한 수업 이어받기", () => {
  const both = { ambiguous: [{ _id: "b", classTitle: "1학년 과학" }, { _id: "c", classTitle: "2학년 과학" }] };
  test("가장 가까운 말에서 이름을 말한 수업을 고른다", () => {
    expect(namedEarlier(both, ["1학년 과학 어때?", "2학년 과학 빈 학생 알려 줘"]).course._id).toBe("c");
  });
  test("말한 적이 없거나 둘을 함께 말했으면 그대로 묻는다", () => {
    expect(namedEarlier(both, ["안녕"])).toBe(both);
    expect(namedEarlier(both, ["1학년 과학이랑 2학년 과학 비교해 줘"])).toBe(both);
    expect(namedEarlier({ none: true }, ["2학년 과학"])).toEqual({ none: true });
  });
});
