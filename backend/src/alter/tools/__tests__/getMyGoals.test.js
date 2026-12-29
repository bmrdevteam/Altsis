import getMyGoals from "../defs/getMyGoals.tool.js";
import { archiveRows, boardRows, goalProgressText } from "../lib/goalProgress.js";

const goals = {
  role: "teacher",
  display: { enrolled: true, archive: true, board: true, items: { "archive:봉사활동실적": { enabled: true, target: 20 }, "archive:숨긴 칸": false } },
  archive: [
    { label: "봉사활동실적", count: 0, dataType: "array" },
    { label: "진로 희망", count: 1, dataType: "object" },
    { label: "숨긴 칸", count: 0, dataType: "object" },
  ],
  board: { submitted: 0, total: 1, forms: [{ formId: "f1", boardId: "b1", title: "학생 자기성찰", submitted: 0, required: 1 }] },
};

describe("목표 화면의 진행 값을 읽는다(#1424)", () => {
  test("기록·보드 줄은 화면과 같은 꼴", () => {
    expect(archiveRows([{ label: "a", count: 3, dataType: "object" }])[0].value).toBe("3건");
    expect(archiveRows([{ label: "a", count: 0, dataType: "object" }])[0].value).toBe("미입력(0/1)");
    expect(boardRows(goals.board).map((row) => row.value)).toEqual(["0/1", "0/1"]);
  });

  test("양식 진행·항목 목표 숫자를 적고, 끈 항목은 빼고, 설정 항목 수와 섞지 말라고 적는다", () => {
    const { summary, answerGuide, count } = goalProgressText(goals);
    expect(summary).toContain("- 학생 자기성찰: 0/1");
    expect(summary).toContain("- 봉사활동실적: 0/20");
    expect(summary).toContain("- 진로 희망: 입력됨(1/1)");
    expect(summary).not.toContain("숨긴 칸");
    expect(count).toBe(4);
    expect(summary).toContain("기록·보드 항목 4개");
    expect(answerGuide).toContain("manage_goal_display");
    expect(summary).toContain("get_my_courses");
  });

  test("도구는 목표 서비스 결과를 쓰고, 꺼진 학교는 그렇게 답한다", async () => {
    const ok = await getMyGoals.handler({ deps: { loadGoals: async () => goals } }, {});
    expect(ok.summary).toContain("학생 자기성찰");
    const off = await getMyGoals.handler({ deps: { loadGoals: async () => { const err = new Error("goals disabled"); err.status = 403; throw err; } } }, {});
    expect(off.summary).toContain("목표 기능을 쓰지 않습니다");
  });
});
