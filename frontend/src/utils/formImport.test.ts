import { freeImportTitle, readImportedForm } from "./formImport";

describe("양식 JSON 올리기 (#740)", () => {
  const file = {
    _id: "x",
    title: "강의계획서",
    type: "syllabus",
    data: [{ id: "b1", type: "paragraph", data: { text: "안내" } }],
  };

  it("내려받은 양식은 제목·종류·블록을 그대로 읽는다", () => {
    expect(readImportedForm(file)).toEqual({
      form: { title: "강의계획서", type: "syllabus", data: file.data },
    });
  });

  it("블록이 없거나 종류를 모르면 만들지 않고 이유를 알린다", () => {
    expect(readImportedForm({ ...file, data: [] }).error).toContain("블록");
    expect(readImportedForm({ ...file, type: "other" }).error).toContain("종류");
    expect(readImportedForm([1, 2]).error).toContain("양식 파일이 아닙니다");
  });

  it("같은 이름이 있으면 「(가져옴)」을 붙이고, 다른 종류는 보지 않는다", () => {
    const forms = [
      { title: "강의계획서", type: "syllabus" },
      { title: "강의계획서 (가져옴)", type: "syllabus" },
      { title: "주간", type: "timetable" },
    ];
    expect(freeImportTitle("강의계획서", "syllabus", forms)).toBe("강의계획서 (가져옴 2)");
    expect(freeImportTitle("주간", "syllabus", forms)).toBe("주간");
  });
});
