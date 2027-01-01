import { formListPath, formTabOfHash } from "./formTabs";

test("종류마다 그 양식이 보이는 탭으로 돌아간다", () => {
  const tabOf = (type: string) => formTabOfHash(formListPath(type).replace("/admin/forms", ""));
  expect(tabOf("timetable")).toBe("timetable");
  expect(tabOf("syllabus")).toBe("syllabus");
  expect(tabOf("print")).toBe("print");
  expect(tabOf("other")).toBe("all");
  expect(tabOf("archived")).toBe("all");
});
