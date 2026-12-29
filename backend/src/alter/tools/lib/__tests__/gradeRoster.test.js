import { gradeGroupLabel, gradeKey, inGradeGroup, splitGradeGroup } from "../gradeRoster.js";

describe("학년·반 맞추기(#1159, 학기 등록 값이 섞여 있음 #1093)", () => {
  test("숫자와 단위가 섞여도 같은 학년·반으로 본다", () => {
    expect(gradeKey("2학년")).toBe("2");
    expect(gradeKey(" 2 ")).toBe("2");
    expect(gradeKey("02")).toBe("2");
    expect(inGradeGroup({ grade: "2학년", group: "1반" }, "2", "1")).toBe(true);
    expect(inGradeGroup({ grade: "2", group: "2" }, "2학년", "1반")).toBe(false);
    expect(inGradeGroup({ grade: "2", group: "2" }, "2학년")).toBe(true);
    expect(inGradeGroup({ grade: "1" }, "2")).toBe(false);
  });

  test("한 칸에 적은 학년·반을 나눈다", () => {
    expect(splitGradeGroup("2")).toEqual({ grade: "2", classroom: "" });
    expect(splitGradeGroup("2학년 1반")).toEqual({ grade: "2", classroom: "1" });
    expect(splitGradeGroup("2-01")).toEqual({ grade: "2", classroom: "1" });
    expect(splitGradeGroup("전체")).toEqual({ grade: "", classroom: "" });
  });

  test("카드 문구", () => {
    expect(gradeGroupLabel("2")).toBe("2학년");
    expect(gradeGroupLabel("2학년", "1반")).toBe("2학년 1반");
  });
});
