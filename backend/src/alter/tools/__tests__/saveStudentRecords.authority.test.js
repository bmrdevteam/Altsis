/**
 * save_student_records의 권한 판정과 까닭 코드(#1149 2단계).
 * 학생 본인 경로, 양식에 있지만 내 길이 없는 항목, 잠김과 화면 403을 칸·값 문제와 다른 코드로 돌려주는지 본다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import saveStudentRecords from "../defs/saveStudentRecords.tool.js";

const intro = { label: "자기소개", dataType: "object", fields: [{ label: "소개", type: "input" }], authStudent: "viewAndEdit" };
const memo = { label: "학적 메모", dataType: "object", fields: [{ label: "메모", type: "input" }], authManager: "viewAndEdit" };
const files = { label: "증빙 자료", dataType: "object", fields: [{ label: "파일", type: "file" }], authStudent: "viewAndEdit" };
const me = { _id: "r1".padEnd(24, "0"), user: "u1".padEnd(24, "0"), userId: "s1", userName: "김하늘" };

const studentCtx = (deps = {}) => ({
  academyId: "eval",
  user: { _id: me.user, academyId: "eval" },
  school: { _id: "school1" },
  seasonId: "season1",
  deps: {
    loadArchiveTarget: async () => ({ items: [{ item: intro, scope: "self" }], regs: [me], allItems: [intro, memo, files] }),
    loadArchiveData: async (list) => new Map(list.map((one) => [one._id, {}])),
    ...deps,
  },
});

const controllers = (saveStatus, saveBody = {}) => ({
  findByRegistration: async (req, res) => res.status(200).send({ archive: { _id: "a1".padEnd(24, "0"), data: {} } }),
  updateByRegistration: async (req, res) => res.status(saveStatus).send(saveBody),
});

describe("save_student_records: 학생 본인과 까닭 코드", () => {
  test("학생 계정에서도 도구가 열린다(학생 저장은 학원 학생 모드 스위치가 따로 막는다)", () => {
    expect(saveStudentRecords.meta.studentAllowed).toBe(true);
    expect(saveStudentRecords.permission.roles).toEqual(["teacher", "student"]);
  });

  test("양식이 학생에게 연 자기 기록은 학생 본인이 카드를 만들고 저장한다", async () => {
    const run = studentCtx({ archiveControllers: controllers(200) });
    const plan = await saveStudentRecords.propose(run, { item: "자기소개", entries: [{ student: "김하늘", field: "소개", value: "축구를 좋아합니다" }] });
    expectCardSaid(plan, "save_student_records");
    expect(plan.error).toBeUndefined();
    expect(plan.input.entries).toEqual([{ student: me._id, field: "소개", value: "축구를 좋아합니다" }]);
    const done = await saveStudentRecords.commit(run, plan.input, { pin: plan.pin });
    // 학생 본인 기록에는 「학생 선택」 화면 안내를 붙이지 않는다.
    expect(done.summary).toBe("학생 기록 「자기소개」 소개 칸에 1명 저장했습니다.");
  });

  test("다른 학생 이름은 자기 기록만 고칠 수 있다고 답한다", async () => {
    const other = await saveStudentRecords.propose(studentCtx(), { item: "자기소개", entries: [{ student: "이바다", field: "소개", value: "x" }] });
    expect(other.error).toBe("STUDENT_OUT_OF_SCOPE");
    expect(other.summary).toMatch(/이바다: 자기 기록만 고칠 수 있습니다/);
  });

  test("양식에 있지만 내 길이 없는 항목은 NO_PERMISSION_PATH와 누가 고칠 수 있는지, 없는 항목은 NO_SUCH_ITEM", async () => {
    const closed = await saveStudentRecords.propose(studentCtx(), { item: "학적 메모", entries: [{ student: "김하늘", field: "메모", value: "x" }] });
    expect(closed.error).toBe("NO_PERMISSION_PATH");
    expect(closed.summary).toMatch(/고칠 수 있는 사람은 학교 관리자입니다/);
    const fileOnly = await saveStudentRecords.propose(studentCtx(), { item: "증빙 자료", entries: [{ student: "김하늘", field: "파일", value: "x" }] });
    expect(fileOnly.error).toBe("FIELD_NOT_WRITABLE");
    const missing = await saveStudentRecords.propose(studentCtx(), { item: "봉사 실적", entries: [{ student: "김하늘", field: "시간", value: "3" }] });
    expect(missing.error).toBe("NO_SUCH_ITEM");
    expect(missing.summary).toMatch(/고칠 수 있는 항목: 자기소개/);
  });

  test("다른 사람이 엑셀로 잠갔으면 LOCKED, 화면이 403이면 NO_PERMISSION_PATH", async () => {
    const entries = [{ student: "김하늘", field: "소개", value: "안녕하세요" }];
    const locked = studentCtx({ archiveControllers: controllers(409, { message: "ARCHIVE_BULK_LOCK_HELD", holderName: "박선생" }) });
    const plan = await saveStudentRecords.propose(locked, { item: "자기소개", entries });
    await expect(saveStudentRecords.commit(locked, plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "LOCKED", message: expect.stringMatching(/잠겨 있습니다/) });
    const denied = studentCtx({ archiveControllers: controllers(403, { message: "PERMISSION_DENIED" }) });
    await expect(saveStudentRecords.commit(denied, plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "NO_PERMISSION_PATH", status: 403 });
  });
});
