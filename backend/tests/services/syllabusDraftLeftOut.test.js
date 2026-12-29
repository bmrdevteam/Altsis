import {
  buildSyllabusDraftPrompt,
  formatSyllabusDraftAsChatText,
  requestedClassTitle,
  syllabusDraftBasics,
  syllabusDraftLeftOut,
  syllabusWeekCount,
} from "../../src/services/aiSkills.js";

describe("#907 수업 개설 초안이 채우지 않는 칸", () => {
  test("요청에 따옴표로 준 수업명을 읽는다", () => {
    expect(requestedClassTitle("창의융합 프로젝트처럼 '[그록 시험] AI 탐구' 수업 개설 초안 만들어줘")).toBe("[그록 시험] AI 탐구");
    expect(requestedClassTitle("「기후 토론」이라는 수업 계획서 써 줘")).toBe("기후 토론");
    expect(requestedClassTitle("수업 개설 초안 만들어줘")).toBe("");
  });

  test("양식의 주차 칸 수를 세어 프롬프트에 건넨다", () => {
    const fields = [{ name: "개설배경" }, ...Array.from({ length: 8 }, (_, i) => ({ name: `${i + 1}주차 학습내용` }))];
    expect(syllabusWeekCount(fields)).toBe(8);
    const prompt = buildSyllabusDraftPrompt({ weekCount: 8, classTitle: "[그록 시험] AI 탐구" }, {}, fields);
    expect(prompt).toContain("주차 칸: 8개(1~8주차)");
    expect(prompt).toContain("- 수업명: [그록 시험] AI 탐구");
  });

  test("카드는 채운 칸 수를 고르는 칸까지 넣어 세고, 채우지 않은 칸을 적는다", () => {
    const items = Array.from({ length: 14 }, (_, i) => ({ field: `칸${i}`, value: "글" }));
    const leftOut = syllabusDraftLeftOut({ formSyllabus: null, items });
    const text = formatSyllabusDraftAsChatText({ kind: "syllabus", summary: "요약", items, leftOut: { ...leftOut, choices: ["가치분야", "역량분야"] } });
    expect(text).toContain("【강의계획서 초안 · 14/16칸】");
    expect(text).toContain("수업 개설 칸(수업명·교과·학점·시간·강의실·수강정원)");
    expect(text).toContain("고르는 칸(가치분야·역량분야)");
    expect(text).not.toContain("14/14");
  });

  test("요청한 수업명과 기준 수업의 교과·정원은 개설 칸 값으로 넘기고, 남은 칸만 적는다", () => {
    const formSyllabus = {
      data: [{ type: "table", data: { table: [[{ type: "paragraph", data: { text: "가치분야" } }, { type: "select", id: "v1", name: "가치분야", options: [{ value: "a", text: "샬롬" }, { value: "b", text: "정의" }] }]] } }],
    };
    const base = { classTitle: "창의융합 프로젝트", subject: ["융합", "프로젝트"], limit: 20, info: { v1: "b" } };
    const items = [{ field: "개설배경", value: "글" }];
    const basics = syllabusDraftBasics({ requestedTitle: "[그록 시험] AI 탐구", base, formSyllabus, items });
    expect(basics.values).toEqual({ 수업명: "[그록 시험] AI 탐구", 교과: "융합 > 프로젝트", 수강정원: "20" });
    expect(basics.choices).toEqual([{ field: "가치분야", value: "정의" }]);
    const all = [...items, ...basics.choices];
    const leftOut = syllabusDraftLeftOut({ formSyllabus, items: all, basics: basics.values });
    expect(leftOut).toEqual({ basics: ["학점", "시간", "강의실"], choices: [] });
    const text = formatSyllabusDraftAsChatText({ kind: "syllabus", summary: "요약", items: all, basics: basics.values, baseCourse: base.classTitle, leftOut });
    expect(text).toContain("수업 개설 칸에 넣을 값(기준 수업 「창의융합 프로젝트」): 수업명 [그록 시험] AI 탐구, 교과 융합 > 프로젝트, 수강정원 20");
    expect(text).toContain("수업 개설 칸(학점·시간·강의실)");
    expect(text).toContain("시간·강의실은 기준 수업과 겹치므로");
    expect(text).toContain("【강의계획서 초안 · 2/2칸】");
  });
});
