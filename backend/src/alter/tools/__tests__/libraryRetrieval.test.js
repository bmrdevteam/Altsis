import {
  libraryExcerpt,
  libraryFilter,
  libraryQueryTokens,
  rankLibraryHits,
} from "../lib/libraryRetrieval.js";

describe("libraryRetrieval (2026-12-11 측정: 규정을 받고도 '찾을 수 없다')", () => {
  test("말 끝과 조사를 떼어 본문 낱말과 맞춘다", () => {
    expect(libraryQueryTokens("졸업하려면 학점 몇 점 필요해?")).toEqual(["졸업", "학점", "필요"]);
    expect(libraryQueryTokens("학점 학점을 졸업")).toEqual(["학점", "졸업"]);
  });

  test("발췌는 본문 앞이 아니라 검색어가 모인 곳을 보여 준다", () => {
    const head = "목차와 머리말. ".repeat(80);
    const content = `${head}제5장 졸업 요건: 졸업 학점은 총 160학점 이상이며 필수 과목을 모두 이수해야 한다. ${"기타 안내. ".repeat(40)}`;
    const excerpt = libraryExcerpt(content, ["졸업", "학점"], { chars: 400 });
    expect(excerpt).toContain("160학점");
    expect(excerpt.length).toBeLessThanOrEqual(400);
  });

  test("떨어진 두 곳을 함께 보여 준다", () => {
    const filler = "가나다라마바사. ".repeat(60);
    const content = `학점 인정: 봉사 활동은 2학점. ${filler} 졸업 학점: 총 160학점. ${filler}`;
    const excerpt = libraryExcerpt(content, ["졸업", "학점"], { chars: 600, windows: 2 });
    expect(excerpt).toContain("160학점");
    expect(excerpt).toContain("2학점");
  });

  test("검색어가 없으면 본문 앞부분", () => {
    expect(libraryExcerpt("짧은 본문", ["졸업"])).toBe("짧은 본문");
    expect(libraryExcerpt("", ["졸업"])).toBeUndefined();
  });

  test("공개 범위 조건을 지우지 않고 검색어 조건을 더한다", () => {
    const base = { school: "s1", $and: [{ $or: [{ shared: true }, { owner: "u1" }] }] };
    const filter = libraryFilter(base, ["학점"]);
    expect(filter.school).toBe("s1");
    expect(filter.$and).toHaveLength(2);
    expect(filter.$and[0]).toEqual(base.$and[0]);
    expect(base.$and).toHaveLength(1);
  });

  test("검색어가 많이 든 자료를 앞에 둔다", () => {
    const hits = rankLibraryHits(
      [
        { title: "급식 안내", content: "학점과 무관" },
        { title: "졸업 학점 규정", content: "졸업 학점은 160학점" },
      ],
      ["졸업", "학점"]
    );
    expect(hits[0].title).toBe("졸업 학점 규정");
  });
});

describe("학점 숫자 줄(2026-12-11 5·6차 측정: 검색어에 따라 필수 6·선택 17학점이 나왔다 빠짐)", () => {
  const { creditRuleLines } = require("../lib/libraryRetrieval.js");
  test("검색어와 상관없이 학점 숫자가 든 문장만 모은다", () => {
    const content =
      "제3장 교육과정\n졸업 요건: 필수 과목은 매 쿼터 6학점을 이수한다. 선택 과목은 쿼터당 최소 17학점을 이수해야 한다. 종합 프로젝트를 이수한다.\n수업 시간은 50분이다.";
    expect(creditRuleLines(content)).toEqual([
      "졸업 요건: 필수 과목은 매 쿼터 6학점을 이수한다.",
      "선택 과목은 쿼터당 최소 17학점을 이수해야 한다.",
    ]);
    expect(creditRuleLines("학점 규정은 담임과 상의")).toBeUndefined();
  });
});

describe("질문과 맞지 않는 자료 빼기(2026-12-19 커넥터 실측: 「졸업 요건」에 공문서 작성 매뉴얼)", () => {
  const { libraryRelevant, neededTokens } = require("../lib/libraryRetrieval.js");
  const { creditRuleRelevant } = require("../defs/lookupCreditRules.tool.js");
  const manual = { title: "공문서 작성 매뉴얼", content: "문서 번호와 날짜 쓰는 법. 졸업장 발급 공문 예시. 결재 절차." };
  const rules = { title: "학업 규정", content: "졸업 요건: 필수 과목은 매 쿼터 6학점을 이수한다. 선택 과목은 쿼터당 최소 17학점." };

  test("검색어 둘은 모두, 셋부터는 60%가 들어 있어야 한다", () => {
    expect([1, 2, 3, 5].map(neededTokens)).toEqual([1, 2, 2, 3]);
    expect(libraryRelevant(manual, ["졸업", "요건"])).toBe(false);
    expect(libraryRelevant(rules, ["졸업", "요건"])).toBe(true);
    expect(rankLibraryHits([manual, rules], ["졸업", "요건"]).map((hit) => hit.title)).toEqual(["학업 규정"]);
  });

  test("검색어 하나는 제목에 있거나 본문에 두 번 이상 있어야 한다", () => {
    expect(libraryRelevant(manual, ["졸업"])).toBe(false);
    expect(libraryRelevant({ title: "졸업식 안내", content: "강당" }, ["졸업"])).toBe(true);
  });

  test("제목의 낱말 절반 넘게를 부르면 검색어가 많아도 그 자료다", () => {
    const { libraryQueryTokens, nearHits } = require("../lib/libraryRetrieval.js");
    const trip = { title: "교외 체험학습 운영 규정", content: "정기고사 기간에는 교외 체험학습을 허가하지 않는다." };
    const lunch = { title: "급식 운영 규정", content: "급식실 이용 시간" };
    const asked = libraryQueryTokens("교외 체험학습 승인 기준 기말고사 규정");
    expect(rankLibraryHits([lunch, trip], asked).map((hit) => hit.title)).toEqual(["교외 체험학습 운영 규정"]);
    expect(libraryRelevant(trip, ["현장", "체험학습", "버스", "계약"])).toBe(false);
    expect(nearHits([manual, trip], ["현장", "체험학습", "버스", "계약"])).toEqual([{ title: "교외 체험학습 운영 규정", excerpt: expect.stringContaining("체험학습") }]);
    expect(nearHits([manual, trip], ["교외체험학습", "허가"])[0].title).toBe("교외 체험학습 운영 규정"); // 붙여 써도 찾는다
  });

  test("학점 규정 찾기는 규정 줄이 있고 주제어가 맞는 자료만", () => {
    const relevant = creditRuleRelevant(["졸업", "이수", "학점"]);
    expect(relevant(rules)).toBe(true);
    expect(relevant(manual)).toBe(false);
    expect(relevant({ title: "학점 안내", content: "봉사 활동은 2학점으로 인정한다." })).toBe(false);
  });
});
