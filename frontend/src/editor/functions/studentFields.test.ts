import { dataLabelOf, fixedLabelOf } from "./issueFields";
import { isStudentLocation, STUDENT_FIELDS, studentLabelOf, studentLocation } from "./studentFields";

it("학생 정보 자리를 화면 이름으로 읽는다", () => {
  expect(STUDENT_FIELDS.map((field) => studentLabelOf(studentLocation("s", field)))).toEqual(["이름", "ID", "학년", "그룹", "담임"]);
  expect(dataLabelOf("s//student//name")).toBe("이름");
  expect(fixedLabelOf("s//issue//no")).toBe("문서번호");
});

it("기록과 평가는 학생 정보가 아니다", () => {
  for (const other of [undefined, "", "s//archive//student//name", "s//evaluation//학년"]) {
    expect(isStudentLocation(other)).toBe(false);
    expect(studentLabelOf(other)).toBeUndefined();
  }
});
