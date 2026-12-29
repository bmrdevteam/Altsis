import { TPackPlan, TPackPlanItem } from "types/template";
import {
  isPackResult,
  packCanApply,
  packCounts,
  packGroupOf,
  packGroups,
  packItemNote,
  packSummary,
} from "./packTemplates";

const payload = {
  pack: "프로젝트 학교 방식",
  formArchive: [{ label: "학적 등록" }, { label: "인적 사항" }],
  formEvaluation: [{ label: "자기평가" }],
  forms: [
    { type: "print" as const, title: "생활기록부" },
    { type: "timetable" as const, title: "주 4일 시간표" },
  ],
};

const item = (over: Partial<TPackPlanItem>): TPackPlanItem => ({
  part: "formArchive",
  name: "학적 등록",
  action: "add",
  ...over,
});
const plan = (items: TPackPlanItem[], over: Partial<TPackPlan> = {}) => ({
  school: { _id: "s" },
  season: null,
  items,
  ...over,
});

test("담긴 것을 들어가는 순서의 갈래로 묶고, 빈 갈래는 뺀다", () => {
  expect(packGroups(payload)).toEqual([
    { part: "formArchive", names: ["학적 등록", "인적 사항"] },
    { part: "formEvaluation", names: ["자기평가"] },
    { part: "timetable", names: ["주 4일 시간표"] },
    { part: "print", names: ["생활기록부"] },
  ]);
  expect(packGroups(undefined)).toEqual([]);
  expect(packGroups({})).toEqual([]);
});

test("학기에 지정하는 줄은 그 양식의 갈래 아래에 둔다", () => {
  expect(packGroupOf(item({ part: "seasonTimetable" }))).toBe("timetable");
  expect(packGroupOf(item({ part: "seasonSyllabus" }))).toBe("syllabus");
  expect(packGroupOf(item({ part: "print" }))).toBe("print");
});

test("미리 보기는 들어갈 것과 건너뛸 것을 센다", () => {
  const preview = plan([
    item({}),
    item({ name: "인적 사항", action: "skip", reason: "exists" }),
    item({
      part: "formEvaluation",
      name: "자기평가",
      action: "skip",
      reason: "noSeason",
    }),
  ]);
  expect(isPackResult(preview)).toBe(false);
  expect(packCounts(preview.items)).toMatchObject({ add: 1, skip: 2 });
  expect(packSummary(preview)).toBe("들어갈 것 1 · 건너뛸 것 2");
  expect(packCanApply(preview)).toBe(true);
  expect(packItemNote(preview.items[0])).toBe("넣기");
  expect(packItemNote(preview.items[1])).toBe("건너뛰기 · 이미 있음");
  expect(packItemNote(preview.items[2])).toBe("건너뛰기 · 학기 없음");
});

test("들어갈 것이 없으면 적용할 수 없다", () => {
  expect(packCanApply(null)).toBe(false);
  expect(packCanApply(plan([]))).toBe(false);
  expect(
    packCanApply(plan([item({ action: "skip", reason: "inTrash" })])),
  ).toBe(false);
});

test("결과는 들어간 것·건너뛴 것을 세고, 실패했으면 실패와 남은 것을 덧붙인다", () => {
  const done = plan(
    [
      item({ status: "done" }),
      item({
        name: "인적 사항",
        action: "skip",
        reason: "exists",
        status: "skipped",
      }),
    ],
    { complete: true },
  );
  expect(isPackResult(done)).toBe(true);
  expect(packSummary(done)).toBe("들어간 것 1 · 건너뛴 것 1");
  expect(packCanApply(done)).toBe(false);
  expect(packItemNote(done.items[1])).toBe("건너뜀 · 이미 있음");

  const failed = plan(
    [
      item({ status: "done" }),
      item({ part: "syllabus", name: "수업 계획서", status: "failed" }),
      item({ part: "print", name: "생활기록부", status: "pending" }),
    ],
    { complete: false, failed: { part: "syllabus" } },
  );
  expect(packSummary(failed)).toBe(
    "들어간 것 1 · 건너뛴 것 0 · 실패 1 · 남은 것 1",
  );
  expect(packCanApply(failed)).toBe(true);
  expect(packItemNote(failed.items[1])).toBe("실패");
  expect(packItemNote(failed.items[2])).toBe("남음");
});
