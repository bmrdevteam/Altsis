import { withWrittenDay } from "../writtenDay.js";

const now = new Date("2026-12-28T03:00:00Z");
const fix = (content, over = {}) => withWrittenDay(content, { now, ...over });

describe("새 문서의 작성일은 쓰는 날이다(teacher22 tw-accident)", () => {
  test("지난 날을 적었으면 오늘로 바꾸고 쓰던 꼴을 지킨다", () => {
    expect(fix("작성일: 2026년 12월 23일(수)\n작성자: 나린")).toBe("작성일: 2026년 12월 28일(월)\n작성자: 나린");
    expect(fix("- **작성일**: 2026. 12. 23. (수)")).toBe("- **작성일**: 2026. 12. 28.(월)");
    expect(fix("| 작성일 | 2026. 12. 23. (수) |")).toBe("| 작성일 | 2026. 12. 28.(월) |");
  });

  test("앞날이면 비워 둔다", () => {
    expect(fix("작성일: 2027년 1월 6일(수)")).toBe("작성일: (추후 기입)");
  });

  test("오늘·빈칸·사용자가 말한 날·앞 문서의 줄은 그대로 둔다", () => {
    for (const line of ["작성일: 2026년 12월 28일(월)", "작성일: 2027년 ____월 ____일", "작성일: 2027년 1월 6일(수) 이후 (추후 기입)", "1. 표지: 제목, 모둠명, 작성일"]) expect(fix(line)).toBe(line);
    const line = "작성일: 2026년 12월 23일(수)";
    expect(fix(line, { said: "작성일은 12월 23일로 해 줘" })).toBe(line);
    expect(fix(line, { prior: `# 경위서\n${line}` })).toBe(line);
  });
});
