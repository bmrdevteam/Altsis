import { guideQueryForSchool, schoolVocabulary, withoutSchoolWords } from "../lib/schoolVocabulary.js";
import { searchWords } from "../../core/searchTerms.js";
import tool from "../defs/searchProductGuide.tool.js";

const season = {
  formEvaluation: [{ label: "수행평가" }, { label: "세부 능력 및 특기 사항" }],
  subjects: { label: ["교과", "과목"], data: [["과학", "과학"], ["국어", "국어"]] },
  classrooms: ["과학실"],
};

test("학기 설정에서 평가 항목 이름과 교과 이름을 읽는다", () => {
  expect(schoolVocabulary(season)).toEqual({
    evaluation: ["수행평가", "세부 능력 및 특기 사항"],
    data: ["과학", "국어"],
  });
  expect(schoolVocabulary(null)).toEqual({ evaluation: [], data: [] });
});

test("평가 항목 이름은 안내의 말 '평가'로 바꾸고 교과 이름은 학교 자료로 남긴다", () => {
  const out = guideQueryForSchool("2학년 과학 수행평가 점수 한꺼번에 입력", season);
  expect(out.query).toBe("2학년 과학 평가 점수 한꺼번에 입력");
  expect(out.known.has("과학")).toBe(true);
  expect(out.known.has("2학년")).toBe(true);
  expect(guideQueryForSchool("세부능력 및 특기사항 어디서 써", season).query).toBe("평가 어디서 써");
  expect(guideQueryForSchool("세특 어디서 써", season).query).toBe("평가 어디서 써");
  // 그 학교 양식에 없는 줄임말은 바꾸지 않는다.
  expect(guideQueryForSchool("세특 어디서 써", { formEvaluation: [{ label: "수행평가" }] }).query).toBe("세특 어디서 써");
  expect(guideQueryForSchool("알림 끄기", season).query).toBe("알림 끄기");
});

test("안내에 없는 학교 자료 낱말은 묻는 기능에서 뺀다", () => {
  const weights = new Map([["점수", 5]]);
  Object.defineProperty(weights, "actions", { value: new Set() });
  Object.defineProperty(weights, "missing", { value: ["과학", "다크"] });
  const out = withoutSchoolWords(weights, new Set(["과학"]));
  expect(out.missing).toEqual(["다크"]);
  expect([...out]).toEqual([["점수", 5]]);
});

test("한꺼번에·한번에는 일괄 입력 기능을 가리킨다", () => {
  expect(searchWords("점수 한꺼번에 넣기").map((w) => w.full)).toContain("일괄");
  expect(searchWords("한번에 일괄로").filter((w) => w.full === "일괄")).toHaveLength(1);
});

test("학교 이름으로 물어도 평가 일괄 입력 안내를 그 기능 안내로 찾는다", async () => {
  const out = await tool.handler(
    { user: { auth: "teacher", _id: "u1" }, season, deps: {} },
    { query: "2학년 과학 수행평가 점수 한꺼번에 입력" }
  );
  expect(out.note).toBeUndefined();
  expect(out.hits[0].title).toBe("평가");
  expect(out.hits[0].onlyMentioned).toBeUndefined();
  expect(out.hits[0].excerpt).toMatch(/CSV 가져오기/);
  expect(out.hits[0].excerpt).toMatch(/빈 칸만 채우기/);
});

test("말한 수업의 평가 탭으로 바로 가는 버튼을 앞에 두고, 함께 걸린 다른 안내의 화면 버튼은 뺀다", async () => {
  const courses = [
    { _id: "c1", classTitle: "1학년 과학" },
    { _id: "c2", classTitle: "2학년 과학" },
  ];
  const out = await tool.handler(
    {
      user: { auth: "admin", _id: "u1" },
      isSchoolManager: true,
      season,
      message: "2학년 과학 수행평가 점수를 한꺼번에 넣고 싶은데 어디서 해?",
      deps: { loadMentoredCourses: async () => courses },
    },
    { query: "2학년 과학 수행평가 점수 한꺼번에 입력" }
  );
  expect(out.links[0]).toEqual({
    kind: "page",
    title: "2학년 과학 평가",
    path: `/courses/mentoring/c2#${encodeURIComponent("평가")}`,
  });
  expect(out.summary).toMatch(/2학년 과학 평가 탭/);
  expect(out.links.some((link) => link.path === "/forms")).toBe(false);
});

test("수업 이름이 둘에 똑같이 맞으면 바로가기를 고르지 않는다", async () => {
  const { courseNamedIn } = await import("../lib/courseTabLink.js");
  const courses = [{ classTitle: "1학년 과학" }, { classTitle: "2학년 과학" }];
  expect(courseNamedIn(courses, "과학 평가 어디서 넣어")).toBeNull();
  expect(courseNamedIn(courses, "2학년 과학 평가")).toEqual(courses[1]);
  expect(courseNamedIn(courses, "평가 어디서 넣어")).toBeNull();
});

test("수업 이름 없이 앞 답의 수업을 이어 물으면 앞 답에서 수업을 고른다(2026-12-12 측정)", async () => {
  const { focusCourse } = await import("../lib/courseTabLink.js");
  const courses = [
    { _id: "c1", classTitle: "1학년 과학" },
    { _id: "c2", classTitle: "2학년 과학" },
  ];
  const out = await tool.handler(
    {
      user: { auth: "teacher", _id: "u1" },
      season,
      userMessage: "그럼 이 중에 수행평가 아직 안 들어간 애들만 추려 줘. 그리고 그거 한 번에 채우려면 어떻게 해?",
      priorAnswer: "1학년 과학 수강생은 14명입니다.",
      deps: { loadMentoredCourses: async () => courses },
    },
    { query: "수행평가 한 번에 입력" }
  );
  expect(out.links[0]).toEqual({
    kind: "page",
    title: "1학년 과학 평가",
    path: `/courses/mentoring/c1#${encodeURIComponent("평가")}`,
  });
  expect(out.display).toBe("‘수행평가 한 번에 입력’ 찾음: 안내 2건");
  // 이번 말이 두 수업에 같이 맞으면 앞 답으로 하나를 짐작하지 않는다.
  expect(focusCourse(courses, ["과학 평가 한 번에", "", "1학년 과학 수강생은 14명"])).toBeNull();
  // 앞 답이 두 수업을 다 말했으면 고르지 않는다.
  expect(focusCourse(courses, ["한 번에 채우려면", "", "1학년 과학 14명, 2학년 과학 32명"])).toBeNull();
});
