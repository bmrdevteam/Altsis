import { classroomsInputError, subjectsInputError } from "../../src/services/seasonListInput.js";

describe("학기 강의실·교과목 입력 (#2562 #2566)", () => {
  test("빈 이름의 강의실은 받지 않고, 빈 목록은 받는다", () => {
    expect(classroomsInputError(["101호", ""])).toBe("classrooms");
    expect(classroomsInputError(["101호"])).toBeNull();
    expect(classroomsInputError([])).toBeNull();
  });
  test("헤더 없는 교과목, 빈 줄은 받지 않는다", () => {
    expect(subjectsInputError({ label: [], data: [] })).toBe("label");
    expect(subjectsInputError({ label: ["교과", "과목"], data: [["", ""]] })).toBe("data");
    expect(subjectsInputError({ label: ["교과", "과목"], data: [["과학", "물리"]] })).toBeNull();
    expect(subjectsInputError({ label: ["교과", "과목"], data: [] })).toBeNull();
  });
});
