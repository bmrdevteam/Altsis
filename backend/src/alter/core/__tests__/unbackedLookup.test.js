import { saysNotFound, unbackedLookup } from "../unbackedLookup.js";

// #1189 13라운드: 도구를 부르지 않고 「학교 자료에서 찾지 못했습니다」라고 검색한 것처럼 답했다.
const tools = { search_school_data: { readOnly: true }, open_work: { readOnly: true }, manage_board: { readOnly: false } };
const byName = { has: (name) => name in tools, get: (name) => tools[name] };

describe("찾아보지 않고 없다고 한 답", () => {
  test("없다·못 한다는 말을 띄어쓰기와 상관없이 알아본다", () => {
    expect(saysNotFound("학교 자료와 제품 안내에서 주소나 링크를 찾지 못했습니다.")).toBe(true);
    expect(saysNotFound("조회할 수 있는 도구가 없어 안내해 드릴 수 없습니다.")).toBe(true);
    expect(saysNotFound("보드는 1개, 글은 27개입니다.")).toBe(false);
  });

  test("이번 턴에 읽기 도구를 부르지 않았으면 찾아보라고 되돌린다", () => {
    const text = "주소를 찾지 못했습니다.";
    expect(unbackedLookup({ text, called: new Set(), byName })[0].tool).toBe("search_school_data");
    expect(unbackedLookup({ text, called: new Set(["open_work", "manage_board"]), byName })).toHaveLength(1);
    expect(unbackedLookup({ text, called: new Set(["search_school_data"]), byName })).toEqual([]);
    expect(unbackedLookup({ text: "보드 1개입니다.", called: new Set(), byName })).toEqual([]);
    expect(unbackedLookup({ text, called: new Set(), byName: { has: () => false, get: () => null } })).toEqual([]);
  });
});
