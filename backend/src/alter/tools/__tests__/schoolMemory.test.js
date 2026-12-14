/**
 * 학교 맥락(#878)과 기억 격리(#865 권한 묶음): 다른 사람 기억, 다른 학교 맥락을 읽거나 고치지 못한다.
 * 메모리 Mongo로 실제 저장 경로를 본다.
 */
import mongoose from "mongoose";
import { AlterMemory } from "../../../models/index.js";
import { createMemory, deleteAllMemories, listMemories, resetStudentNameCache } from "../../../services/alterMemories.js";
import {
  createSchoolMemory,
  deleteSchoolMemory,
  listSchoolMemories,
  updateSchoolMemory,
} from "../../../services/alterSchoolMemories.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { loadMemoryNote, loadSchoolNote } from "../lib/memoryNote.js";

const academyId = EVAL_ACADEMY;
const schoolA = new mongoose.Types.ObjectId();
const schoolB = new mongoose.Types.ObjectId();
const person = (school, schoolAuth) => ({
  _id: new mongoose.Types.ObjectId(),
  auth: "member",
  schools: [{ school, schoolAuth }],
});
const managerA = person(schoolA, "manager");
const teacherA = person(schoolA, "member");
const managerB = person(schoolB, "manager");
const teacherB = person(schoolB, "member");

beforeAll(async () => {
  await startEvalMongo();
  resetStudentNameCache();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

beforeEach(async () => {
  await AlterMemory(academyId).deleteMany({});
});

const code = async (promise) => {
  try {
    await promise;
    return "ok";
  } catch (err) {
    return err.code;
  }
};

describe("학교 맥락 권한", () => {
  it("그 학교 관리자만 쓰고, 교사나 다른 학교 관리자는 쓰지 못한다", async () => {
    const row = await createSchoolMemory({ academyId, user: managerA, schoolId: schoolA, content: "이번 주는 중간고사 기간" });
    expect(row.content).toBe("이번 주는 중간고사 기간");
    expect(await code(createSchoolMemory({ academyId, user: teacherA, schoolId: schoolA, content: "교사가 쓴 것" }))).toBe(
      "PERMISSION_DENIED"
    );
    expect(await code(createSchoolMemory({ academyId, user: managerB, schoolId: schoolA, content: "남의 학교" }))).toBe(
      "PERMISSION_DENIED"
    );
    expect(await code(updateSchoolMemory({ academyId, user: managerB, schoolId: schoolA, id: row._id, content: "바꿈" }))).toBe(
      "PERMISSION_DENIED"
    );
    // 자기 학교 id를 대고 남의 학교 맥락 id를 지우려 해도 찾지 못한다.
    expect(await code(deleteSchoolMemory({ academyId, user: managerB, schoolId: schoolB, id: row._id }))).toBe("NOT_FOUND");
    expect(await code(updateSchoolMemory({ academyId, user: managerB, schoolId: schoolB, id: row._id, content: "바꿈" }))).toBe(
      "NOT_FOUND"
    );
    expect((await listSchoolMemories({ academyId, user: teacherA, schoolId: schoolA })).map((m) => m.content)).toEqual([
      "이번 주는 중간고사 기간",
    ]);
  });

  it("그 학교 사람만 읽고, 다른 학교 사람은 목록도 프롬프트도 받지 못한다", async () => {
    await createSchoolMemory({ academyId, user: managerA, schoolId: schoolA, content: "평가는 성취기준 코드로 적는다" });
    expect(await code(listSchoolMemories({ academyId, user: teacherB, schoolId: schoolA }))).toBe("PERMISSION_DENIED");
    expect(await loadSchoolNote({ academyId, user: teacherA, school: { _id: schoolA } })).toBe("- 평가는 성취기준 코드로 적는다");
    expect(await loadSchoolNote({ academyId, user: teacherB, school: { _id: schoolA } })).toBe("");
    expect(await loadSchoolNote({ academyId, user: teacherB, school: { _id: schoolB } })).toBe("");
  });

  it("학교 맥락은 쓴 사람의 개인 기억 목록·프롬프트·전체 지우기에 섞이지 않는다", async () => {
    await createSchoolMemory({ academyId, user: managerA, schoolId: schoolA, content: "학교 맥락 한 줄" });
    await createMemory({ academyId, user: managerA, content: "답은 표로", kind: "preference" });
    expect((await listMemories({ academyId, userId: managerA._id })).map((m) => m.content)).toEqual(["답은 표로"]);
    expect(await loadMemoryNote({ academyId, user: managerA })).toBe("- 답은 표로");
    await deleteAllMemories({ academyId, userId: managerA._id });
    expect(await AlterMemory(academyId).countDocuments({ kind: "school" })).toBe(1);
  });

  it("다른 사람 개인 기억은 프롬프트에 오지 않는다", async () => {
    await createMemory({ academyId, user: teacherA, content: "내 맥락" });
    await createMemory({ academyId, user: teacherB, content: "남의 맥락" });
    expect(await loadMemoryNote({ academyId, user: teacherA })).toBe("- 내 맥락");
  });

  it("학생 이름·연락처 같은 막을 내용은 학교 맥락에도 저장하지 않는다", async () => {
    expect(
      await code(createSchoolMemory({ academyId, user: managerA, schoolId: schoolA, content: "교무실 010-1234-5678" }))
    ).toBe("INVALID_INPUT");
  });
});
