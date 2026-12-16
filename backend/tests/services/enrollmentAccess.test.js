import {
  checkEnrollmentTarget,
  decideEnrollmentListAccess,
  hideOthersPrivateFields,
  isObjectIdString,
  parseEnrollmentListQuery,
} from "../../src/services/enrollmentAccess.js";

const id = (c) => c.repeat(24);
const schoolA = id("a");
const schoolB = id("b");
const openSeason = id("1");
const closedSeason = id("2");

const syllabusIn = (season, school = schoolA, teachers = []) => ({ _id: id("5"), season, school, teachers });
const registrationIn = (season, school = schoolA) => ({ _id: id("6"), season, school, user: id("7") });
const seasonDoc = (_id, isActivated, school = schoolA) => ({ _id, school, isActivated });

describe("수강신청 대상 확인: 등록·수업·학기는 같은 학기·학교, 학기는 열려 있어야 한다", () => {
  test("같은 학기·학교이고 열린 학기면 통과", () => {
    expect(
      checkEnrollmentTarget({
        syllabus: syllabusIn(openSeason),
        registration: registrationIn(openSeason),
        season: seasonDoc(openSeason, true),
      })
    ).toEqual({ ok: true });
  });

  test("다른 학기의 등록으로는 신청하지 못한다", () => {
    expect(
      checkEnrollmentTarget({
        syllabus: syllabusIn(closedSeason),
        registration: registrationIn(openSeason),
        season: seasonDoc(closedSeason, false),
      })
    ).toMatchObject({ ok: false, status: 409, message: "REGISTRATION_SEASON_MISMATCH" });
  });

  test("다른 학교의 등록으로는 신청하지 못한다", () => {
    expect(
      checkEnrollmentTarget({
        syllabus: syllabusIn(openSeason, schoolA),
        registration: registrationIn(openSeason, schoolB),
        season: seasonDoc(openSeason, true),
      })
    ).toMatchObject({ ok: false, message: "REGISTRATION_SEASON_MISMATCH" });
  });

  test("학기와 수업의 학교가 어긋난 데이터도 막는다", () => {
    expect(
      checkEnrollmentTarget({
        syllabus: syllabusIn(openSeason, schoolA),
        registration: registrationIn(openSeason, schoolA),
        season: seasonDoc(openSeason, true, schoolB),
      })
    ).toMatchObject({ ok: false, message: "REGISTRATION_SEASON_MISMATCH" });
  });

  test("닫힌 학기 수업에는 같은 학기 등록이어도 신청하지 못한다", () => {
    expect(
      checkEnrollmentTarget({
        syllabus: syllabusIn(closedSeason),
        registration: registrationIn(closedSeason),
        season: seasonDoc(closedSeason, false),
      })
    ).toMatchObject({ ok: false, status: 409, message: "SEASON_NOT_ACTIVATED" });
  });

  test("학기가 없으면 404", () => {
    expect(
      checkEnrollmentTarget({ syllabus: syllabusIn(openSeason), registration: registrationIn(openSeason), season: null })
    ).toMatchObject({ ok: false, status: 404, message: "SEASON_NOT_FOUND" });
  });

  test("ObjectId 문자열과 ObjectId 객체를 같은 값으로 본다", () => {
    const asObject = (value) => ({ toString: () => value });
    expect(
      checkEnrollmentTarget({
        syllabus: syllabusIn(asObject(openSeason), asObject(schoolA)),
        registration: registrationIn(openSeason, schoolA),
        season: seasonDoc(asObject(openSeason), true, asObject(schoolA)),
      })
    ).toEqual({ ok: true });
  });
});

describe("수강 목록 쿼리 값 확인", () => {
  test("문자열 ObjectId만 받는다", () => {
    expect(isObjectIdString(id("a"))).toBe(true);
    expect(isObjectIdString("abc")).toBe(false);
    expect(isObjectIdString({ $ne: null })).toBe(false);
    expect(isObjectIdString([id("a")])).toBe(false);
  });

  test("연산자 객체는 400으로 막고, 모르는 필드는 버린다", () => {
    expect(parseEnrollmentListQuery({ student: { $ne: null } })).toMatchObject({
      ok: false,
      status: 400,
      message: "STUDENT_INVALID",
    });
    expect(parseEnrollmentListQuery({ season: openSeason, studentName: "x" })).toEqual({
      ok: true,
      query: { season: openSeason },
    });
  });
});

describe("수강 목록 읽기 범위", () => {
  const me = { _id: id("c"), auth: "member", schools: [{ school: schoolA, schoolAuth: "member" }] };
  const manager = { _id: id("d"), auth: "member", schools: [{ school: schoolA, schoolAuth: "manager" }] };
  const otherSchoolManager = { _id: id("e"), auth: "member", schools: [{ school: schoolB, schoolAuth: "manager" }] };
  const admin = { _id: id("f"), auth: "admin", schools: [] };
  const other = id("9");

  test("내 수강은 늘 읽는다(학기 등록 여부를 보지 않음)", () => {
    expect(decideEnrollmentListAccess({ user: me, query: { season: openSeason, student: me._id } })).toEqual({
      ok: true,
      filter: { season: openSeason, student: me._id },
    });
  });

  test("수업 명부는 그 학기 사람·교사·학교 관리자만", () => {
    const query = { syllabus: id("5") };
    const syllabus = syllabusIn(openSeason, schoolA, [{ _id: id("8") }]);
    expect(decideEnrollmentListAccess({ user: me, query, syllabus, viewerInSeason: true })).toMatchObject({
      ok: true,
      filter: query,
    });
    expect(decideEnrollmentListAccess({ user: me, query, syllabus, viewerInSeason: false })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(decideEnrollmentListAccess({ user: { ...me, _id: id("8") }, query, syllabus })).toMatchObject({ ok: true });
    expect(decideEnrollmentListAccess({ user: manager, query, syllabus })).toMatchObject({ ok: true });
    expect(decideEnrollmentListAccess({ user: otherSchoolManager, query, syllabus })).toMatchObject({
      ok: false,
      status: 403,
    });
  });

  test("없는 수업·학기는 404", () => {
    expect(decideEnrollmentListAccess({ user: manager, query: { syllabus: id("5") }, syllabus: null })).toMatchObject({
      status: 404,
      message: "SYLLABUS_NOT_FOUND",
    });
    expect(decideEnrollmentListAccess({ user: manager, query: { season: openSeason }, season: null })).toMatchObject({
      status: 404,
      message: "SEASON_NOT_FOUND",
    });
  });

  test("학기 안 남의 수강은 그 학기 사람·학교 관리자만", () => {
    const query = { season: openSeason, student: other };
    const season = seasonDoc(openSeason, true);
    expect(decideEnrollmentListAccess({ user: me, query, season, viewerInSeason: true })).toMatchObject({ ok: true });
    expect(decideEnrollmentListAccess({ user: me, query, season, viewerInSeason: false })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(decideEnrollmentListAccess({ user: manager, query, season })).toMatchObject({ ok: true });
  });

  test("학기 전체 수강은 그 학교 관리자만(학생은 같은 학기여도 안 됨)", () => {
    const query = { season: openSeason };
    const season = seasonDoc(openSeason, true);
    expect(decideEnrollmentListAccess({ user: me, query, season, viewerInSeason: true })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(decideEnrollmentListAccess({ user: manager, query, season })).toMatchObject({ ok: true });
    expect(decideEnrollmentListAccess({ user: otherSchoolManager, query, season })).toMatchObject({ ok: false });
  });

  test("조건 없는 전체 목록과 학기 없는 남의 수강은 아카데미 관리자만", () => {
    expect(decideEnrollmentListAccess({ user: me, query: {} })).toMatchObject({ ok: false, status: 403 });
    expect(decideEnrollmentListAccess({ user: manager, query: { student: other } })).toMatchObject({ ok: false });
    expect(decideEnrollmentListAccess({ user: admin, query: {} })).toEqual({ ok: true, filter: {} });
  });
});

describe("남의 수강 줄에서 개인 필드 빼기", () => {
  test("메모·임시값은 본인 줄에만 남는다", () => {
    const viewer = id("c");
    const rows = [
      { _id: "1", student: viewer, memo: "내 메모", temp: { a: 1 }, classTitle: "과학" },
      { _id: "2", student: id("9"), memo: "남 메모", temp: { b: 2 }, classTitle: "과학" },
    ];
    expect(hideOthersPrivateFields(rows, viewer)).toEqual([
      rows[0],
      { _id: "2", student: id("9"), classTitle: "과학" },
    ]);
    expect(rows[1].memo).toBe("남 메모");
  });
});
