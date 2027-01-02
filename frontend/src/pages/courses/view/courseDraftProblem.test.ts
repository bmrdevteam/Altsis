import { courseDraftProblem } from "./courseDraftProblem";

const ok = { subjectLabels: ["교과", "과목"], subject: ["과학", "물리"], title: "환경 탐구", teachers: [{}], time: [{}], point: "1", limit: "" };

test("다 채웠으면 문제가 없다. 교과를 정하지 않은 학기는 교과를 묻지 않는다", () => {
  expect(courseDraftProblem(ok)).toBe("");
  expect(courseDraftProblem({ ...ok, subjectLabels: undefined, subject: [] })).toBe("");
});

test("교과를 고르지 않으면 막고, 빈 칸은 한 번에 알린다", () => {
  expect(courseDraftProblem({ ...ok, subject: [] })).toBe("빈 칸을 채워 주세요: 교과, 과목");
  expect(courseDraftProblem({ ...ok, subject: ["과학", ""], title: " ", time: [] })).toBe("빈 칸을 채워 주세요: 과목, 수업명, 시간");
});

test("학점과 정원은 0 이상의 수만 받는다", () => {
  expect(courseDraftProblem({ ...ok, point: "-1" })).toMatch(/학점/);
  expect(courseDraftProblem({ ...ok, limit: "1.5" })).toMatch(/수강정원/);
});
