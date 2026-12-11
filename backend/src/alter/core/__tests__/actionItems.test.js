import { actionItemRows, withActionTable } from "../actionItems.js";

const minutes = [
  "## 회의 개요",
  "- 일시: 2026년 12월 9일(수)",
  "- 참석자: ○교감, ○부장 담당 교무",
  "",
  "## 안건별 논의 및 결정 사항",
  "- 졸업식은 2027년 1월 30일(토) 10시 강당, 사회 ○선생",
  "- 앨범 업체 2027년 1월 10일(일)까지 확정, ○부장 담당",
  "- **학부모 초청장** 2027년 1월 15일(금) 발송, ○선생 담당",
  "",
  "## 다음 회의",
  "- 2026년 12월 16일(수)",
].join("\n");

describe("회의록 할 일 표(2026-12-11 9차: 할 일 표가 사라지고 담당·기한이 결정 문장에 섞임)", () => {
  test("담당이 적힌 결정 줄만 할 일로 읽는다", () => {
    expect(actionItemRows(minutes)).toEqual([
      { task: "앨범 업체 확정", owner: "○부장", due: "2027년 1월 10일(일)" },
      { task: "학부모 초청장 발송", owner: "○선생", due: "2027년 1월 15일(금)" },
    ]);
  });

  test("표를 다음 회의 앞에 넣고, 이미 담당 표가 있으면 그대로 둔다", () => {
    const out = withActionTable(minutes);
    expect(out).toContain(
      "## 할 일\n\n| 할 일 | 담당 | 기한 |\n| --- | --- | --- |\n| 앨범 업체 확정 | ○부장 | 2027년 1월 10일(일) |\n| 학부모 초청장 발송 | ○선생 | 2027년 1월 15일(금) |\n\n## 다음 회의"
    );
    expect(withActionTable(out)).toBe(out);
  });

  test("담당이 없으면 표를 지어내지 않고, '(담당: X)' 꼴과 기한 없는 일도 읽는다", () => {
    expect(withActionTable("## 결정\n- 졸업식 1월 30일")).toBe("## 결정\n- 졸업식 1월 30일");
    expect(actionItemRows("- 체험학습 안내문 작성 (담당: ○선생)\n- 예산안 검토, ○부장 담당")).toEqual([
      { task: "체험학습 안내문 작성", owner: "○선생", due: "정하지 않음" },
      { task: "예산안 검토", owner: "○부장", due: "정하지 않음" },
    ]);
  });
});
