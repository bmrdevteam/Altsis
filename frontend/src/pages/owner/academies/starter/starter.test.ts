import {
  TStarterDraft,
  newStarterDraft,
  starterAskOf,
  starterProblem,
} from "./starter";

const draft = (over: Partial<TStarterDraft> = {}): TStarterDraft => ({
  template: "p1",
  parts: ["print", "formArchive"],
  schoolId: "",
  schoolName: "",
  year: " 2031학년도 ",
  term: "1학기",
  ...over,
});
const fallback = { schoolId: "saebom", schoolName: "새봄학교" };

describe("시작 양식의 값", () => {
  it("처음 고르면 갈래는 전부이고 첫 학기는 올해 1학기다", () => {
    const made = newStarterDraft("p1");
    expect(made.parts).toEqual([
      "formArchive",
      "formEvaluation",
      "timetable",
      "syllabus",
      "print",
    ]);
    expect(made.year).toMatch(/^\d{4}학년도$/);
    expect(made.term).toBe("1학기");
    expect(made.schoolId).toBe("");
  });

  it("학교 칸을 비우면 학원의 ID·이름을 쓰고, 갈래는 들어가는 순서로 보낸다", () => {
    expect(starterAskOf(draft(), fallback)).toEqual({
      template: "p1",
      parts: ["formArchive", "print"],
      school: { schoolId: "saebom", schoolName: "새봄학교" },
      season: { year: "2031학년도", term: "1학기" },
    });
    expect(
      starterAskOf(
        draft({ schoolId: " high ", schoolName: "새봄 고등" }),
        fallback,
      ).school,
    ).toEqual({ schoolId: "high", schoolName: "새봄 고등" });
  });

  it("틀린 칸을 알린다", () => {
    const problemOf = (over: Partial<TStarterDraft>, from = fallback) =>
      starterProblem(starterAskOf(draft(over), from));
    expect(problemOf({})).toBeNull();
    expect(problemOf({ schoolId: "a" })).toBe("owner:starter.invalid.schoolId");
    expect(problemOf({}, { schoolId: "", schoolName: "새봄학교" })).toBe(
      "owner:starter.invalid.schoolId",
    );
    expect(problemOf({ schoolName: "새봄!" })).toBe(
      "owner:starter.invalid.schoolName",
    );
    expect(problemOf({ year: "  " })).toBe("owner:starter.invalid.year");
    expect(problemOf({ term: "가".repeat(41) })).toBe(
      "owner:starter.invalid.term",
    );
  });
});
