import { searchStems, searchWords, termWeights, topicTerms, weightOf } from "../searchTerms.js";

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

describe("주제 낱말", () => {
  const texts = [
    "## 보드\n문서를 올리기 전에",
    "## 결재\n결재 보기",
    "## 문서\n문서 출력 위치",
    "## 학생 기록\n기록",
  ];

  test("방법·위치·올리기 같은 말은 무게 1이고 주제가 아니다", () => {
    const weights = termWeights("보드 문서 올리기 위치", texts);
    expect(weights.get("올리기")).toBe(1);
    expect(weights.get("위치")).toBe(1);
    expect(topicTerms(weights)).toEqual(expect.arrayContaining(["보드"]));
    expect(topicTerms(weights)).not.toContain("올리기");
  });

  test("자료에 없는 낱말은 세지 않는다", () => {
    const weights = termWeights("출석 결재", texts);
    expect([...weights.keys()]).toEqual(["결재"]);
  });

  test("수정하기는 수정으로 센다", () => {
    expect(searchWords("기록 수정하기").map((w) => w.full)).toEqual(["기록", "수정"]);
  });

  test("흔한 말뿐이면 그 말을 주제로 본다", () => {
    const weights = termWeights("결재 보기", ["## 결재 보기", "## 문서"]);
    expect(topicTerms(new Map([["보기", 1]]))).toEqual(["보기"]);
    expect(topicTerms(weights)).toEqual(["결재"]);
  });
});
