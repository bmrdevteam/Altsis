/**
 * 한 기록 항목의 학생별 기록 수(#1484): 모델이 한 학생만 읽고 나머지를 0건으로 짐작해 대화마다 수가 달랐다.
 * get_student_records에 「전체」+항목 이름을 주면 코드가 볼 수 있는 학생을 모두 센다.
 */
import tool from "../defs/getStudentRecords.tool.js";
import { pickRecordItem, recordCount, recordCountResult } from "../lib/recordCounts.js";
import { mustSayLines, partChecks, stated } from "../../core/counts.js";

const memo = { label: "[피클 시험] 39R 임시양식", dataType: "array", fields: [{ label: "관찰 메모", type: "input" }] };
const career = { label: "진로 희망", dataType: "object", fields: [{ label: "희망 직업" }] };

describe("기록 항목 학생별 수", () => {
  test("여러 줄은 값이 든 줄 수, 한 줄은 값이 든 칸이 있으면 1", () => {
    expect(recordCount(memo, [{ "관찰 메모": "가" }, { "관찰 메모": "" }, { "관찰 메모": "나" }])).toBe(2);
    expect(recordCount(memo, undefined)).toBe(0);
    expect(recordCount(career, { "희망 직업": "수의사" })).toBe(1);
    expect(recordCount(career, { "희망 직업": "" })).toBe(0);
  });

  test("수와 이름은 코드가 적고, 기록이 없는 학생은 센 수 안에서 0이라고 밝힌다", () => {
    const result = recordCountResult({
      item: memo,
      students: [
        { name: "사랑01", count: 2 },
        { name: "홍길동01", count: 1 },
        { name: "김바다", count: 0 },
      ],
      scanned: 3,
    });
    expect(result.summary).toBe(
      "「[피클 시험] 39R 임시양식」(여러 줄 기록) 기록이 있는 학생 2명, 모두 3줄: 사랑01 2줄, 홍길동01 1줄. 볼 수 있는 학생 3명 모두를 센 수이며, 여기 없는 학생은 기록이 없습니다."
    );
    expect(result.items).toEqual([
      { student: "사랑01", rows: 2 },
      { student: "홍길동01", rows: 1 },
    ]);
    expect(recordCountResult({ item: career, students: [{ name: "김바다", count: 0 }], scanned: 1 }).summary).toBe("「진로 희망」 기록이 있는 학생이 없습니다(볼 수 있는 학생 1명 모두 셈).");
  });

  test("항목 이름은 띄어쓰기 무시로 하나만 고르고, 여럿이면 고르지 않는다", () => {
    expect(pickRecordItem([memo, career], "39R 임시양식").item.label).toBe(memo.label);
    expect(pickRecordItem([memo, career], "진로희망").item.label).toBe("진로 희망");
    expect(pickRecordItem([memo, career], "없는 것").none).toEqual([memo.label, "진로 희망"]);
  });

  test("get_student_records 「전체」+항목은 학생별 수로, 항목 없이 「전체」는 한 명씩 보라고 답한다", async () => {
    const ctx = {
      academyId: "acad",
      school: { _id: "school-1" },
      seasonId: "season-1",
      user: { _id: "t1", auth: "member" },
      registration: { role: "teacher" },
      loadItemRecordCounts: async ({ item }) => ({ item: memo, students: [{ name: "사랑01", count: 2 }, { name: "홍길동01", count: 1 }], scanned: 2, asked: item }),
    };
    const counted = await tool.handler(ctx, { student: "전체", item: "39R 임시양식" });
    expect(counted.summary).toContain("기록이 있는 학생 2명, 모두 3줄: 사랑01 2줄, 홍길동01 1줄");
    expect(mustSayLines(counted.mustSay)).toEqual([
      "「[피클 시험] 39R 임시양식」 기록이 있는 학생: 볼 수 있는 학생 2명 중 2명",
      "「[피클 시험] 39R 임시양식」 기록: 3줄",
    ]);
    // 학생별 줄 수는 답이 말하면 맞아야 할 수다(core/counts partChecks).
    expect(partChecks(counted.mustSay)).toEqual([{ label: "사랑01", n: 2, unit: "줄" }, { label: "홍길동01", n: 1, unit: "줄" }]);
    const bare = await tool.handler(ctx, { student: "전체" });
    expect(bare.summary).toContain("student 「전체」와 item");
  });
});
