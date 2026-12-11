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
