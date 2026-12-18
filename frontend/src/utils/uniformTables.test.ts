import { dropUniformTables } from "./uniformTables";

const EMPTY_TABLE = ["| 요일 | 교시 | 과목 |", "|---|---|---|", "| 정보 없음 | 정보 없음 | 정보 없음 |"].join("\n");

describe("dropUniformTables", () => {
  test("모든 칸이 같은 '없음' 표는 뺀다", () => {
    const src = `이번 학기에 맡은 수업이 없습니다.\n\n${EMPTY_TABLE}\n\n다른 것을 찾아 드릴까요?`;
    const out = dropUniformTables(src);
    expect(out).not.toContain("|");
    expect(out).toContain("이번 학기에 맡은 수업이 없습니다.");
    expect(out).toContain("다른 것을 찾아 드릴까요?");
  });

  test("표만 있는 답은 그대로 둔다(빈 답이 되지 않게)", () => {
    expect(dropUniformTables(EMPTY_TABLE)).toBe(EMPTY_TABLE);
  });

  test("숫자 칸은 같은 값이어도 남긴다", () => {
    const src = "안내\n\n| 국어 | 수학 |\n|---|---|\n| 0 | 0 |";
    expect(dropUniformTables(src)).toBe(src);
  });

  test("일부 칸만 비어 있으면 남긴다", () => {
    const src = "안내\n\n| 이름 | 점수 |\n|---|---|\n| 김하늘 | 정보 없음 |";
    expect(dropUniformTables(src)).toBe(src);
  });

  test("꾸밈만 다른 같은 값, 빈 칸뿐인 표도 뺀다", () => {
    expect(dropUniformTables("안내\n\n| a | b |\n|---|---|\n| **없음** | 없음 |")).toBe("안내");
    expect(dropUniformTables("안내\n\n| a | b |\n|---|---|\n|  |  |")).toBe("안내");
  });
});
