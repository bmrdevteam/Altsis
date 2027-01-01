import { canReadRoster } from "./rosterAccess";

test("명단은 담당 교사와 그 학기의 교사·학생이 보고, 학부모와 등록하지 않은 사람은 묻지 않는다", () => {
  expect(canReadRoster(true, "teacher")).toBe(true);
  expect(canReadRoster(false, "student")).toBe(true);
  expect(canReadRoster(false, "parent")).toBe(false);
  expect(canReadRoster(true, undefined)).toBe(true);
  expect(canReadRoster(false, undefined)).toBe(false);
});
