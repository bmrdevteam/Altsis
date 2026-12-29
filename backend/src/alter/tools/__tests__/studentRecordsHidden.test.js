/**
 * 권한이 없어 뺀 기록 항목을 이름으로 밝힌다(#1149 그록 재시험).
 * 개수만 적으면 첫 답이 "볼 수 있는 내용이 없습니다"로 나와 빈 기록인지 권한 문제인지 되물어야 했다.
 */
import tool, { hiddenFact } from "../defs/getStudentRecords.tool.js";

const ctx = (found) => ({
  academyId: "acad",
  school: { _id: "school-1" },
  seasonId: "season-1",
  user: { _id: "t1", auth: "member" },
  registration: { role: "teacher" },
  loadStudentRecords: async () => found,
});

describe("권한 없어 뺀 기록 항목", () => {
  it("항목 이름과 권한을 정하는 곳을 적는다", () => {
    expect(hiddenFact({ hiddenItems: 1, hiddenLabels: ["자기성찰"] })).toBe(
      "이 계정에 열람 권한이 없어 뺀 항목 1개: 「자기성찰」. 볼 권한은 학교 관리자가 기록 양식 항목의 권한에서 정합니다."
    );
    expect(hiddenFact({ hiddenItems: 12, hiddenLabels: ["가", "나"] })).toContain("「가」, 「나」 외 10개");
  });

  it("물은 항목이 모두 권한 밖이면 빈 기록이 아니라 권한 문제라고 답한다", async () => {
    const result = await tool.handler(
      ctx({ student: { name: "사랑01" }, itemQuery: "자기성찰", namedItems: 1, hiddenItems: 1, hiddenLabels: ["자기성찰"], items: [] }),
      { student: "사랑01", item: "자기성찰" }
    );
    expect(result.summary).toContain("「자기성찰」");
    expect(result.summary).toContain("권한 문제");
    expect(result.items).toEqual([]);
  });
});
