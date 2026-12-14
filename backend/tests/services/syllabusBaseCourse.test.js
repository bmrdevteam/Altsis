import { baseCourseDraft, baseCourseMention, pickBaseCourse } from "../../src/services/syllabusBaseCourse.js";

describe("#907 기준 수업(「X처럼」) 고르기", () => {
  const rows = [
    { classTitle: "프로젝트", season: "s1" },
    { classTitle: "창의융합 프로젝트", season: "s0" },
    { classTitle: "창의융합 프로젝트", season: "s1" },
    { classTitle: "AI 탐구", season: "s1" },
  ];

  test("「X처럼」 앞 글에서 가장 길게 맞는 수업명을 고르고, 같은 이름이면 이번 학기를 고른다", () => {
    const mention = baseCourseMention("창의융합 프로젝트처럼 '[그록 시험] AI 탐구' 수업 개설 초안 만들어줘");
    expect(mention).toMatchObject({ lastWord: "프로젝트" });
    expect(pickBaseCourse(rows, mention, "s1")).toBe(rows[2]);
  });

  test("따옴표로 준 기준 수업은 그 이름과 같은 것만", () => {
    const mention = baseCourseMention("'AI 탐구'와 비슷하게 새 수업 초안 써 줘");
    expect(mention).toMatchObject({ quoted: "AI 탐구" });
    expect(pickBaseCourse(rows, mention, "s1")).toBe(rows[3]);
  });

  test("기준 수업을 대지 않거나 맞는 수업이 없으면 null", () => {
    expect(baseCourseMention("기후 토론 수업 초안 써 줘")).toBeNull();
    expect(pickBaseCourse(rows, baseCourseMention("생태 탐사처럼 초안 써 줘"), "s1")).toBeNull();
  });

  test("교과·정원과 고르는 칸은 값으로, 글 칸은 참고 글로만 넘긴다", () => {
    const formSyllabus = {
      data: [
        {
          type: "table",
          data: {
            table: [
              [{ type: "input", id: "bg", name: "개설배경" }],
              [{ type: "select", id: "lv", name: "수준", options: [{ value: "1", text: "기초" }, { value: "2", text: "심화" }] }],
            ],
          },
        },
      ],
    };
    const base = { classTitle: "창의융합 프로젝트", subject: ["융합"], limit: 0, info: { bg: "지역 문제를 푼다", lv: "2" } };
    const out = baseCourseDraft({ base, formSyllabus, items: [] });
    expect(out.items).toEqual([{ field: "교과", value: "융합" }, { field: "수준", value: "심화" }]);
    expect(out.reference).toContain("기준 수업 「창의융합 프로젝트」");
    expect(out.reference).toContain("- 개설배경: 지역 문제를 푼다");
    expect(baseCourseDraft({ base, formSyllabus, items: [{ field: "수준", value: "기초" }] }).items).toEqual([{ field: "교과", value: "융합" }]);
  });
});
