/**
 * 학교 맥락 권한 판정과 프롬프트 붙이기(#878). DB 없이 본다.
 */
import { canReadSchoolMemory, canWriteSchoolMemory, schoolPromptNote } from "../../../services/alterSchoolMemories.js";
import { joinSchoolNote } from "../lib/memoryNote.js";

const A = "64b000000000000000000001";
const B = "64b000000000000000000002";
const user = (auth, schoolAuth, school = A) => ({ _id: "u", auth, schools: schoolAuth ? [{ school, schoolAuth }] : [] });

describe("학교 맥락 권한(#878)", () => {
  it("쓰기는 그 학교 관리자와 학원 관리자만", () => {
    expect(canWriteSchoolMemory(user("member", "manager"), A)).toBe(true);
    expect(canWriteSchoolMemory(user("admin"), A)).toBe(true);
    expect(canWriteSchoolMemory(user("member", "member"), A)).toBe(false);
    expect(canWriteSchoolMemory(user("member", "manager", B), A)).toBe(false);
    expect(canWriteSchoolMemory(null, A)).toBe(false);
  });

  it("읽기는 그 학교 소속과 학원 관리자만", () => {
    expect(canReadSchoolMemory(user("member", "member"), A)).toBe(true);
    expect(canReadSchoolMemory(user("admin"), A)).toBe(true);
    expect(canReadSchoolMemory(user("member", "member", B), A)).toBe(false);
    expect(canReadSchoolMemory(user("member"), A)).toBe(false);
  });

  it("소속이 아니면 DB를 보지 않고 빈 글", async () => {
    expect(await schoolPromptNote({ academyId: "nowhere", user: user("member", "member", B), schoolId: A })).toBe("");
    expect(await schoolPromptNote({ academyId: "nowhere", user: user("member", "member"), schoolId: "bad" })).toBe("");
  });

  it("학교 맥락은 본인 기억 뒤에 제목을 달아 붙인다", () => {
    expect(joinSchoolNote("- 답은 표로", "")).toBe("- 답은 표로");
    expect(joinSchoolNote("", "- 시험 기간")).toBe("학교 관리자가 정한 학교 맥락(이 학교 사용자 모두에게 같음):\n- 시험 기간");
    expect(joinSchoolNote("- 답은 표로", "- 시험 기간").split("\n\n")).toHaveLength(2);
  });
});
