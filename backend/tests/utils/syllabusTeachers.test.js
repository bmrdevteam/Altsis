import mongoose from "mongoose";
import { buildSyllabusTeachers } from "../../src/utils/syllabusTeachers.js";

const oid = () => new mongoose.Types.ObjectId();

describe("buildSyllabusTeachers", () => {
  const kooId = oid();
  const choId = oid();

  const koo = { user: kooId, userId: "koo", userName: "구본길" };
  const cho = { user: choId, userId: "cho", userName: "조은길" };
  const seasonTeachers = [koo, cho];

  const stored = [
    {
      _id: kooId,
      userId: "koo",
      userName: "구본길",
      confirmed: true,
      isHiddenFromCalendar: true,
    },
  ];

  test("keeps an existing teacher's approval when another teacher is added", () => {
    // 교사 선택 화면은 저장된 교사를 다시 만들며 confirmed를 빼고 보낸다(문자열 _id).
    const result = buildSyllabusTeachers(stored, [
      { _id: kooId.toString(), userId: "koo", userName: "구본길" },
      { _id: choId.toString(), userId: "cho", userName: "조은길" },
    ], seasonTeachers);

    expect(result.ok).toBe(true);
    expect(result.teachers).toEqual([
      {
        _id: kooId,
        userId: "koo",
        userName: "구본길",
        confirmed: true,
        isHiddenFromCalendar: true,
      },
      {
        _id: choId,
        userId: "cho",
        userName: "조은길",
        confirmed: false,
        isHiddenFromCalendar: false,
      },
    ]);
  });

  test("keeps approvals of the teachers who stay when one is removed", () => {
    const result = buildSyllabusTeachers(
      [
        ...stored,
        { _id: choId, userId: "cho", userName: "조은길", confirmed: false },
      ],
      [{ _id: kooId.toString(), userId: "koo", userName: "구본길" }],
      seasonTeachers
    );

    expect(result.ok).toBe(true);
    expect(result.teachers).toHaveLength(1);
    expect(result.teachers[0].confirmed).toBe(true);
  });

  test("ignores confirmed sent by the client", () => {
    const result = buildSyllabusTeachers(
      [{ _id: kooId, userId: "koo", userName: "구본길", confirmed: false }],
      [
        { _id: kooId, userId: "koo", userName: "구본길", confirmed: true },
        { _id: choId, userId: "cho", userName: "조은길", confirmed: true },
      ],
      seasonTeachers
    );

    expect(result.ok).toBe(true);
    expect(result.teachers.map((t) => t.confirmed)).toEqual([false, false]);
  });

  test("new syllabus starts every teacher unconfirmed", () => {
    const result = buildSyllabusTeachers(
      [],
      [{ _id: kooId, userId: "koo", userName: "구본길", confirmed: true }],
      seasonTeachers
    );
    expect(result.ok).toBe(true);
    expect(result.teachers[0].confirmed).toBe(false);
    expect(result.teachers[0].isHiddenFromCalendar).toBe(false);
  });

  test("drops duplicate teachers and extra fields", () => {
    const result = buildSyllabusTeachers(stored, [
      {
        _id: kooId.toString(),
        userId: "koo",
        userName: "구본길",
        tableRowChecked: true,
      },
      { _id: kooId, userId: "koo", userName: "구본길" },
    ]);
    expect(result.ok).toBe(true);
    expect(result.teachers).toHaveLength(1);
    expect(result.teachers[0]).not.toHaveProperty("tableRowChecked");
  });

  test("takes identity from the registration, so a renamed teacher is updated and a made-up name is not", () => {
    const renamed = { ...koo, userName: "구본길(담임)" };
    const [teacher] = buildSyllabusTeachers(stored, [{ _id: kooId, userId: "admin", userName: "교장" }], [renamed]).teachers;
    expect([teacher.userId, teacher.userName, teacher.confirmed]).toEqual(["koo", "구본길(담임)", true]);
  });

  test("keeps a stored teacher who has no teacher registration any more", () => {
    const result = buildSyllabusTeachers(stored, [{ _id: String(kooId) }], []);
    expect(result.teachers).toEqual([stored[0]]);
  });

  test("a person who is not a teacher of the season cannot be added", () => {
    const student = { _id: oid(), userId: "stu", userName: "나학생" };
    for (const requested of [[student], [{ _id: kooId }, student]]) {
      expect(buildSyllabusTeachers(stored, requested, [koo])).toEqual({ ok: false, message: "TEACHERS_INVALID" });
    }
  });

  test.each([undefined, null, [], "koo", {}])(
    "rejects missing teachers: %p",
    (teachers) => {
      expect(buildSyllabusTeachers(stored, teachers)).toEqual({
        ok: false,
        message: "TEACHERS_REQUIRED",
      });
    }
  );

  test.each([[{ userId: "koo", userName: "구본길" }], [{ _id: { $ne: null } }], [null]])(
    "rejects a teacher without an id: %p",
    (teacher) => {
      expect(buildSyllabusTeachers(stored, [teacher], seasonTeachers)).toEqual({ ok: false, message: "TEACHERS_INVALID" });
    }
  );
});
