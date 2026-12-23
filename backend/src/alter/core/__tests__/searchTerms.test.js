import { compoundParts, phraseTerms, searchStems, searchWords, termWeights, topicTerms, weightOf } from "../searchTerms.js";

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

  test("긴 꼴이 자료에 없으면 자료에 있는 가장 긴 조각으로 센다", () => {
    const weights = termWeights("시간표들", texts);
    expect([...weights.keys()]).toEqual(["시간표"]);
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

describe("서술어와 어찌씨는 주제가 아니다", () => {
  test("이름씨가 없는 서술어와 어찌씨는 버린다", () => {
    expect(searchStems("강의계획서 초안을 AI로 빨리 쓰려면 어떻게 해?")).toEqual(["강의", "초안", "ai"]);
  });

  test("하/되 + 어미는 떼어 이름씨를 남긴다", () => {
    expect(searchWords("과제 제출하려면")).toEqual([
      { full: "과제", short: "과제" },
      { full: "제출", short: "제출" },
    ]);
    expect(searchStems("학생이면 출석 확인되나요")).toEqual(["학생", "출석", "확인"]);
  });

  test("화면처럼 '면'으로 끝나는 이름씨는 그대로 둔다", () => {
    expect(searchStems("평가 화면")).toEqual(["평가", "화면"]);
  });
});

describe("겹낱말·할 일 말·자료에 없는 말", () => {
  const texts = ["학생 기록을 씁니다", "생활 지도", "알림을 받습니다", "토큰 끄기", "토큰 끄기 단계", "테마: 다크 모드"];

  test("자료에 없는 겹낱말은 자료에 있는 조각으로 센다", () => {
    const df = (form) => texts.filter((text) => text.includes(form)).length;
    expect(compoundParts("생활기록부", df)).toEqual(["생활", "기록"]);
    expect([...termWeights("생활기록부", texts).keys()]).toEqual(["생활", "기록"]);
  });

  test("조각이 낱말의 2/3를 못 덮으면 쓰지 않는다", () => {
    const df = (form) => ["학습 계획 수립"].filter((text) => text.includes(form)).length;
    expect(compoundParts("현장체험학습", df)).toEqual([]);
  });

  test("이름씨 뒤 마지막 '~기'는 무게 1이고 주제가 아니다", () => {
    const weights = termWeights("알림 끄기", texts);
    expect(weights.get("끄기")).toBe(1);
    expect(topicTerms(weights)).toEqual(["알림"]);
    expect(phraseTerms(weights)).toEqual(["알림"]);
  });

  test("소제목 글을 주면 그 안의 낱말로 주제를 고른다", () => {
    const weights = new Map([
      ["생활", 5],
      ["기록", 2],
    ]);
    expect(topicTerms(weights, "학생 기록\n설정")).toEqual(["기록"]);
  });

  test("자료에 아예 없는 기능 이름은 그 말 자체가 주제다", () => {
    const weights = termWeights("화상수업 기록", texts);
    expect(weights.missing).toEqual(["화상수업"]);
    expect(topicTerms(weights, "학생 기록")).toEqual(["화상수업"]);
  });

  test("서술어 꼴은 자료에 없어도 주제로 남기지 않는다", () => {
    expect(termWeights("학생 기록 어디서 써요", texts).missing).toEqual([]);
  });
});

test("묻는 낱말 둘이 한 제목에 함께 있으면 그 낱말이 주제 (#2618)", () => {
  const weights = new Map([["개인", 3.4], ["알림", 2.5], ["설정", 1.6], ["경로", 4.9]]);
  expect(topicTerms(weights, "알림 설정\n파일 경로\n개인 정보")).toEqual(["알림", "설정"]);
});
