import { classroomsInput, subjectsInput, classroomsInputError, subjectsInputError } from "../../src/services/seasonListInput.js";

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

describe("엑셀 숫자 칸 (#2606)", () => {
  it("숫자 강의실 이름은 글자로 받는다", () => {
    const list = classroomsInput([101, " 음악실 "]);
    expect(list).toEqual(["101", "음악실"]);
    expect(classroomsInputError(list)).toBeNull();
  });
  it("교과목 칸의 숫자도 글자로 받는다", () => {
    const subjects = subjectsInput({ label: ["교과", "학점"], data: [["수학", 3]] });
    expect(subjects.data).toEqual([["수학", "3"]]);
    expect(subjectsInputError(subjects)).toBeNull();
  });
});

test("같은 이름의 강의실 둘은 받지 않는다 (#2566)", () => {
  expect(classroomsInputError(["101", "101"])).toBe("classrooms");
});
