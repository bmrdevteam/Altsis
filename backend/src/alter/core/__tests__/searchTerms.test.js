import { searchStems, searchWords, termWeights, weightOf } from "../searchTerms.js";

describe("searchWords", () => {
  test("조사와 물음말을 떼고, 긴 한글 낱말은 앞 두 글자도 둔다", () => {
    expect(searchWords("강의계획서를 어디서 써?")).toEqual([{ full: "강의계획서", short: "강의" }]);
    expect(searchStems("결재는 어디서 해")).toEqual(["결재"]);
    expect(searchWords("AI로 초안")).toEqual([
      { full: "ai", short: "ai" },
      { full: "초안", short: "초안" },
    ]);
  });
});

describe("termWeights", () => {
  const texts = [
    "## 수업 조회\n### 시간표 보기\n시간표를 봅니다.",
    "## 평가\n초안을 만들고 시간을 정합니다.",
    "## 문서\n초안을 씁니다. 시간이 걸립니다.",
    "## 채팅\n초안 Skill",
  ];

  test("자료에 쓰인 긴 꼴로 센다", () => {
    const weights = termWeights("시간표 어디서 봐?", texts);
    expect([...weights.keys()]).toEqual(["시간표"]);
  });

  test("긴 꼴이 자료에 없으면 짧은 꼴로 센다", () => {
    const weights = termWeights("시간표들", texts);
    expect([...weights.keys()]).toEqual(["시간"]);
  });

  test("드문 낱말이 흔한 낱말보다 무겁다", () => {
    const weights = termWeights("시간표 초안", texts);
    expect(weights.get("시간표")).toBeGreaterThan(weights.get("초안"));
    expect(weightOf(weights, "없는말")).toBe(1);
    expect(weightOf(null, "초안")).toBe(1);
  });
});
