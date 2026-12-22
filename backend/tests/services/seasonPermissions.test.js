/**
 * 학기 권한 예외는 사람(userId)에 붙는다. 복사한 학기에 앞 학기 등록 id가 남아 있어도 이 학기 등록만 고친다.
 */
import { hasSubject } from "../../src/services/evaluationSiblings.js";
import {
  defaultRegistrationQuery,
  exceptionRegistrationQuery,
  findExceptionIndex,
  relinkPermissionExceptions,
} from "../../src/services/seasonPermissions.js";

const OLD = "a".repeat(24);
const NEW = "b".repeat(24);

describe("학기 권한 예외", () => {
  test("예외 등록은 이 학기의 그 사람으로 찾는다", () => {
    expect(exceptionRegistrationQuery("s2", { userId: "kim", registration: OLD })).toEqual({ season: "s2", userId: "kim" });
    expect(exceptionRegistrationQuery("s2", { registration: OLD })).toEqual({ season: "s2", _id: OLD });
  });

  test("기본값을 바꿀 때 예외인 사람은 등록 id가 낡아도 빠진다", () => {
    expect(defaultRegistrationQuery("s2", "student", [{ userId: "kim", registration: OLD }, { registration: NEW }])).toEqual({
      season: "s2",
      role: "student",
      userId: { $nin: ["kim"] },
      _id: { $nin: [NEW] },
    });
  });

  test("지울 예외는 저장된 id로도, 이 학기 등록의 사람으로도 찾는다", () => {
    const exceptions = [{ userId: "lee", registration: "x" }, { userId: "kim", registration: OLD }];
    expect(findExceptionIndex(exceptions, OLD, null)).toBe(1);
    expect(findExceptionIndex(exceptions, NEW, { userId: "kim" })).toBe(1);
    expect(findExceptionIndex(exceptions, NEW, null)).toBe(-1);
  });

  test("복사한 학기의 예외는 새 등록을 가리키고, 새 학기에 없는 사람의 예외는 빠진다", () => {
    const season = {
      permissionEnrollmentV2: {
        teacher: true,
        student: false,
        exceptions: [
          { userId: "kim", registration: OLD, isAllowed: true },
          { userId: "gone", registration: OLD, isAllowed: true },
        ],
      },
      permissionSyllabusV2: { teacher: true, student: false, exceptions: [] },
      markModified: jest.fn(),
    };
    relinkPermissionExceptions(season, [{ _id: NEW, userId: "kim" }]);
    expect(season.permissionEnrollmentV2.exceptions).toEqual([{ userId: "kim", registration: NEW, isAllowed: true }]);
    expect(season.markModified.mock.calls).toEqual([["permissionEnrollmentV2"]]);
  });
});

describe("평가를 함께 쓰는 교과목인지", () => {
  test("비어 있는 교과목끼리는 같은 과목이 아니다", () => {
    expect(hasSubject(["국어", "문학"])).toBe(true);
    expect(hasSubject([])).toBe(false);
    expect(hasSubject(["", " "])).toBe(false);
    expect(hasSubject(undefined)).toBe(false);
  });
});
