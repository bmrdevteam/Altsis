import {
  buildSyllabusDraftPrompt,
  formatSyllabusDraftAsChatText,
  requestedClassTitle,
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
    const leftOut = syllabusDraftLeftOut({ formSyllabus: null, items, requestedTitle: "[그록 시험] AI 탐구" });
    const text = formatSyllabusDraftAsChatText({ kind: "syllabus", summary: "요약", items, leftOut: { ...leftOut, choices: ["가치분야", "역량분야"] } });
    expect(text).toContain("【강의계획서 초안 · 14/16칸】");
    expect(text).toContain("요청한 수업명 「[그록 시험] AI 탐구」");
    expect(text).toContain("수업 개설 칸(수업명·교과·학점·시간·강의실·수강정원)");
    expect(text).toContain("고르는 칸(가치분야·역량분야)");
    expect(text).not.toContain("14/14");
  });
});
